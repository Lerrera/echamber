//! foreverink: fully on-chain social posts on Solana, written with Pinocchio.
//!
//! Each post is a Metaplex Core asset in one collection.
//! An immutable Attributes plugin keeps the post text on-chain.
//! Users can transfer and sell posts like any Core NFT.
//! A Royalties plugin pays the resale royalty to the author profile.
//!
//! The program uses the Anchor wire format: 8-byte instruction, account, and event
//! discriminators, Borsh data, Anchor error logs, and Anchor event CPIs.
//! Thus, Anchor and Codama clients work from the IDL in `idl/foreverink.json`.
//! When you change an instruction, an account, or an event, change the IDL too.

// The crate uses `std`. A `no_std` crate that allocates does not link with the SBF toolchain,
// because the toolchain does not supply an allocation error handler.
extern crate alloc;

pub mod borsh;
pub mod checks;
pub mod constants;
pub mod encode;
pub mod error;
pub mod events;
pub mod instructions;
pub mod log;
pub mod mpl_core;
pub mod state;

use constants::*;
use pinocchio::{error::ProgramError, AccountView, Address, ProgramResult};

/// The program address: A6oghkdCr626usr2VaC3qfeGkRemefNURZDogr3F39JU.
pub const ID: Address = Address::new_from_array([
    135, 53, 223, 108, 82, 163, 187, 15, 87, 187, 146, 94, 6, 54, 24, 200, 155, 159, 199, 242, 32,
    213, 202, 12, 69, 10, 158, 9, 224, 229, 69, 69,
]);

// The entrypoint, a bump allocator, and a panic handler that logs through a syscall.
#[cfg(target_os = "solana")]
pinocchio::entrypoint!(process_instruction);

pub fn process_instruction(
    _program_id: &Address,
    accounts: &mut [AccountView],
    data: &[u8],
) -> ProgramResult {
    let Some((discriminator, args)) = data.split_first_chunk::<8>() else {
        return Err(ProgramError::InvalidInstructionData);
    };
    match *discriminator {
        IX_INITIALIZE => instructions::initialize::process(accounts, args),
        IX_UPDATE_CONFIG => instructions::admin::update_config(accounts, args),
        IX_TRANSFER_ADMIN => instructions::admin::transfer_admin(accounts),
        IX_UPDATE_COLLECTION => instructions::admin::update_collection(accounts, args),
        IX_CREATE_PROFILE => instructions::profile::create_profile(accounts, args),
        IX_UPDATE_PROFILE => instructions::profile::update_profile(accounts, args),
        IX_PROPOSE_PROFILE_AUTHORITY => {
            instructions::profile::propose_profile_authority(accounts, args)
        }
        IX_ACCEPT_PROFILE_AUTHORITY => instructions::profile::accept_profile_authority(accounts),
        IX_WITHDRAW_EARNINGS => instructions::profile::withdraw_earnings(accounts, args),
        IX_CREATE_POST => instructions::create_post::process(accounts, args),
        EVENT_IX_TAG_LE => events::process_event_cpi(accounts),
        _ => Err(ProgramError::InvalidInstructionData),
    }
}
