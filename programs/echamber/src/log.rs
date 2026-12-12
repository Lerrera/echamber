//! Program logs. Off-chain builds (unit tests) do not log.

/// Writes one "Program log:" line.
#[inline]
pub fn log(message: &[u8]) {
    #[cfg(target_os = "solana")]
    // SAFETY: The syscall reads `len` bytes from a valid slice.
    unsafe {
        pinocchio::syscalls::sol_log_(message.as_ptr(), message.len() as u64);
    }
    #[cfg(not(target_os = "solana"))]
    let _ = message;
}

/// Writes one "Program data:" line with the base64 encoding of `data`.
#[inline]
pub fn log_data(data: &[u8]) {
    let slices: [&[u8]; 1] = [data];
    #[cfg(target_os = "solana")]
    // SAFETY: The syscall reads one slice descriptor from a valid array.
    unsafe {
        pinocchio::syscalls::sol_log_data(slices.as_ptr() as *const u8, slices.len() as u64);
    }
    #[cfg(not(target_os = "solana"))]
    let _ = slices;
}
