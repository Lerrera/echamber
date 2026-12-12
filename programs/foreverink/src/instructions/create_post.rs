use alloc::{string::String, vec::Vec};
use pinocchio::{
    cpi::{Seed, Signer},
    error::ProgramError,
    sysvars::{clock::Clock, Sysvar},
    AccountView, Address, ProgramResult,
};

use crate::borsh::Reader;
use crate::checks::*;
use crate::constants::*;
use crate::error::ForeverinkError;
use crate::events::{emit_cpi, PostCreated};
use crate::mpl_core::{self, AttributeValue, CreateV2Accounts};
use crate::state::*;
use crate::ID;

/// The attribute of a reply that holds the address of its parent post.
const PARENT_ATTRIBUTE: &[u8] = b"parent";

/// Creates a post as a Core asset at PDA(["post", profile, post_count]).
/// The author pays the rent and becomes the first owner of the post.
///
/// Accounts: author (writable, signer), config, profile (writable), post (writable),
/// collection (writable), core_authority, parent (optional), system_program, mpl_core_program,
/// event_authority, program.
/// Args: text: String, image: Option<[u8; 32]>.
///
/// `image` is the Arweave id of the metadata JSON of the post (name, image, and so on).
/// With an image, the Core `uri` is `config.uri_prefix + base64url(image)`. Without one, it is empty.
/// The program cannot read Arweave. Thus, it cannot check that the image shows the text.
/// A client that sends only the text (an older client) creates a post without an image.
///
/// A client that sends no parent puts the address of this program in the `parent` position,
/// as in Anchor. The parent must be a post that is not a reply.
pub fn process(accounts: &mut [AccountView], args: &[u8]) -> ProgramResult {
    let [author, config, profile, post, collection, core_authority, parent, system_program, mpl_core_program, event_authority, program, ..] =
        accounts
    else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    let mut reader = Reader::instruction(args);
    let text = reader.string()?;
    let image: Option<[u8; 32]> = if reader.is_empty() {
        None
    } else {
        reader.option_bytes()?
    };

    require_signer_writable(author)?;
    let config = Config::load(config)?;
    require_writable(profile)?;
    let mut profile_state = Profile::load(profile)?;
    if profile_state.authority != *author.address() {
        return Err(ForeverinkError::Unauthorized.into());
    }
    let index = profile_state.post_count;
    let index_bytes = index.to_le_bytes();
    let (expected_post, post_bump) =
        Address::find_program_address(&[POST_SEED, profile.address().as_ref(), &index_bytes], &ID);
    require_address(post, &expected_post)?;
    require_writable(post)?;
    require_address(collection, &config.collection)?;
    require_writable(collection)?;
    require_address(core_authority, &CORE_AUTHORITY_ADDRESS)?;
    require_program(system_program, &SYSTEM_PROGRAM_ID)?;
    require_program(mpl_core_program, &MPL_CORE_ID)?;
    require_address(event_authority, &EVENT_AUTHORITY_ADDRESS)?;
    require_program(program, &ID)?;

    if text.trim().is_empty() {
        return Err(ForeverinkError::EmptyPost.into());
    }
    if text.len() > config.max_post_len as usize {
        return Err(ForeverinkError::PostTooLong.into());
    }

    // A reply answers a post. A reply cannot have replies. Thus, a thread has only one level.
    let parent_key = if parent.address() == &ID {
        None
    } else {
        if !parent.owned_by(&MPL_CORE_ID) {
            return Err(ForeverinkError::InvalidParent.into());
        }
        let data = parent.try_borrow()?;
        if !mpl_core::is_asset_in_collection(&data, &config.collection) {
            return Err(ForeverinkError::InvalidParent.into());
        }
        // Only this program mints into the collection, and the Attributes plugin is immutable.
        // Thus, the "parent" attribute shows if the parent is a reply.
        match mpl_core::asset_has_attribute(&data, PARENT_ATTRIBUTE) {
            Some(false) => {}
            Some(true) => return Err(ForeverinkError::ReplyToReply.into()),
            None => return Err(ForeverinkError::InvalidParent.into()),
        }
        Some(*parent.address())
    };

    let now = Clock::get()?.unix_timestamp;
    let profile_key = *profile.address();
    let post_key = *post.address();

    let mut attributes: Vec<(&[u8], AttributeValue)> = Vec::with_capacity(5);
    attributes.push((b"text", AttributeValue::Text(text.as_bytes())));
    attributes.push((b"author", AttributeValue::Base58(&profile_key)));
    attributes.push((b"index", AttributeValue::U64(index)));
    attributes.push((b"created_at", AttributeValue::I64(now)));
    if let Some(parent) = &parent_key {
        attributes.push((PARENT_ATTRIBUTE, AttributeValue::Base58(parent)));
    }

    let name = post_name(text);
    let mut uri = Vec::new();
    if let Some(image) = &image {
        if config.uri_prefix.is_empty() {
            return Err(ForeverinkError::NoUriPrefix.into());
        }
        uri.extend_from_slice(config.uri_prefix.as_bytes());
        crate::encode::push_base64url(&mut uri, image);
    }
    // Resale royalties go to the author profile, not to a wallet.
    // Thus, the royalties stay with the author after a change of wallet.
    let data = mpl_core::post_create_data(
        name.as_bytes(),
        &uri,
        &attributes,
        config.royalty_bps,
        &profile_key,
    );

    let post_bump = [post_bump];
    let post_seeds = [
        Seed::from(POST_SEED),
        Seed::from(profile_key.as_ref()),
        Seed::from(&index_bytes),
        Seed::from(&post_bump),
    ];
    let authority_bump = [CORE_AUTHORITY_BUMP];
    let authority_seeds = [Seed::from(CORE_AUTHORITY_SEED), Seed::from(&authority_bump)];
    mpl_core::create_v2(
        CreateV2Accounts {
            asset: post,
            collection,
            authority: core_authority,
            payer: author,
            system_program,
            mpl_core_program,
        },
        &data,
        &[Signer::from(&post_seeds), Signer::from(&authority_seeds)],
    )?;

    profile_state.post_count = index.checked_add(1).ok_or(ForeverinkError::MathOverflow)?;
    profile_state.store(profile)?;

    let event = PostCreated {
        post: &post_key,
        author_profile: &profile_key,
        owner: author.address(),
        index,
        parent: parent_key.as_ref(),
        created_at: now,
    };
    emit_cpi(event_authority, &event.data())
}

/// Returns the first `POST_NAME_MAX_CHARS` characters of the text on one line.
/// Wallets show this name.
pub fn post_name(text: &str) -> String {
    let one_line: String = text
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    let trimmed = one_line.trim();
    let mut name: String = trimmed.chars().take(POST_NAME_MAX_CHARS).collect();
    if trimmed.chars().count() > POST_NAME_MAX_CHARS {
        name.pop();
        name.push('…');
    }
    name
}

#[cfg(test)]
mod tests {
    use super::post_name;

    #[test]
    fn short_text_kept() {
        assert_eq!(post_name("hello world"), "hello world");
    }

    #[test]
    fn long_text_truncated_on_char_boundary() {
        let text = "ä".repeat(40);
        let name = post_name(&text);
        assert_eq!(name.chars().count(), 32);
        assert!(name.ends_with('…'));
    }

    #[test]
    fn newlines_flattened() {
        assert_eq!(post_name("a\nb\tc"), "a b c");
    }
}
