//! A minimal Borsh reader and writer for the types that the program uses.

use alloc::vec::Vec;
use pinocchio::{error::ProgramError, Address};

/// Reads Borsh values from instruction data or account data.
pub struct Reader<'a> {
    data: &'a [u8],
    /// The error for bad data: `InvalidInstructionData` or `InvalidAccountData`.
    error: fn() -> ProgramError,
}

fn instruction_error() -> ProgramError {
    ProgramError::InvalidInstructionData
}

fn account_error() -> ProgramError {
    ProgramError::InvalidAccountData
}

impl<'a> Reader<'a> {
    pub fn instruction(data: &'a [u8]) -> Self {
        Self {
            data,
            error: instruction_error,
        }
    }

    pub fn account(data: &'a [u8]) -> Self {
        Self {
            data,
            error: account_error,
        }
    }

    fn take(&mut self, len: usize) -> Result<&'a [u8], ProgramError> {
        if self.data.len() < len {
            return Err((self.error)());
        }
        let (head, tail) = self.data.split_at(len);
        self.data = tail;
        Ok(head)
    }

    fn take_array<const N: usize>(&mut self) -> Result<[u8; N], ProgramError> {
        let bytes = self.take(N)?;
        let mut array = [0u8; N];
        array.copy_from_slice(bytes);
        Ok(array)
    }

    /// Returns true if all data is read. Optional arguments at the end can be missing.
    pub fn is_empty(&self) -> bool {
        self.data.is_empty()
    }

    pub fn u8(&mut self) -> Result<u8, ProgramError> {
        Ok(self.take(1)?[0])
    }

    pub fn u16(&mut self) -> Result<u16, ProgramError> {
        Ok(u16::from_le_bytes(self.take_array()?))
    }

    pub fn u32(&mut self) -> Result<u32, ProgramError> {
        Ok(u32::from_le_bytes(self.take_array()?))
    }

    pub fn u64(&mut self) -> Result<u64, ProgramError> {
        Ok(u64::from_le_bytes(self.take_array()?))
    }

    pub fn i64(&mut self) -> Result<i64, ProgramError> {
        Ok(i64::from_le_bytes(self.take_array()?))
    }

    pub fn bytes<const N: usize>(&mut self) -> Result<[u8; N], ProgramError> {
        self.take_array()
    }

    pub fn address(&mut self) -> Result<Address, ProgramError> {
        Ok(Address::new_from_array(self.take_array()?))
    }

    /// Reads a string: a u32 length, then UTF-8 bytes.
    pub fn string(&mut self) -> Result<&'a str, ProgramError> {
        let len = self.u32()? as usize;
        let bytes = self.take(len)?;
        core::str::from_utf8(bytes).map_err(|_| (self.error)())
    }

    /// Reads the tag of an `Option`. Returns true for `Some`.
    pub fn option_tag(&mut self) -> Result<bool, ProgramError> {
        match self.u8()? {
            0 => Ok(false),
            1 => Ok(true),
            _ => Err((self.error)()),
        }
    }

    pub fn option_u16(&mut self) -> Result<Option<u16>, ProgramError> {
        Ok(if self.option_tag()? {
            Some(self.u16()?)
        } else {
            None
        })
    }

    pub fn option_u64(&mut self) -> Result<Option<u64>, ProgramError> {
        Ok(if self.option_tag()? {
            Some(self.u64()?)
        } else {
            None
        })
    }

    pub fn option_address(&mut self) -> Result<Option<Address>, ProgramError> {
        Ok(if self.option_tag()? {
            Some(self.address()?)
        } else {
            None
        })
    }

    pub fn option_bytes<const N: usize>(&mut self) -> Result<Option<[u8; N]>, ProgramError> {
        Ok(if self.option_tag()? {
            Some(self.bytes()?)
        } else {
            None
        })
    }

    pub fn option_string(&mut self) -> Result<Option<&'a str>, ProgramError> {
        Ok(if self.option_tag()? {
            Some(self.string()?)
        } else {
            None
        })
    }
}

/// Appends Borsh values to a buffer.
pub trait Writer {
    fn put_u16(&mut self, value: u16);
    fn put_u32(&mut self, value: u32);
    fn put_u64(&mut self, value: u64);
    fn put_i64(&mut self, value: i64);
    fn put_address(&mut self, value: &Address);
    fn put_str(&mut self, value: &[u8]);
    fn put_option_address(&mut self, value: Option<&Address>);
    /// Starts a string of unknown length. Give the result to `end_str`.
    fn begin_str(&mut self) -> usize;
    /// Writes the length of the string that `begin_str` started.
    fn end_str(&mut self, start: usize);
}

impl Writer for Vec<u8> {
    fn put_u16(&mut self, value: u16) {
        self.extend_from_slice(&value.to_le_bytes());
    }

    fn put_u32(&mut self, value: u32) {
        self.extend_from_slice(&value.to_le_bytes());
    }

    fn put_u64(&mut self, value: u64) {
        self.extend_from_slice(&value.to_le_bytes());
    }

    fn put_i64(&mut self, value: i64) {
        self.extend_from_slice(&value.to_le_bytes());
    }

    fn put_address(&mut self, value: &Address) {
        self.extend_from_slice(value.as_ref());
    }

    fn put_str(&mut self, value: &[u8]) {
        self.put_u32(value.len() as u32);
        self.extend_from_slice(value);
    }

    fn put_option_address(&mut self, value: Option<&Address>) {
        match value {
            Some(address) => {
                self.push(1);
                self.put_address(address);
            }
            None => self.push(0),
        }
    }

    fn begin_str(&mut self) -> usize {
        let start = self.len();
        self.put_u32(0);
        start
    }

    fn end_str(&mut self, start: usize) {
        let len = (self.len() - start - 4) as u32;
        self[start..start + 4].copy_from_slice(&len.to_le_bytes());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_values_in_order() {
        let mut data = Vec::new();
        data.put_u16(500);
        data.put_str(b"hi");
        data.push(1);
        data.put_u64(7);
        data.push(0);
        let mut reader = Reader::instruction(&data);
        assert_eq!(reader.u16().unwrap(), 500);
        assert_eq!(reader.string().unwrap(), "hi");
        assert_eq!(reader.option_u64().unwrap(), Some(7));
        assert_eq!(reader.option_string().unwrap(), None);
    }

    #[test]
    fn rejects_bad_data() {
        assert_eq!(
            Reader::instruction(&[1]).u16(),
            Err(ProgramError::InvalidInstructionData)
        );
        assert_eq!(
            Reader::account(&[1]).u16(),
            Err(ProgramError::InvalidAccountData)
        );
        // The length says 5 bytes, but only 2 follow.
        assert!(Reader::instruction(&[5, 0, 0, 0, b'a', b'b'])
            .string()
            .is_err());
        // Invalid UTF-8.
        assert!(Reader::instruction(&[1, 0, 0, 0, 0xff]).string().is_err());
        // An Option tag must be 0 or 1.
        assert!(Reader::instruction(&[2]).option_u16().is_err());
    }

    #[test]
    fn string_of_unknown_length() {
        let mut data = Vec::new();
        let start = data.begin_str();
        data.extend_from_slice(b"abc");
        data.end_str(start);
        assert_eq!(data, [3, 0, 0, 0, b'a', b'b', b'c']);
    }
}
