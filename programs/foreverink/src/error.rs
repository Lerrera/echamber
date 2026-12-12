use alloc::vec::Vec;
use pinocchio::error::ProgramError;

use crate::encode::push_u64;
use crate::log::log;

/// The custom errors of the program. The codes start at 6000, as in Anchor.
/// The order must agree with the `errors` list in `idl/foreverink.json`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum ForeverinkError {
    Unauthorized = 6000,
    InvalidRoyalty,
    InvalidMaxPostLen,
    UriPrefixTooLong,
    InvalidCollectionMetadata,
    EmptyPost,
    PostTooLong,
    DisplayNameTooLong,
    BioTooLong,
    InvalidParent,
    NoPendingAuthority,
    NothingToWithdraw,
    MathOverflow,
    NoUriPrefix,
    ReplyToReply,
}

impl ForeverinkError {
    pub fn name(self) -> &'static str {
        match self {
            Self::Unauthorized => "Unauthorized",
            Self::InvalidRoyalty => "InvalidRoyalty",
            Self::InvalidMaxPostLen => "InvalidMaxPostLen",
            Self::UriPrefixTooLong => "UriPrefixTooLong",
            Self::InvalidCollectionMetadata => "InvalidCollectionMetadata",
            Self::EmptyPost => "EmptyPost",
            Self::PostTooLong => "PostTooLong",
            Self::DisplayNameTooLong => "DisplayNameTooLong",
            Self::BioTooLong => "BioTooLong",
            Self::InvalidParent => "InvalidParent",
            Self::NoPendingAuthority => "NoPendingAuthority",
            Self::NothingToWithdraw => "NothingToWithdraw",
            Self::MathOverflow => "MathOverflow",
            Self::NoUriPrefix => "NoUriPrefix",
            Self::ReplyToReply => "ReplyToReply",
        }
    }

    pub fn message(self) -> &'static str {
        match self {
            Self::Unauthorized => "Signer is not allowed to perform this action",
            Self::InvalidRoyalty => "Royalty basis points are out of range",
            Self::InvalidMaxPostLen => "Max post length is out of range",
            Self::UriPrefixTooLong => "URI prefix is too long",
            Self::InvalidCollectionMetadata => "Collection name or URI is too long",
            Self::EmptyPost => "Post text is empty",
            Self::PostTooLong => "Post text is too long",
            Self::DisplayNameTooLong => "Display name is too long",
            Self::BioTooLong => "Bio is too long",
            Self::InvalidParent => "Parent is not a post in this collection",
            Self::NoPendingAuthority => "Signer is not the pending authority",
            Self::NothingToWithdraw => "Nothing to withdraw",
            Self::MathOverflow => "Arithmetic overflow",
            Self::NoUriPrefix => "Post images are off: the URI prefix is empty",
            Self::ReplyToReply => "Parent is a reply: replies cannot have replies",
        }
    }

    /// Returns the log line of the error in the Anchor format.
    /// Anchor clients read the name of the error from this line.
    pub fn log_line(self) -> Vec<u8> {
        let mut line = Vec::with_capacity(160);
        line.extend_from_slice(b"AnchorError occurred. Error Code: ");
        line.extend_from_slice(self.name().as_bytes());
        line.extend_from_slice(b". Error Number: ");
        push_u64(&mut line, self as u32 as u64);
        line.extend_from_slice(b". Error Message: ");
        line.extend_from_slice(self.message().as_bytes());
        line.push(b'.');
        line
    }
}

impl From<ForeverinkError> for ProgramError {
    #[cold]
    fn from(error: ForeverinkError) -> Self {
        log(&error.log_line());
        ProgramError::Custom(error as u32)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn anchor_log_format() {
        assert_eq!(
            ForeverinkError::PostTooLong.log_line(),
            b"AnchorError occurred. Error Code: PostTooLong. Error Number: 6006. \
              Error Message: Post text is too long."
                .to_vec()
        );
        assert_eq!(ForeverinkError::MathOverflow as u32, 6012);
        assert_eq!(ForeverinkError::ReplyToReply as u32, 6014);
    }
}
