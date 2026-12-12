//! Account checks and account creation. Anchor did these checks in its account constraints.

use pinocchio::{
    cpi::{Seed, Signer},
    error::ProgramError,
    sysvars::{rent::Rent, Sysvar},
    AccountView, Address, ProgramResult,
};
use pinocchio_system::instructions::{Allocate, Assign, CreateAccount, Transfer};

use crate::constants::SYSTEM_PROGRAM_ID;
use crate::ID;

pub fn require_signer(account: &AccountView) -> ProgramResult {
    if !account.is_signer() {
        return Err(ProgramError::MissingRequiredSignature);
    }
    Ok(())
}

pub fn require_writable(account: &AccountView) -> ProgramResult {
    if !account.is_writable() {
        return Err(ProgramError::Immutable);
    }
    Ok(())
}

pub fn require_signer_writable(account: &AccountView) -> ProgramResult {
    require_signer(account)?;
    require_writable(account)
}

/// Checks the address of a PDA or of a fixed account.
pub fn require_address(account: &AccountView, expected: &Address) -> ProgramResult {
    if account.address() != expected {
        return Err(ProgramError::InvalidSeeds);
    }
    Ok(())
}

/// Checks the address of a program that the instruction calls or reads.
pub fn require_program(account: &AccountView, expected: &Address) -> ProgramResult {
    if account.address() != expected {
        return Err(ProgramError::IncorrectProgramId);
    }
    Ok(())
}

/// Creates a rent-exempt PDA account that this program owns.
///
/// Anyone can send lamports to an address before the account exists.
/// Thus, if the account already has lamports, the function adds only the missing lamports,
/// then allocates the data and assigns the owner. Anchor's `init` does the same.
pub fn create_pda_account(
    payer: &AccountView,
    account: &AccountView,
    space: usize,
    seeds: &[Seed],
) -> ProgramResult {
    if !account.owned_by(&SYSTEM_PROGRAM_ID) || !account.is_data_empty() {
        return Err(ProgramError::AccountAlreadyInitialized);
    }
    let signers = [Signer::from(seeds)];
    let rent = Rent::get()?.try_minimum_balance(space)?;
    let current = account.lamports();
    if current == 0 {
        return CreateAccount {
            from: payer,
            to: account,
            lamports: rent,
            space: space as u64,
            owner: &ID,
        }
        .invoke_signed(&signers);
    }
    let missing = rent.saturating_sub(current);
    if missing > 0 {
        Transfer {
            from: payer,
            to: account,
            lamports: missing,
        }
        .invoke()?;
    }
    Allocate {
        account,
        space: space as u64,
    }
    .invoke_signed(&signers)?;
    Assign {
        account,
        owner: &ID,
    }
    .invoke_signed(&signers)
}

/// Checks that this program owns the account and that the data starts with the discriminator.
pub fn require_program_account(account: &AccountView, discriminator: &[u8; 8]) -> ProgramResult {
    if !account.owned_by(&ID) {
        return Err(if account.lamports() == 0 {
            ProgramError::UninitializedAccount
        } else {
            ProgramError::InvalidAccountOwner
        });
    }
    let data = account.try_borrow()?;
    if data.len() < 8 || data[..8] != discriminator[..] {
        return Err(ProgramError::InvalidAccountData);
    }
    Ok(())
}
