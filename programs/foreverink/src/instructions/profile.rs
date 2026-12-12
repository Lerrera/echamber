use pinocchio::{
    cpi::Seed,
    error::ProgramError,
    sysvars::{clock::Clock, rent::Rent, Sysvar},
    AccountView, Address, ProgramResult,
};

use crate::borsh::Reader;
use crate::checks::*;
use crate::constants::*;
use crate::error::ForeverinkError;
use crate::events::{emit_log, profile_authority_changed, profile_created};
use crate::state::*;
use crate::ID;

/// Creates the profile of the signing wallet at PDA(["profile", wallet]).
///
/// Accounts: wallet (writable, signer), profile (writable), system_program.
/// Args: display_name: String, bio: String.
pub fn create_profile(accounts: &mut [AccountView], args: &[u8]) -> ProgramResult {
    let [wallet, profile, system_program, ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    let mut reader = Reader::instruction(args);
    let display_name = reader.string()?;
    let bio = reader.string()?;

    require_signer_writable(wallet)?;
    require_writable(profile)?;
    require_program(system_program, &SYSTEM_PROGRAM_ID)?;
    let (expected, bump) =
        Address::find_program_address(&[PROFILE_SEED, wallet.address().as_ref()], &ID);
    require_address(profile, &expected)?;
    validate_profile_text(display_name, bio)?;

    let bump_seed = [bump];
    create_pda_account(
        wallet,
        profile,
        PROFILE_SPACE,
        &[
            Seed::from(PROFILE_SEED),
            Seed::from(wallet.address().as_ref()),
            Seed::from(&bump_seed),
        ],
    )?;
    Profile {
        creator: *wallet.address(),
        authority: *wallet.address(),
        pending_authority: None,
        display_name: display_name.into(),
        bio: bio.into(),
        post_count: 0,
        created_at: Clock::get()?.unix_timestamp,
        bump,
        reserved: [0; 32],
    }
    .store(profile)?;

    emit_log(&profile_created(profile.address(), wallet.address()));
    Ok(())
}

/// Loads a profile and checks that the signer is its current authority.
fn load_own_profile(
    authority: &AccountView,
    profile: &AccountView,
) -> Result<Profile, ProgramError> {
    require_signer(authority)?;
    require_writable(profile)?;
    let state = Profile::load(profile)?;
    if state.authority != *authority.address() {
        return Err(ForeverinkError::Unauthorized.into());
    }
    Ok(state)
}

/// Changes the display name, the bio, or both. `None` keeps the current value.
///
/// Accounts: authority (signer), profile (writable).
/// Args: display_name: Option<String>, bio: Option<String>.
pub fn update_profile(accounts: &mut [AccountView], args: &[u8]) -> ProgramResult {
    let [authority, profile, ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    let mut reader = Reader::instruction(args);
    let display_name = reader.option_string()?;
    let bio = reader.option_string()?;

    let mut state = load_own_profile(authority, profile)?;
    if let Some(display_name) = display_name {
        state.display_name = display_name.into();
    }
    if let Some(bio) = bio {
        state.bio = bio.into();
    }
    validate_profile_text(&state.display_name, &state.bio)?;
    state.store(profile)
}

/// Step 1 to move a profile to a different wallet. `None` cancels the proposal.
///
/// Accounts: authority (signer), profile (writable).
/// Args: new_authority: Option<Pubkey>.
pub fn propose_profile_authority(accounts: &mut [AccountView], args: &[u8]) -> ProgramResult {
    let [authority, profile, ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    let new_authority = Reader::instruction(args).option_address()?;

    let mut state = load_own_profile(authority, profile)?;
    state.pending_authority = new_authority;
    state.store(profile)
}

/// Step 2: The new wallet signs and takes control of the profile.
///
/// Accounts: new_authority (signer), profile (writable).
pub fn accept_profile_authority(accounts: &mut [AccountView]) -> ProgramResult {
    let [new_authority, profile, ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    require_signer(new_authority)?;
    require_writable(profile)?;
    let mut state = Profile::load(profile)?;
    if state.pending_authority != Some(*new_authority.address()) {
        return Err(ForeverinkError::NoPendingAuthority.into());
    }
    let old_authority = state.authority;
    state.authority = *new_authority.address();
    state.pending_authority = None;
    state.store(profile)?;

    emit_log(&profile_authority_changed(
        profile.address(),
        &old_authority,
        new_authority.address(),
    ));
    Ok(())
}

/// Sends the earnings of the author (the resale royalties) to the current authority.
/// `None` withdraws all lamports above the rent-exempt minimum.
///
/// Accounts: authority (writable, signer), profile (writable).
/// Args: amount: Option<u64>.
pub fn withdraw_earnings(accounts: &mut [AccountView], args: &[u8]) -> ProgramResult {
    let [authority, profile, ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    let amount = Reader::instruction(args).option_u64()?;

    require_writable(authority)?;
    load_own_profile(authority, profile)?;

    let rent_minimum = Rent::get()?.try_minimum_balance(profile.data_len())?;
    let available = profile.lamports().saturating_sub(rent_minimum);
    let amount = amount.unwrap_or(available);
    if amount == 0 || amount > available {
        return Err(ForeverinkError::NothingToWithdraw.into());
    }
    let new_authority_balance = authority
        .lamports()
        .checked_add(amount)
        .ok_or(ForeverinkError::MathOverflow)?;
    // The program owns the profile. Thus, it can take lamports from it without a CPI.
    profile.set_lamports(profile.lamports() - amount);
    authority.set_lamports(new_authority_balance);
    Ok(())
}
