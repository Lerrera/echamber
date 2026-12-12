// The check of a verified build: the hash of the program on-chain, and the result of OtterSec.
// The hash uses the same method as `solana-verify get-program-hash`. Thus, the two values agree.
import { address, getAddressDecoder, getBase64Encoder, type Address } from "@solana/kit";
import type { ForeverinkRpc } from "./feed";

const UPGRADEABLE_LOADER = address("BPFLoaderUpgradeab1e11111111111111111111111");
/** The tag of `UpgradeableLoaderState::Program`. Its data is the address of the program data. */
const PROGRAM_TAG = 2;
/** The program data account starts with 45 bytes: a tag, a slot, and an optional authority. */
const PROGRAM_DATA_HEADER = 45;

/** The OtterSec verification servers. Other networks have no server. */
const OTTER_SERVERS: Partial<Record<string, string>> = {
  mainnet: "https://verify.osec.io",
  devnet: "https://verify-devnet.osec.io",
};

export type OtterStatus = {
  isVerified: boolean;
  /** The hash of the program that OtterSec built from the repository. Empty if there is none. */
  executableHash: string;
  /** A link to the repository at the commit. Null if the value is not an https link. */
  repoUrl: string | null;
  commit: string;
  /** Unix seconds. Null if OtterSec did not verify the program. */
  verifiedAt: number | null;
};

/**
 * Reads the program from the RPC and returns the SHA-256 hash of its code, in hex.
 * Like `solana-verify`, it removes the header and the zero bytes at the end before the hash.
 */
export async function programHash(rpc: ForeverinkRpc, program: Address): Promise<string> {
  const base64 = getBase64Encoder();
  const { value: programAccount } = await rpc
    .getAccountInfo(program, { encoding: "base64" })
    .send();
  if (!programAccount || programAccount.owner !== UPGRADEABLE_LOADER) {
    throw new Error("The program is not an upgradeable program.");
  }
  const programData = base64.encode(programAccount.data[0]);
  const tag = new DataView(programData.buffer, programData.byteOffset).getUint32(0, true);
  if (programData.length < 36 || tag !== PROGRAM_TAG) {
    throw new Error("The program account has an unknown layout.");
  }
  const dataAddress = getAddressDecoder().decode(programData.subarray(4, 36));

  const { value: dataAccount } = await rpc
    .getAccountInfo(dataAddress, { encoding: "base64" })
    .send();
  if (!dataAccount) throw new Error("The program data account does not exist.");
  const code = base64.encode(dataAccount.data[0]).subarray(PROGRAM_DATA_HEADER);
  let end = code.length;
  while (end > 0 && code[end - 1] === 0) end--;
  const digest = await crypto.subtle.digest("SHA-256", code.subarray(0, end) as BufferSource);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Returns the link to the OtterSec status of a program, or null if the network has no server. */
export function otterStatusUrl(network: string, program: Address): string | null {
  const server = OTTER_SERVERS[network];
  return server ? `${server}/status/${program}` : null;
}

/**
 * Asks OtterSec for the verification status of a program.
 * Returns null if the network has no OtterSec server. The answer is outside data, so check each field.
 */
export async function fetchOtterStatus(
  network: string,
  program: Address,
): Promise<OtterStatus | null> {
  const url = otterStatusUrl(network, program);
  if (!url) return null;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`OtterSec answered ${response.status}.`);
  const body: unknown = await response.json();
  if (typeof body !== "object" || body === null) throw new Error("OtterSec sent no status.");
  const field = (name: string) => (body as Record<string, unknown>)[name];
  const text = (name: string) => {
    const value = field(name);
    return typeof value === "string" ? value : "";
  };
  const repoUrl = text("repo_url");
  // The time has no zone. OtterSec uses UTC.
  const time = text("last_verified_at");
  const verifiedAt = time ? Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(time) ? time : `${time}Z`) : NaN;
  return {
    isVerified: field("is_verified") === true,
    executableHash: /^[0-9a-f]{64}$/.test(text("executable_hash")) ? text("executable_hash") : "",
    repoUrl: repoUrl.startsWith("https://") ? repoUrl : null,
    commit: /^[0-9a-f]{7,40}$/.test(text("commit")) ? text("commit") : "",
    verifiedAt: Number.isNaN(verifiedAt) ? null : Math.floor(verifiedAt / 1000),
  };
}
