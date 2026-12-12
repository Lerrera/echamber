//! The accounts of the program. The layouts are the Anchor (Borsh) layouts in `idl/foreverink.json`:
//! an 8-byte discriminator, then the fields in order.

use alloc::{string::String, vec::Vec};
use pinocchio::{error::ProgramError, AccountView, Address, ProgramResult};

use crate::borsh::{Reader, Writer};
use crate::checks::require_program_account;
use crate::constants::*;
use crate::error::ForeverinkError;
use crate::ID;

/// The account size of `Config`, as Anchor `InitSpace` calculated it.
pub const CONFIG_SPACE: usize = 8 + 32 + 32 + 2 + 2 + (4 + MAX_URI_PREFIX_LEN) + 1 + 1 + 1 + 64;
/// The account size of `Profile`, as Anchor `InitSpace` calculated it.
pub const PROFILE_SPACE: usize =
    8 + 32 + 32 + (1 + 32) + (4 + MAX_DISPLAY_NAME_LEN) + (4 + MAX_BIO_LEN) + 8 + 8 + 1 + 32;

/// Writes `bytes` at the start of the account data and sets the rest of the data to zero.
fn store(account: &mut AccountView, bytes: &[u8]) -> ProgramResult {
    let mut data = account.try_borrow_mut()?;
    if bytes.len() > data.len() {
        return Err(ProgramError::AccountDataTooSmall);
    }
    let (head, tail) = data.split_at_mut(bytes.len());
    head.copy_from_slice(bytes);
    tail.fill(0);
    Ok(())
}

/// Global settings. The address is PDA(["config"]).
/// `create_post` only reads this account. Thus, it does not write-lock the config.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Config {
    pub admin: Address,
    /// The Core collection that contains all posts. Its address is PDA(["collection"]).
    pub collection: Address,
    /// The resale royalty. The program writes this value into the Royalties plugin of each new post.
    pub royalty_bps: u16,
    pub max_post_len: u16,
    /// The start of the Core `uri` of a post with an image, for example "https://ardrive.net/".
    /// The `uri` of such a post is `uri_prefix + base64url(image)`: an Arweave gateway URL of the
    /// metadata JSON. An empty prefix turns post images off.
    pub uri_prefix: String,
    pub bump: u8,
    pub core_authority_bump: u8,
    pub collection_bump: u8,
    /// Space for future fields. New fields can use this space without a migration.
    pub reserved: [u8; 64],
}

impl Config {
    /// Loads the config. Checks the address, the owner, and the discriminator.
    pub fn load(account: &AccountView) -> Result<Self, ProgramError> {
        if account.address() != &CONFIG_ADDRESS {
            return Err(ProgramError::InvalidSeeds);
        }
        require_program_account(account, &CONFIG_DISCRIMINATOR)?;
        Self::parse(&account.try_borrow()?)
    }

    pub fn parse(data: &[u8]) -> Result<Self, ProgramError> {
        let mut reader = Reader::account(data.get(8..).ok_or(ProgramError::InvalidAccountData)?);
        Ok(Self {
            admin: reader.address()?,
            collection: reader.address()?,
            royalty_bps: reader.u16()?,
            max_post_len: reader.u16()?,
            uri_prefix: reader.string()?.into(),
            bump: reader.u8()?,
            core_authority_bump: reader.u8()?,
            collection_bump: reader.u8()?,
            reserved: reader.bytes()?,
        })
    }

    pub fn serialize(&self) -> Vec<u8> {
        let mut out = Vec::with_capacity(CONFIG_SPACE);
        out.extend_from_slice(&CONFIG_DISCRIMINATOR);
        out.put_address(&self.admin);
        out.put_address(&self.collection);
        out.put_u16(self.royalty_bps);
        out.put_u16(self.max_post_len);
        out.put_str(self.uri_prefix.as_bytes());
        out.push(self.bump);
        out.push(self.core_authority_bump);
        out.push(self.collection_bump);
        out.extend_from_slice(&self.reserved);
        out
    }

    pub fn store(&self, account: &mut AccountView) -> ProgramResult {
        store(account, &self.serialize())
    }
}

pub fn validate_royalty(royalty_bps: u16) -> ProgramResult {
    if royalty_bps > MAX_ROYALTY_BPS {
        return Err(ForeverinkError::InvalidRoyalty.into());
    }
    Ok(())
}

pub fn validate_max_post_len(max_post_len: u16) -> ProgramResult {
    if max_post_len == 0 || max_post_len > MAX_POST_LEN {
        return Err(ForeverinkError::InvalidMaxPostLen.into());
    }
    Ok(())
}

pub fn validate_uri_prefix(uri_prefix: &str) -> ProgramResult {
    if uri_prefix.len() > MAX_URI_PREFIX_LEN {
        return Err(ForeverinkError::UriPrefixTooLong.into());
    }
    Ok(())
}

/// The identity of an author and the account that keeps the earnings of the author.
/// Its address is PDA(["profile", creator]).
///
/// The current authority can move the profile to a different wallet.
/// After a change of wallet, the profile, the authorship of all posts, and the earnings stay the same.
/// The resale royalties go to this account. Only the current authority can withdraw them.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Profile {
    /// The wallet that created the profile. This value is part of the seeds. It never changes.
    pub creator: Address,
    /// The wallet that controls the profile now. This field is at byte offset 40.
    /// Thus, clients can use a memcmp filter to find the profile of a wallet.
    pub authority: Address,
    pub pending_authority: Option<Address>,
    pub display_name: String,
    pub bio: String,
    /// The number of posts that this profile created. It is also the index of the next post.
    pub post_count: u64,
    pub created_at: i64,
    pub bump: u8,
    pub reserved: [u8; 32],
}

impl Profile {
    /// Loads a profile. Checks the owner, the discriminator, and the PDA address.
    pub fn load(account: &AccountView) -> Result<Self, ProgramError> {
        require_program_account(account, &PROFILE_DISCRIMINATOR)?;
        let profile = Self::parse(&account.try_borrow()?)?;
        // The program wrote the canonical bump when it created the account.
        // Thus, a hash of the seeds and the bump is sufficient. No curve check is necessary.
        let expected = Address::derive_address(
            &[PROFILE_SEED, profile.creator.as_ref()],
            Some(profile.bump),
            &ID,
        );
        if account.address() != &expected {
            return Err(ProgramError::InvalidSeeds);
        }
        Ok(profile)
    }

    pub fn parse(data: &[u8]) -> Result<Self, ProgramError> {
        let mut reader = Reader::account(data.get(8..).ok_or(ProgramError::InvalidAccountData)?);
        Ok(Self {
            creator: reader.address()?,
            authority: reader.address()?,
            pending_authority: reader.option_address()?,
            display_name: reader.string()?.into(),
            bio: reader.string()?.into(),
            post_count: reader.u64()?,
            created_at: reader.i64()?,
            bump: reader.u8()?,
            reserved: reader.bytes()?,
        })
    }

    pub fn serialize(&self) -> Vec<u8> {
        let mut out = Vec::with_capacity(PROFILE_SPACE);
        out.extend_from_slice(&PROFILE_DISCRIMINATOR);
        out.put_address(&self.creator);
        out.put_address(&self.authority);
        out.put_option_address(self.pending_authority.as_ref());
        out.put_str(self.display_name.as_bytes());
        out.put_str(self.bio.as_bytes());
        out.put_u64(self.post_count);
        out.put_i64(self.created_at);
        out.push(self.bump);
        out.extend_from_slice(&self.reserved);
        out
    }

    pub fn store(&self, account: &mut AccountView) -> ProgramResult {
        store(account, &self.serialize())
    }
}

pub fn validate_profile_text(display_name: &str, bio: &str) -> ProgramResult {
    if display_name.len() > MAX_DISPLAY_NAME_LEN {
        return Err(ForeverinkError::DisplayNameTooLong.into());
    }
    if bio.len() > MAX_BIO_LEN {
        return Err(ForeverinkError::BioTooLong.into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn address(byte: u8) -> Address {
        Address::new_from_array([byte; 32])
    }

    fn profile(pending: Option<Address>) -> Profile {
        Profile {
            creator: address(1),
            authority: address(2),
            pending_authority: pending,
            display_name: "alice".into(),
            bio: "posting on-chain".into(),
            post_count: 3,
            created_at: 1_765_000_000,
            bump: 254,
            reserved: [0; 32],
        }
    }

    #[test]
    fn sizes_match_anchor() {
        assert_eq!(CONFIG_SPACE, 247);
        assert_eq!(PROFILE_SPACE, 354);
    }

    #[test]
    fn config_roundtrip() {
        let config = Config {
            admin: address(7),
            collection: COLLECTION_ADDRESS,
            royalty_bps: 500,
            max_post_len: 500,
            uri_prefix: "https://example.com/p/".into(),
            bump: CONFIG_BUMP,
            core_authority_bump: CORE_AUTHORITY_BUMP,
            collection_bump: COLLECTION_BUMP,
            reserved: [0; 64],
        };
        let mut data = config.serialize();
        data.resize(CONFIG_SPACE, 0);
        assert_eq!(Config::parse(&data).unwrap(), config);
    }

    #[test]
    fn profile_roundtrip_and_offsets() {
        for pending in [None, Some(address(9))] {
            let profile = profile(pending);
            let mut data = profile.serialize();
            assert!(data.len() <= PROFILE_SPACE);
            data.resize(PROFILE_SPACE, 0);
            assert_eq!(Profile::parse(&data).unwrap(), profile);
            // The app finds profiles with memcmp filters at these offsets.
            assert_eq!(&data[40..72], address(2).as_ref());
            assert_eq!(data[72], pending.is_some() as u8);
        }
        let data = profile(Some(address(9))).serialize();
        assert_eq!(&data[73..105], address(9).as_ref());
    }

    #[test]
    fn validation() {
        assert!(validate_royalty(MAX_ROYALTY_BPS).is_ok());
        assert!(validate_royalty(MAX_ROYALTY_BPS + 1).is_err());
        assert!(validate_max_post_len(MAX_POST_LEN).is_ok());
        assert!(validate_max_post_len(0).is_err());
        assert!(validate_max_post_len(MAX_POST_LEN + 1).is_err());
        assert!(validate_profile_text("alice", "").is_ok());
        assert!(validate_profile_text(&"a".repeat(MAX_DISPLAY_NAME_LEN + 1), "").is_err());
        assert!(validate_profile_text("alice", &"b".repeat(MAX_BIO_LEN + 1)).is_err());
    }
}
