use pinocchio::{error::ProgramError, AccountView, ProgramResult};

use crate::borsh::Reader;
use crate::checks::*;
use crate::error::EchamberError;
use crate::state::*;

/// Changes the settings. A new royalty applies only to posts that users create after the change.
///
/// Accounts: admin (signer), config (writable).
/// Args: royalty_bps: Option<u16>, max_post_len: Option<u16>, renderer_uri: Option<String>.
pub fn update_config(accounts: &mut [AccountView], args: &[u8]) -> ProgramResult {
    let [admin, config, ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    let mut reader = Reader::instruction(args);
    let royalty_bps = reader.option_u16()?;
    let max_post_len = reader.option_u16()?;
    let renderer_uri = reader.option_string()?;

    require_signer(admin)?;
    require_writable(config)?;
    let mut state = Config::load(config)?;
    if state.admin != *admin.address() {
        return Err(EchamberError::Unauthorized.into());
    }

    if let Some(royalty_bps) = royalty_bps {
        validate_royalty(royalty_bps)?;
        state.royalty_bps = royalty_bps;
    }
    if let Some(max_post_len) = max_post_len {
        validate_max_post_len(max_post_len)?;
        state.max_post_len = max_post_len;
    }
    if let Some(renderer_uri) = renderer_uri {
        validate_renderer_uri(renderer_uri)?;
        state.renderer_uri = renderer_uri.into();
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
        return Err(EchamberError::Unauthorized.into());
    }
    state.admin = *new_admin.address();
    state.store(config)
}
