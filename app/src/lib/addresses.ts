import {
  address,
  getAddressEncoder,
  getProgramDerivedAddress,
  getU64Encoder,
  type Address,
} from "@solana/kit";
import {
  FOREVERINK_PROGRAM_ADDRESS,
  findCollectionPda,
  findConfigPda,
  findCoreAuthorityPda,
} from "../generated";

export const MPL_CORE_PROGRAM_ADDRESS = address("CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d");
export const SYSTEM_PROGRAM_ADDRESS = address("11111111111111111111111111111111");
export const BPF_UPGRADEABLE_LOADER_ADDRESS = address(
  "BPFLoaderUpgradeab1e11111111111111111111111",
);

const POST_SEED = new TextEncoder().encode("post");

/** Returns the address of a post: PDA(["post", profile, index as u64 LE]). */
export async function postAddress(profile: Address, index: bigint | number): Promise<Address> {
  const [post] = await getProgramDerivedAddress({
    programAddress: FOREVERINK_PROGRAM_ADDRESS,
    seeds: [POST_SEED, getAddressEncoder().encode(profile), getU64Encoder().encode(index)],
  });
  return post;
}

export async function configAddress(): Promise<Address> {
  const [config] = await findConfigPda();
  return config;
}

let collection: Promise<Address> | undefined;

/**
 * The Core collection of all posts: PDA(["collection"]). `initialize` writes this address into
 * the config, and no instruction changes it. Thus, the app does not read the config for it.
 */
export function collectionAddress(): Promise<Address> {
  collection ??= findCollectionPda().then(([address]) => address);
  return collection;
}

export async function coreAuthorityAddress(): Promise<Address> {
  const [coreAuthority] = await findCoreAuthorityPda();
  return coreAuthority;
}

/** Returns the ProgramData account of the upgradeable foreverink program. */
export async function programDataAddress(): Promise<Address> {
  const [programData] = await getProgramDerivedAddress({
    programAddress: BPF_UPGRADEABLE_LOADER_ADDRESS,
    seeds: [getAddressEncoder().encode(FOREVERINK_PROGRAM_ADDRESS)],
  });
  return programData;
}
