use pinocchio::{
    cpi::{Seed, Signer},
    error::ProgramError,
    AccountView, ProgramResult,
};

use crate::borsh::Reader;
use crate::checks::*;
use crate::constants::*;
use crate::error::EchamberError;
use crate::mpl_core::create_collection_v2;
use crate::state::*;
use crate::ID;

/// `UpgradeableLoaderState::Program`: a u32 tag, then the ProgramData address.
const LOADER_PROGRAM_TAG: [u8; 4] = [2, 0, 0, 0];
/// `UpgradeableLoaderState::ProgramData`: a u32 tag, a u64 slot, then `Option<Pubkey>` (bincode).
const LOADER_PROGRAM_DATA_TAG: [u8; 4] = [3, 0, 0, 0];
const PROGRAM_DATA_AUTHORITY_TAG: usize = 4 + 8;

/// Creates the config and the Core collection. Run this instruction one time.
/// Only the upgrade authority of the program can call it.
/// This prevents a different wallet from taking the admin role after the deploy.
///
/// Accounts: admin (writable, signer), config (writable), core_authority, collection (writable),
/// this_program, program_data, system_program, mpl_core_program.
pub fn process(accounts: &mut [AccountView], args: &[u8]) -> ProgramResult {
    let [admin, config, core_authority, collection, this_program, program_data, system_program, mpl_core_program, ..] =
        accounts
    else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };

    let mut reader = Reader::instruction(args);
    let royalty_bps = reader.u16()?;
    let max_post_len = reader.u16()?;
    let renderer_uri = reader.string()?;
    let collection_name = reader.string()?;
    let collection_uri = reader.string()?;

    require_signer_writable(admin)?;
    require_address(config, &CONFIG_ADDRESS)?;
    require_writable(config)?;
    require_address(core_authority, &CORE_AUTHORITY_ADDRESS)?;
    require_address(collection, &COLLECTION_ADDRESS)?;
    require_writable(collection)?;
    require_program(this_program, &ID)?;
    require_program(system_program, &SYSTEM_PROGRAM_ID)?;
    require_program(mpl_core_program, &MPL_CORE_ID)?;

    // The program account must point to this ProgramData account.
    {
        let data = this_program.try_borrow()?;
        let points_to_program_data = this_program.owned_by(&BPF_LOADER_UPGRADEABLE_ID)
            && data.len() >= 36
            && data[..4] == LOADER_PROGRAM_TAG
            && data[4..36] == program_data.address().as_ref()[..];
        if !points_to_program_data {
            return Err(EchamberError::Unauthorized.into());
        }
    }
    // The admin must be the upgrade authority in the ProgramData account.
    {
        if !program_data.owned_by(&BPF_LOADER_UPGRADEABLE_ID) {
            return Err(ProgramError::InvalidAccountOwner);
        }
        let data = program_data.try_borrow()?;
        let tag = PROGRAM_DATA_AUTHORITY_TAG;
        if data.len() < tag + 33 || data[..4] != LOADER_PROGRAM_DATA_TAG {
            return Err(ProgramError::InvalidAccountData);
        }
        if data[tag] != 1 || data[tag + 1..tag + 33] != admin.address().as_ref()[..] {
            return Err(EchamberError::Unauthorized.into());
        }
    }

    validate_royalty(royalty_bps)?;
    validate_max_post_len(max_post_len)?;
    validate_renderer_uri(renderer_uri)?;
    if collection_name.is_empty()
        || collection_name.len() > MAX_COLLECTION_NAME_LEN
        || collection_uri.len() > MAX_COLLECTION_URI_LEN
    {
        return Err(EchamberError::InvalidCollectionMetadata.into());
    }

    let config_bump = [CONFIG_BUMP];
    create_pda_account(
        admin,
        config,
        CONFIG_SPACE,
        &[Seed::from(CONFIG_SEED), Seed::from(&config_bump)],
    )?;
    Config {
        admin: *admin.address(),
        collection: COLLECTION_ADDRESS,
        royalty_bps,
        max_post_len,
        renderer_uri: renderer_uri.into(),
        bump: CONFIG_BUMP,
        core_authority_bump: CORE_AUTHORITY_BUMP,
        collection_bump: COLLECTION_BUMP,
        reserved: [0; 64],
    }
    .store(config)?;

    let collection_bump = [COLLECTION_BUMP];
    let collection_seeds = [Seed::from(COLLECTION_SEED), Seed::from(&collection_bump)];
    create_collection_v2(
        collection,
        core_authority,
        admin,
        system_program,
        collection_name,
        collection_uri,
        &[Signer::from(&collection_seeds)],
    )
}
