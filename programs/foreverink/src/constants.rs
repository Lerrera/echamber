use pinocchio::Address;

use crate::ID;

// ---------------------------------------------------------------- other programs

pub const SYSTEM_PROGRAM_ID: Address = Address::new_from_array([0; 32]);
/// CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d
pub const MPL_CORE_ID: Address = Address::new_from_array([
    175, 84, 171, 16, 189, 151, 165, 66, 160, 158, 247, 179, 152, 137, 221, 12, 211, 148, 164, 204,
    233, 223, 166, 205, 201, 126, 190, 45, 35, 91, 167, 72,
]);
/// BPFLoaderUpgradeab1e11111111111111111111111
pub const BPF_LOADER_UPGRADEABLE_ID: Address = Address::new_from_array([
    2, 168, 246, 145, 78, 136, 161, 176, 226, 16, 21, 62, 247, 99, 174, 43, 0, 194, 185, 61, 22,
    193, 36, 210, 192, 83, 122, 16, 4, 128, 0, 0,
]);

// ---------------------------------------------------------------- seeds and PDAs

pub const CONFIG_SEED: &[u8] = b"config";
/// The PDA for the update authority of the Core collection. It signs each mint into the collection.
pub const CORE_AUTHORITY_SEED: &[u8] = b"core_authority";
pub const COLLECTION_SEED: &[u8] = b"collection";
pub const PROFILE_SEED: &[u8] = b"profile";
/// The address of a post is PDA(["post", profile, post_index as u64 LE]).
pub const POST_SEED: &[u8] = b"post";
/// The seed of the PDA that signs event CPIs. Anchor uses the same seed.
pub const EVENT_AUTHORITY_SEED: &[u8] = b"__event_authority";

// The canonical bumps of the PDAs with fixed seeds. A unit test checks each value.
pub const CONFIG_BUMP: u8 = 255;
pub const CORE_AUTHORITY_BUMP: u8 = 255;
pub const COLLECTION_BUMP: u8 = 255;
pub const EVENT_AUTHORITY_BUMP: u8 = 255;

// The compiler calculates these addresses. Thus, the program does not use a PDA syscall for them.
pub const CONFIG_ADDRESS: Address =
    Address::derive_address_const(&[CONFIG_SEED], Some(CONFIG_BUMP), &ID);
pub const CORE_AUTHORITY_ADDRESS: Address =
    Address::derive_address_const(&[CORE_AUTHORITY_SEED], Some(CORE_AUTHORITY_BUMP), &ID);
pub const COLLECTION_ADDRESS: Address =
    Address::derive_address_const(&[COLLECTION_SEED], Some(COLLECTION_BUMP), &ID);
pub const EVENT_AUTHORITY_ADDRESS: Address =
    Address::derive_address_const(&[EVENT_AUTHORITY_SEED], Some(EVENT_AUTHORITY_BUMP), &ID);

// ---------------------------------------------------------------- limits

/// The maximum resale royalty for the author of a post.
pub const MAX_ROYALTY_BPS: u16 = 1_000;
/// The maximum value of `Config.max_post_len`, in bytes of UTF-8.
/// With this value, a `create_post` transaction stays below the limit of 1232 bytes.
pub const MAX_POST_LEN: u16 = 500;
pub const MAX_DISPLAY_NAME_LEN: usize = 32;
pub const MAX_BIO_LEN: usize = 160;
pub const MAX_URI_PREFIX_LEN: usize = 100;
pub const MAX_COLLECTION_NAME_LEN: usize = 64;
pub const MAX_COLLECTION_URI_LEN: usize = 200;
/// The program copies this number of characters from the post text into the Core `name` field.
pub const POST_NAME_MAX_CHARS: usize = 32;

// ---------------------------------------------------------------- Anchor wire format
// Anchor calculates each discriminator as the first 8 bytes of a SHA-256 hash.
// Instructions use "global:<name>", accounts use "account:<Name>", and events use "event:<Name>".
// The values must agree with `idl/foreverink.json`.

pub const IX_INITIALIZE: [u8; 8] = [175, 175, 109, 31, 13, 152, 155, 237];
pub const IX_UPDATE_CONFIG: [u8; 8] = [29, 158, 252, 191, 10, 83, 219, 99];
pub const IX_TRANSFER_ADMIN: [u8; 8] = [42, 242, 66, 106, 228, 10, 111, 156];
pub const IX_CREATE_PROFILE: [u8; 8] = [225, 205, 234, 143, 17, 186, 50, 220];
pub const IX_UPDATE_PROFILE: [u8; 8] = [98, 67, 99, 206, 86, 115, 175, 1];
pub const IX_PROPOSE_PROFILE_AUTHORITY: [u8; 8] = [161, 177, 40, 209, 124, 110, 64, 24];
pub const IX_ACCEPT_PROFILE_AUTHORITY: [u8; 8] = [133, 15, 209, 177, 197, 182, 10, 117];
pub const IX_WITHDRAW_EARNINGS: [u8; 8] = [6, 132, 233, 254, 241, 87, 247, 185];
pub const IX_CREATE_POST: [u8; 8] = [123, 92, 184, 29, 231, 24, 15, 202];
pub const IX_UPDATE_COLLECTION: [u8; 8] = [97, 70, 36, 49, 138, 12, 199, 239];

pub const CONFIG_DISCRIMINATOR: [u8; 8] = [155, 12, 170, 224, 30, 250, 204, 130];
pub const PROFILE_DISCRIMINATOR: [u8; 8] = [184, 101, 165, 188, 95, 63, 127, 188];

pub const POST_CREATED_DISCRIMINATOR: [u8; 8] = [209, 178, 232, 24, 158, 92, 77, 227];
pub const PROFILE_CREATED_DISCRIMINATOR: [u8; 8] = [134, 233, 199, 153, 77, 206, 128, 94];
pub const PROFILE_AUTHORITY_CHANGED_DISCRIMINATOR: [u8; 8] = [215, 195, 251, 148, 3, 119, 223, 176];

/// The first 8 bytes of the instruction data of an Anchor event CPI (0x1d9acb512ea545e4, LE).
pub const EVENT_IX_TAG_LE: [u8; 8] = [0xe4, 0x45, 0xa5, 0x2e, 0x51, 0xcb, 0x9a, 0x1d];

#[cfg(test)]
mod tests {
    use super::*;

    fn canonical(seed: &[u8]) -> (Address, u8) {
        Address::find_program_address(&[seed], &ID)
    }

    #[test]
    fn fixed_pdas_are_canonical() {
        assert_eq!(canonical(CONFIG_SEED), (CONFIG_ADDRESS, CONFIG_BUMP));
        assert_eq!(
            canonical(CORE_AUTHORITY_SEED),
            (CORE_AUTHORITY_ADDRESS, CORE_AUTHORITY_BUMP)
        );
        assert_eq!(
            canonical(COLLECTION_SEED),
            (COLLECTION_ADDRESS, COLLECTION_BUMP)
        );
        assert_eq!(
            canonical(EVENT_AUTHORITY_SEED),
            (EVENT_AUTHORITY_ADDRESS, EVENT_AUTHORITY_BUMP)
        );
    }
}
