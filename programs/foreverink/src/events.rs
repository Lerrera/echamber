//! Events in the Anchor format.
//!
//! `emit_log` writes the event to the program log, like Anchor `emit!`.
//! `emit_cpi` puts the event into the data of a CPI to this program, like Anchor `emit_cpi!`.
//! The RPC can truncate logs, but it does not truncate instruction data.

use alloc::vec::Vec;
use pinocchio::{
    cpi::{invoke_signed, Seed, Signer},
    error::ProgramError,
    instruction::{InstructionAccount, InstructionView},
    AccountView, Address, ProgramResult,
};

use crate::borsh::Writer;
use crate::constants::*;
use crate::log::log_data;
use crate::ID;

pub struct PostCreated<'a> {
    pub post: &'a Address,
    pub author_profile: &'a Address,
    pub owner: &'a Address,
    pub index: u64,
    pub parent: Option<&'a Address>,
    pub created_at: i64,
}

impl PostCreated<'_> {
    pub fn data(&self) -> Vec<u8> {
        let mut out = Vec::with_capacity(8 + 32 * 4 + 1 + 16);
        out.extend_from_slice(&POST_CREATED_DISCRIMINATOR);
        out.put_address(self.post);
        out.put_address(self.author_profile);
        out.put_address(self.owner);
        out.put_u64(self.index);
        out.put_option_address(self.parent);
        out.put_i64(self.created_at);
        out
    }
}

pub fn profile_created(profile: &Address, creator: &Address) -> Vec<u8> {
    let mut out = Vec::with_capacity(8 + 64);
    out.extend_from_slice(&PROFILE_CREATED_DISCRIMINATOR);
    out.put_address(profile);
    out.put_address(creator);
    out
}

pub fn profile_authority_changed(
    profile: &Address,
    old_authority: &Address,
    new_authority: &Address,
) -> Vec<u8> {
    let mut out = Vec::with_capacity(8 + 96);
    out.extend_from_slice(&PROFILE_AUTHORITY_CHANGED_DISCRIMINATOR);
    out.put_address(profile);
    out.put_address(old_authority);
    out.put_address(new_authority);
    out
}

/// Writes an event (discriminator and data) to the log as one "Program data:" line.
pub fn emit_log(event: &[u8]) {
    log_data(event);
}

/// Sends an event in the data of a CPI to this program. The event authority PDA signs the CPI.
/// The `program` account of this program must be in the transaction.
pub fn emit_cpi(event_authority: &AccountView, event: &[u8]) -> ProgramResult {
    let mut data = Vec::with_capacity(8 + event.len());
    data.extend_from_slice(&EVENT_IX_TAG_LE);
    data.extend_from_slice(event);
    let accounts = [InstructionAccount::readonly_signer(
        event_authority.address(),
    )];
    let instruction = InstructionView {
        program_id: &ID,
        accounts: &accounts,
        data: &data,
    };
    let bump = [EVENT_AUTHORITY_BUMP];
    let seeds = [Seed::from(EVENT_AUTHORITY_SEED), Seed::from(&bump)];
    invoke_signed(&instruction, &[event_authority], &[Signer::from(&seeds)])
}

/// Handles the event CPI. Only the event authority PDA of this program can sign it.
/// Thus, an event in this instruction always comes from this program.
pub fn process_event_cpi(accounts: &[AccountView]) -> ProgramResult {
    let [event_authority, ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    if !event_authority.is_signer() {
        return Err(ProgramError::MissingRequiredSignature);
    }
    if event_authority.address() != &EVENT_AUTHORITY_ADDRESS {
        return Err(ProgramError::InvalidSeeds);
    }
    Ok(())
}
