use pinocchio::{
    cpi::{Seed, Signer},
    error::ProgramError,
    AccountView, ProgramResult,
};

use crate::borsh::Reader;
use crate::checks::*;
use crate::constants::*;
use crate::error::ForeverinkError;
use crate::mpl_core::update_collection_v1;
use crate::state::*;

/// Changes the settings. A new royalty applies only to posts that users create after the change.
///
/// Accounts: admin (signer), config (writable).
/// Args: royalty_bps: Option<u16>, max_post_len: Option<u16>, uri_prefix: Option<String>.
pub fn update_config(accounts: &mut [AccountView], args: &[u8]) -> ProgramResult {
    let [admin, config, ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    let mut reader = Reader::instruction(args);
    let royalty_bps = reader.option_u16()?;
    let max_post_len = reader.option_u16()?;
    let uri_prefix = reader.option_string()?;

    require_signer(admin)?;
    require_writable(config)?;
    let mut state = Config::load(config)?;
    if state.admin != *admin.address() {
        return Err(ForeverinkError::Unauthorized.into());
    }

    if let Some(royalty_bps) = royalty_bps {
        validate_royalty(royalty_bps)?;
        state.royalty_bps = royalty_bps;
    }
    if let Some(max_post_len) = max_post_len {
        validate_max_post_len(max_post_len)?;
        state.max_post_len = max_post_len;
    }
    if let Some(uri_prefix) = uri_prefix {
        validate_uri_prefix(uri_prefix)?;
        state.uri_prefix = uri_prefix.into();
    }
    state.store(config)
}

/// Gives the admin role to a different wallet.
/// The current admin and the new admin both sign.
/// This prevents a transfer of admin rights to an incorrect address.
///
/// Accounts: admin (signer), new_admin (signer), config (writable).
pub fn transfer_admin(accounts: &mut [AccountView]) -> ProgramResult {
    let [admin, new_admin, config, ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    require_signer(admin)?;
    require_signer(new_admin)?;
    require_writable(config)?;
    let mut state = Config::load(config)?;
    if state.admin != *admin.address() {
        return Err(ForeverinkError::Unauthorized.into());
    }
    state.admin = *new_admin.address();
    state.store(config)
}

/// Changes the name, the uri, or both, of the post collection. `None` keeps the current value.
/// Wallets show the name and the image of the collection. The posts do not change.
///
/// Accounts: admin (writable, signer), config, collection (writable), core_authority,
/// system_program, mpl_core_program.
/// Args: name: Option<String>, uri: Option<String>.
pub fn update_collection(accounts: &mut [AccountView], args: &[u8]) -> ProgramResult {
    let [admin, config, collection, core_authority, system_program, mpl_core_program, ..] =
        accounts
    else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    let mut reader = Reader::instruction(args);
    let name = reader.option_string()?;
    let uri = reader.option_string()?;

    require_signer_writable(admin)?;
    let state = Config::load(config)?;
    if state.admin != *admin.address() {
        return Err(ForeverinkError::Unauthorized.into());
    }
    require_address(collection, &state.collection)?;
    require_writable(collection)?;
    require_address(core_authority, &CORE_AUTHORITY_ADDRESS)?;
    require_program(system_program, &SYSTEM_PROGRAM_ID)?;
    require_program(mpl_core_program, &MPL_CORE_ID)?;

    let name_invalid =
        name.is_some_and(|name| name.is_empty() || name.len() > MAX_COLLECTION_NAME_LEN);
    let uri_invalid = uri.is_some_and(|uri| uri.len() > MAX_COLLECTION_URI_LEN);
    if name_invalid || uri_invalid {
        return Err(ForeverinkError::InvalidCollectionMetadata.into());
    }

    let authority_bump = [CORE_AUTHORITY_BUMP];
    let authority_seeds = [Seed::from(CORE_AUTHORITY_SEED), Seed::from(&authority_bump)];
    update_collection_v1(
        collection,
        admin,
        core_authority,
        system_program,
        mpl_core_program,
        name,
        uri,
        &[Signer::from(&authority_seeds)],
    )
}
