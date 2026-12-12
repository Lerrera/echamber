//! The Metaplex Core instructions that the program calls, built by hand.
//! The layouts come from the `mpl-core` 0.12 Rust client (generated code).

use alloc::vec::Vec;
use pinocchio::{
    cpi::{invoke_signed, Signer},
    instruction::{InstructionAccount, InstructionView},
    AccountView, Address, ProgramResult,
};

use crate::borsh::Writer;
use crate::constants::MPL_CORE_ID;

const UPDATE_COLLECTION_V1: u8 = 16;
const CREATE_V2: u8 = 20;
const CREATE_COLLECTION_V2: u8 = 21;

// Borsh enum indexes of the Core types.
const DATA_STATE_ACCOUNT_STATE: u8 = 0;
const PLUGIN_ROYALTIES: u8 = 0;
const PLUGIN_ATTRIBUTES: u8 = 6;
const PLUGIN_AUTHORITY_NONE: u8 = 0;
const RULE_SET_NONE: u8 = 0;
const NONE: u8 = 0;
const SOME: u8 = 1;

// Byte offsets in a Core asset account (`BaseAssetV1`).
const KEY_ASSET_V1: u8 = 1;
const UPDATE_AUTHORITY_COLLECTION: u8 = 2;
const ASSET_UPDATE_AUTHORITY_TAG: usize = 1 + 32;
const ASSET_UPDATE_AUTHORITY_ADDRESS: usize = ASSET_UPDATE_AUTHORITY_TAG + 1;

/// Creates the collection. The collection PDA signs. The update authority does not sign.
pub fn create_collection_v2(
    collection: &AccountView,
    update_authority: &AccountView,
    payer: &AccountView,
    system_program: &AccountView,
    name: &str,
    uri: &str,
    signers: &[Signer],
) -> ProgramResult {
    let mut data = Vec::with_capacity(1 + 4 + name.len() + 4 + uri.len() + 2);
    data.push(CREATE_COLLECTION_V2);
    data.put_str(name.as_bytes());
    data.put_str(uri.as_bytes());
    data.push(NONE); // plugins
    data.push(NONE); // external_plugin_adapters
    let accounts = [
        InstructionAccount::writable_signer(collection.address()),
        InstructionAccount::readonly(update_authority.address()),
        InstructionAccount::writable_signer(payer.address()),
        InstructionAccount::readonly(system_program.address()),
    ];
    let instruction = InstructionView {
        program_id: &MPL_CORE_ID,
        accounts: &accounts,
        data: &data,
    };
    invoke_signed(
        &instruction,
        &[collection, update_authority, payer, system_program],
        signers,
    )
}

/// Changes the name, the uri, or both, of the collection. `None` keeps the current value.
/// The update authority of the collection (the core authority PDA) signs.
/// The payer pays for the extra rent when the collection account grows.
pub fn update_collection_v1(
    collection: &AccountView,
    payer: &AccountView,
    update_authority: &AccountView,
    system_program: &AccountView,
    mpl_core_program: &AccountView,
    name: Option<&str>,
    uri: Option<&str>,
    signers: &[Signer],
) -> ProgramResult {
    let mut data =
        Vec::with_capacity(1 + 2 * (1 + 4) + name.map_or(0, str::len) + uri.map_or(0, str::len));
    data.push(UPDATE_COLLECTION_V1);
    for value in [name, uri] {
        match value {
            Some(value) => {
                data.push(SOME);
                data.put_str(value.as_bytes());
            }
            None => data.push(NONE),
        }
    }
    let accounts = [
        InstructionAccount::writable(collection.address()),
        InstructionAccount::writable_signer(payer.address()),
        InstructionAccount::readonly_signer(update_authority.address()),
        InstructionAccount::readonly(&MPL_CORE_ID), // no new update authority
        InstructionAccount::readonly(system_program.address()),
        InstructionAccount::readonly(&MPL_CORE_ID), // no log wrapper
    ];
    let instruction = InstructionView {
        program_id: &MPL_CORE_ID,
        accounts: &accounts,
        data: &data,
    };
    invoke_signed(
        &instruction,
        &[
            collection,
            payer,
            update_authority,
            mpl_core_program,
            system_program,
            mpl_core_program,
        ],
        signers,
    )
}

/// One string attribute of a post. The value is raw UTF-8 or a value that `write` appends.
pub enum AttributeValue<'a> {
    Text(&'a [u8]),
    Base58(&'a Address),
    U64(u64),
    I64(i64),
}

/// Builds the data of a `CreateV2` instruction for a post:
/// an immutable Attributes plugin and, if `royalty_bps > 0`, an immutable Royalties plugin.
pub fn post_create_data(
    name: &[u8],
    uri: &[u8],
    attributes: &[(&[u8], AttributeValue)],
    royalty_bps: u16,
    royalty_receiver: &Address,
) -> Vec<u8> {
    let mut data = Vec::with_capacity(1024);
    data.push(CREATE_V2);
    data.push(DATA_STATE_ACCOUNT_STATE);
    data.put_str(name);
    data.put_str(uri);

    data.push(SOME); // plugins
    data.put_u32(if royalty_bps > 0 { 2 } else { 1 });

    data.push(PLUGIN_ATTRIBUTES);
    data.put_u32(attributes.len() as u32);
    for (key, value) in attributes {
        data.put_str(key);
        let start = data.begin_str();
        match value {
            AttributeValue::Text(text) => data.extend_from_slice(text),
            AttributeValue::Base58(address) => {
                crate::encode::push_base58(&mut data, address.as_array())
            }
            AttributeValue::U64(number) => crate::encode::push_u64(&mut data, *number),
            AttributeValue::I64(number) => crate::encode::push_i64(&mut data, *number),
        }
        data.end_str(start);
    }
    // The plugin authority is `None`. Thus, nobody can change the post later.
    data.push(SOME);
    data.push(PLUGIN_AUTHORITY_NONE);

    if royalty_bps > 0 {
        data.push(PLUGIN_ROYALTIES);
        data.put_u16(royalty_bps);
        data.put_u32(1); // creators
        data.put_address(royalty_receiver);
        data.push(100); // percentage
        data.push(RULE_SET_NONE);
        data.push(SOME);
        data.push(PLUGIN_AUTHORITY_NONE);
    }

    data.push(NONE); // external_plugin_adapters
    data
}

/// The accounts of a `CreateV2` call for a post.
pub struct CreateV2Accounts<'a> {
    pub asset: &'a AccountView,
    pub collection: &'a AccountView,
    pub authority: &'a AccountView,
    /// The payer is also the owner of the new asset.
    pub payer: &'a AccountView,
    pub system_program: &'a AccountView,
    pub mpl_core_program: &'a AccountView,
}

/// Creates a Core asset in a collection. The asset PDA and the collection authority sign.
/// The asset has no update authority of its own. The collection is its update authority.
pub fn create_v2(accounts: CreateV2Accounts, data: &[u8], signers: &[Signer]) -> ProgramResult {
    let core = accounts.mpl_core_program;
    let instruction_accounts = [
        InstructionAccount::writable_signer(accounts.asset.address()),
        InstructionAccount::writable(accounts.collection.address()),
        InstructionAccount::readonly_signer(accounts.authority.address()),
        InstructionAccount::writable_signer(accounts.payer.address()),
        InstructionAccount::readonly(accounts.payer.address()), // owner
        InstructionAccount::readonly(&MPL_CORE_ID),             // no update authority
        InstructionAccount::readonly(accounts.system_program.address()),
        InstructionAccount::readonly(&MPL_CORE_ID), // no log wrapper
    ];
    let instruction = InstructionView {
        program_id: &MPL_CORE_ID,
        accounts: &instruction_accounts,
        data,
    };
    invoke_signed(
        &instruction,
        &[
            accounts.asset,
            accounts.collection,
            accounts.authority,
            accounts.payer,
            accounts.payer,
            core,
            accounts.system_program,
            core,
        ],
        signers,
    )
}

/// Returns true if the account is a live Core asset in the collection.
/// The caller must check that Metaplex Core owns the account.
pub fn is_asset_in_collection(data: &[u8], collection: &Address) -> bool {
    data.len() >= ASSET_UPDATE_AUTHORITY_ADDRESS + 32
        && data[0] == KEY_ASSET_V1
        && data[ASSET_UPDATE_AUTHORITY_TAG] == UPDATE_AUTHORITY_COLLECTION
        && data[ASSET_UPDATE_AUTHORITY_ADDRESS..ASSET_UPDATE_AUTHORITY_ADDRESS + 32]
            == collection.as_ref()[..]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn create_data_layout() {
        let profile = Address::new_from_array([3; 32]);
        let data = post_create_data(
            b"hi",
            b"",
            &[
                (b"text", AttributeValue::Text(b"hi")),
                (b"index", AttributeValue::U64(12)),
            ],
            500,
            &profile,
        );
        let mut expected = vec![CREATE_V2, 0, 2, 0, 0, 0, b'h', b'i', 0, 0, 0, 0];
        expected.extend_from_slice(&[1, 2, 0, 0, 0]); // Some(plugins), 2 plugins
        expected.extend_from_slice(&[6, 2, 0, 0, 0]); // Attributes, 2 attributes
        expected.extend_from_slice(&[4, 0, 0, 0, b't', b'e', b'x', b't', 2, 0, 0, 0, b'h', b'i']);
        expected.extend_from_slice(&[
            5, 0, 0, 0, b'i', b'n', b'd', b'e', b'x', 2, 0, 0, 0, b'1', b'2',
        ]);
        expected.extend_from_slice(&[1, 0]); // authority: Some(None)
        expected.extend_from_slice(&[0, 0xf4, 0x01, 1, 0, 0, 0]); // Royalties, 500 bps, 1 creator
        expected.extend_from_slice(&[3; 32]);
        expected.extend_from_slice(&[100, 0, 1, 0]); // 100%, RuleSet::None, Some(None)
        expected.push(0); // no external plugin adapters
        assert_eq!(data, expected);
    }

    #[test]
    fn asset_check() {
        let collection = Address::new_from_array([5; 32]);
        let mut data = vec![0u8; 80];
        data[0] = KEY_ASSET_V1;
        data[33] = UPDATE_AUTHORITY_COLLECTION;
        data[34..66].copy_from_slice(&[5; 32]);
        assert!(is_asset_in_collection(&data, &collection));
        assert!(!is_asset_in_collection(
            &data,
            &Address::new_from_array([6; 32])
        ));
        assert!(!is_asset_in_collection(&data[..60], &collection));
        // A burned asset has only the key byte.
        assert!(!is_asset_in_collection(&[0], &collection));
        data[0] = 5; // CollectionV1
        assert!(!is_asset_in_collection(&data, &collection));
    }
}
