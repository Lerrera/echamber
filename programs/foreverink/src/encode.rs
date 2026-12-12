//! Text encoders for the Core attributes. They do not use `core::fmt`, which makes the program larger.

use alloc::vec::Vec;

const BASE58_ALPHABET: &[u8; 58] = b"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
/// A 32-byte value has at most 44 base58 digits.
const MAX_BASE58_DIGITS: usize = 44;

/// Appends the base58 text of a 32-byte address.
pub fn push_base58(out: &mut Vec<u8>, input: &[u8; 32]) {
    // Little-endian base-58 digits of the input number.
    let mut digits = [0u8; MAX_BASE58_DIGITS];
    let mut len = 0;
    for &byte in input {
        let mut carry = byte as u32;
        for digit in digits[..len].iter_mut() {
            carry += (*digit as u32) << 8;
            *digit = (carry % 58) as u8;
            carry /= 58;
        }
        while carry > 0 {
            digits[len] = (carry % 58) as u8;
            len += 1;
            carry /= 58;
        }
    }
    // Each leading zero byte becomes the digit "1".
    for _ in input.iter().take_while(|&&byte| byte == 0) {
        out.push(BASE58_ALPHABET[0]);
    }
    for &digit in digits[..len].iter().rev() {
        out.push(BASE58_ALPHABET[digit as usize]);
    }
}

const BASE64URL_ALPHABET: &[u8; 64] =
    b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/// Appends the base64url text of 32 bytes, without padding (43 characters).
/// Arweave writes transaction ids in this form.
pub fn push_base64url(out: &mut Vec<u8>, input: &[u8; 32]) {
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = chunk.get(1).copied().unwrap_or(0) as u32;
        let b2 = chunk.get(2).copied().unwrap_or(0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        // A full chunk gives 4 characters. The last chunk of 2 bytes gives 3 characters.
        for i in 0..chunk.len() + 1 {
            out.push(BASE64URL_ALPHABET[((n >> (18 - 6 * i)) & 63) as usize]);
        }
    }
}

/// Appends the decimal text of a number.
pub fn push_u64(out: &mut Vec<u8>, mut value: u64) {
    let mut buffer = [0u8; 20];
    let mut start = buffer.len();
    loop {
        start -= 1;
        buffer[start] = b'0' + (value % 10) as u8;
        value /= 10;
        if value == 0 {
            break;
        }
    }
    out.extend_from_slice(&buffer[start..]);
}

/// Appends the decimal text of a signed number.
pub fn push_i64(out: &mut Vec<u8>, value: i64) {
    if value < 0 {
        out.push(b'-');
    }
    push_u64(out, value.unsigned_abs());
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::constants::MPL_CORE_ID;

    fn base58(input: &[u8; 32]) -> String {
        let mut out = Vec::new();
        push_base58(&mut out, input);
        String::from_utf8(out).unwrap()
    }

    #[test]
    fn base58_addresses() {
        assert_eq!(
            base58(crate::ID.as_array()),
            "A6oghkdCr626usr2VaC3qfeGkRemefNURZDogr3F39JU"
        );
        assert_eq!(
            base58(MPL_CORE_ID.as_array()),
            "CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d"
        );
        assert_eq!(base58(&[0; 32]), "11111111111111111111111111111111");
        let mut one = [0u8; 32];
        one[31] = 1;
        assert_eq!(base58(&one), "11111111111111111111111111111112");
    }

    #[test]
    fn base58_matches_reference() {
        // Compare with the encoder of solana-address for many values.
        let mut value = [0u8; 32];
        for round in 0..200u32 {
            for (i, byte) in value.iter_mut().enumerate() {
                *byte = (round.wrapping_mul(31).wrapping_add(i as u32 * 17) % 256) as u8;
            }
            value[0] = (round % 3) as u8; // Include leading zeros.
            let expected = solana_address::Address::new_from_array(value).to_string();
            assert_eq!(base58(&value), expected);
        }
    }

    #[test]
    fn base64url_arweave_id() {
        let id: [u8; 32] = [
            85, 76, 226, 32, 170, 91, 87, 127, 245, 216, 217, 100, 22, 132, 70, 244, 230, 209, 35,
            210, 91, 131, 152, 17, 242, 22, 83, 9, 176, 21, 141, 89,
        ];
        let mut out = Vec::new();
        push_base64url(&mut out, &id);
        assert_eq!(out, b"VUziIKpbV3_12NlkFoRG9ObRI9Jbg5gR8hZTCbAVjVk");
        let mut zeros = Vec::new();
        push_base64url(&mut zeros, &[0; 32]);
        assert_eq!(zeros.len(), 43);
    }

    #[test]
    fn decimal_numbers() {
        let text = |f: &dyn Fn(&mut Vec<u8>)| {
            let mut out = Vec::new();
            f(&mut out);
            String::from_utf8(out).unwrap()
        };
        assert_eq!(text(&|o| push_u64(o, 0)), "0");
        assert_eq!(text(&|o| push_u64(o, 42)), "42");
        assert_eq!(text(&|o| push_u64(o, u64::MAX)), "18446744073709551615");
        assert_eq!(text(&|o| push_i64(o, -7)), "-7");
        assert_eq!(text(&|o| push_i64(o, i64::MIN)), "-9223372036854775808");
        assert_eq!(text(&|o| push_i64(o, 1_765_000_000)), "1765000000");
    }
}
