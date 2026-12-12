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
const KEY_PLUGIN_HEADER_V1: u8 = 3;
const KEY_PLUGIN_REGISTRY_V1: u8 = 4;
const UPDATE_AUTHORITY_NONE: u8 = 0;
const UPDATE_AUTHORITY_COLLECTION: u8 = 2;
/// The plugin authority `Address { address }`. It is the only plugin authority with data.
const PLUGIN_AUTHORITY_ADDRESS: u8 = 3;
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

/// Returns true if the Attributes plugin of a Core asset has an attribute with the key `key`.
/// Returns `None` if the data is not a valid asset.
///
/// Layout: `BaseAssetV1`, then a `PluginHeaderV1` with the offset of the `PluginRegistryV1`.
/// Each record of the registry gives the offset of one plugin. The plugin data at that offset
/// starts with the plugin type.
#[inline(never)]
pub fn asset_has_attribute(data: &[u8], key: &[u8]) -> Option<bool> {
    let mut asset = Cursor { data, pos: 0 };
    if asset.u8()? != KEY_ASSET_V1 {
        return None;
    }
    asset.take(32)?; // owner
    if asset.u8()? != UPDATE_AUTHORITY_NONE {
        asset.take(32)?;
    }
    asset.string()?; // name
    asset.string()?; // uri
    if asset.u8()? != NONE {
        asset.take(8)?; // seq
    }
    if asset.pos == data.len() {
        return Some(false); // no plugins
    }
    if asset.u8()? != KEY_PLUGIN_HEADER_V1 {
        return None;
    }
    let mut registry = Cursor::at(data, asset.u64()?)?;
    if registry.u8()? != KEY_PLUGIN_REGISTRY_V1 {
        return None;
    }
    for _ in 0..registry.u32()? {
        let plugin_type = registry.u8()?;
        if registry.u8()? == PLUGIN_AUTHORITY_ADDRESS {
            registry.take(32)?;
        }
        let offset = registry.u64()?;
        if plugin_type != PLUGIN_ATTRIBUTES {
            continue;
        }
        let mut plugin = Cursor::at(data, offset)?;
        if plugin.u8()? != PLUGIN_ATTRIBUTES {
            return None;
        }
        for _ in 0..plugin.u32()? {
            let name = plugin.string()?;
            plugin.string()?; // value
            if name == key {
                return Some(true);
            }
        }
        return Some(false);
    }
    Some(false)
}

/// A position in account data. Each read returns `None` if the data ends too soon.
struct Cursor<'a> {
    data: &'a [u8],
    pos: usize,
}

impl<'a> Cursor<'a> {
    fn at(data: &'a [u8], pos: u64) -> Option<Self> {
        let pos = usize::try_from(pos).ok().filter(|pos| *pos <= data.len())?;
        Some(Self { data, pos })
    }

    #[inline(never)]
    fn take(&mut self, len: usize) -> Option<&'a [u8]> {
        let bytes = self.data.get(self.pos..self.pos.checked_add(len)?)?;
        self.pos += len;
        Some(bytes)
    }

    fn u8(&mut self) -> Option<u8> {
        Some(self.take(1)?[0])
    }

    fn u32(&mut self) -> Option<u32> {
        Some(u32::from_le_bytes(self.take(4)?.try_into().ok()?))
    }

    fn u64(&mut self) -> Option<u64> {
        Some(u64::from_le_bytes(self.take(8)?.try_into().ok()?))
    }

    /// Reads a Borsh string as raw bytes: a u32 length, then the bytes.
    fn string(&mut self) -> Option<&'a [u8]> {
        let len = self.u32()? as usize;
        self.take(len)
    }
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

    /// Builds the account data of an asset with a Royalties plugin and an Attributes plugin.
    /// The Royalties record has an `Address` authority, which has 32 bytes of data.
    fn asset_with_attributes(keys: &[&[u8]]) -> Vec<u8> {
        let mut data = vec![KEY_ASSET_V1];
        data.extend_from_slice(&[1; 32]); // owner
        data.push(UPDATE_AUTHORITY_COLLECTION);
        data.extend_from_slice(&[5; 32]);
        data.put_str(b"hi"); // name
        data.put_str(b""); // uri
        data.push(NONE); // seq
        let header = data.len();
        data.push(KEY_PLUGIN_HEADER_V1);
        data.put_u64(0); // the registry offset, set below

        let royalties = data.len() as u64;
        data.extend_from_slice(&[PLUGIN_ROYALTIES, 0, 0, 0, 0, 0, 0, RULE_SET_NONE]);
        let attributes = data.len() as u64;
        data.push(PLUGIN_ATTRIBUTES);
        data.put_u32(keys.len() as u32);
        for key in keys {
            data.put_str(key);
            data.put_str(b"value");
        }

        let registry = data.len() as u64;
        data[header + 1..header + 9].copy_from_slice(&registry.to_le_bytes());
        data.push(KEY_PLUGIN_REGISTRY_V1);
        data.put_u32(2);
        data.extend_from_slice(&[PLUGIN_ROYALTIES, PLUGIN_AUTHORITY_ADDRESS]);
        data.extend_from_slice(&[9; 32]);
        data.put_u64(royalties);
        data.extend_from_slice(&[PLUGIN_ATTRIBUTES, PLUGIN_AUTHORITY_NONE]);
        data.put_u64(attributes);
        data.put_u32(0); // external registry
        data
    }

    #[test]
    fn finds_attribute() {
        let reply = asset_with_attributes(&[b"text", b"author", b"parent"]);
        assert_eq!(asset_has_attribute(&reply, b"parent"), Some(true));
        assert_eq!(asset_has_attribute(&reply, b"text"), Some(true));
        let post = asset_with_attributes(&[b"text", b"author", b"index"]);
        assert_eq!(asset_has_attribute(&post, b"parent"), Some(false));
        // A key that starts the same way is a different key.
        let other = asset_with_attributes(&[b"parents"]);
        assert_eq!(asset_has_attribute(&other, b"parent"), Some(false));
    }

    #[test]
    fn attribute_check_rejects_bad_data() {
        let mut data = asset_with_attributes(&[b"parent"]);
        assert!(asset_has_attribute(&data[..data.len() - 30], b"parent").is_none());
        assert!(asset_has_attribute(&[0], b"parent").is_none());
        // A registry offset after the end of the data.
        let header = 1 + 32 + 33 + 6 + 4 + 1;
        data[header + 1..header + 9].copy_from_slice(&u64::MAX.to_le_bytes());
        assert!(asset_has_attribute(&data, b"parent").is_none());
    }

    #[test]
    fn asset_without_plugins_has_no_attributes() {
        let mut data = vec![KEY_ASSET_V1];
        data.extend_from_slice(&[1; 32]);
        data.push(UPDATE_AUTHORITY_NONE);
        data.put_str(b"hi");
        data.put_str(b"");
        data.push(NONE);
        assert_eq!(asset_has_attribute(&data, b"parent"), Some(false));
    }
}
