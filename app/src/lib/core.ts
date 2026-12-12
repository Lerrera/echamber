// Helpers for Metaplex Core accounts and instructions.
// The app reads posts with the mpl-core deserializer. It builds the two Core instructions
// that it needs (TransferV1 and BurnV1) from the layout in the mpl-core Rust client.
import { deserializeAssetV1 } from "@metaplex-foundation/mpl-core";
import type { PublicKey } from "@metaplex-foundation/umi";
import {
  AccountRole,
  type AccountMeta,
  type AccountSignerMeta,
  type Address,
  type Instruction,
  type TransactionSigner,
} from "@solana/kit";

type Meta = AccountMeta | AccountSignerMeta;
import { MPL_CORE_PROGRAM_ADDRESS, SYSTEM_PROGRAM_ADDRESS } from "./addresses";

const TRANSFER_V1_DISCRIMINATOR = 14;
const BURN_V1_DISCRIMINATOR = 12;
/** Borsh encoding of `compression_proof: None`. */
const NO_COMPRESSION_PROOF = 0;

/** The fields of a post that the app reads from a Core asset. */
export type PostAsset = {
  owner: Address;
  collection: Address | null;
  attributes: Record<string, string>;
};

/**
 * Decodes a Core asset. Returns null if the account is not a live asset,
 * for example after a burn.
 */
export function decodeCoreAsset(
  account: { address: Address; data: Uint8Array; owner: Address; lamports: bigint },
): PostAsset | null {
  if (account.owner !== MPL_CORE_PROGRAM_ADDRESS || account.data.length < 2) return null;
  try {
    const asset = deserializeAssetV1({
      publicKey: account.address as unknown as PublicKey,
      data: account.data,
      executable: false,
      owner: account.owner as unknown as PublicKey,
      lamports: { basisPoints: account.lamports, identifier: "SOL", decimals: 9 },
    });
    const attributes: Record<string, string> = {};
    for (const { key, value } of asset.attributes?.attributeList ?? []) attributes[key] = value;
    const updateAuthority = asset.updateAuthority;
    return {
      owner: String(asset.owner) as Address,
      collection:
        updateAuthority.type === "Collection" && updateAuthority.address
          ? (String(updateAuthority.address) as Address)
          : null,
      attributes,
    };
  } catch {
    return null;
  }
}

/** Builds a Core TransferV1 instruction. The owner signs, pays the fee, and acts as the authority. */
export function getCoreTransferInstruction(input: {
  asset: Address;
  collection: Address;
  owner: TransactionSigner;
  newOwner: Address;
}): Instruction {
  const accounts: Meta[] = [
    { address: input.asset, role: AccountRole.WRITABLE },
    { address: input.collection, role: AccountRole.READONLY },
    { address: input.owner.address, role: AccountRole.WRITABLE_SIGNER, signer: input.owner },
    // No separate authority. Core then uses the payer as the authority.
    { address: MPL_CORE_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    { address: input.newOwner, role: AccountRole.READONLY },
    { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    // No log wrapper.
    { address: MPL_CORE_PROGRAM_ADDRESS, role: AccountRole.READONLY },
  ];
  return {
    programAddress: MPL_CORE_PROGRAM_ADDRESS,
    accounts,
    data: new Uint8Array([TRANSFER_V1_DISCRIMINATOR, NO_COMPRESSION_PROOF]),
  };
}

/** Builds a Core BurnV1 instruction. The owner signs, pays the fee, and acts as the authority. */
export function getCoreBurnInstruction(input: {
  asset: Address;
  collection: Address;
  owner: TransactionSigner;
}): Instruction {
  const accounts: Meta[] = [
    { address: input.asset, role: AccountRole.WRITABLE },
    { address: input.collection, role: AccountRole.WRITABLE },
    { address: input.owner.address, role: AccountRole.WRITABLE_SIGNER, signer: input.owner },
    // No separate authority. Core then uses the payer as the authority.
    { address: MPL_CORE_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    // No log wrapper.
    { address: MPL_CORE_PROGRAM_ADDRESS, role: AccountRole.READONLY },
  ];
  return {
    programAddress: MPL_CORE_PROGRAM_ADDRESS,
    accounts,
    data: new Uint8Array([BURN_V1_DISCRIMINATOR, NO_COMPRESSION_PROOF]),
  };
}
