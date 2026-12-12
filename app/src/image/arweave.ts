// Uploads small files to Arweave through ArDrive Turbo. Turbo stores files under about 100 KiB
// at no cost. The upload is an ANS-104 data item: the file, its tags, and an ed25519 signature.
// A new key for each session signs the data items. The key holds no funds, so the wallet
// of the user does not sign anything here. The id of a data item is its Arweave id.
// Format: https://gh.ali360.cloudns.ch/ArweaveTeam/arweave-standards/blob/master/ans/ANS-104.md

export const TURBO_UPLOAD_URL = "https://upload.ardrive.io/v1/tx/solana";

/** Signature type 2: ed25519, a 64-byte signature and a 32-byte public key. */
const SIGNATURE_TYPE = 2;

export type Tag = { name: string; value: string };

const utf8 = new TextEncoder();

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function sha(algorithm: "SHA-256" | "SHA-384", data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest(algorithm, data as BufferSource));
}

/** The Arweave "deep hash": SHA-384 over a tree of byte arrays. */
async function deepHash(chunk: Uint8Array | Uint8Array[]): Promise<Uint8Array> {
  if (Array.isArray(chunk)) {
    let acc = await sha("SHA-384", utf8.encode(`list${chunk.length}`));
    for (const item of chunk) acc = await sha("SHA-384", concat([acc, await deepHash(item)]));
    return acc;
  }
  const tag = await sha("SHA-384", utf8.encode(`blob${chunk.length}`));
  return sha("SHA-384", concat([tag, await sha("SHA-384", chunk)]));
}

/** Avro "long": a zigzag varint. */
function avroLong(value: number): number[] {
  let n = value >= 0 ? value * 2 : -value * 2 - 1;
  const bytes: number[] = [];
  do {
    let byte = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) byte |= 0x80;
    bytes.push(byte);
  } while (n > 0);
  return bytes;
}

/** Avro encoding of the tags: one block of name and value strings, then a zero. */
function encodeTags(tags: Tag[]): Uint8Array {
  if (tags.length === 0) return new Uint8Array(0);
  const parts: Uint8Array[] = [new Uint8Array(avroLong(tags.length))];
  for (const { name, value } of tags) {
    for (const text of [name, value]) {
      const bytes = utf8.encode(text);
      parts.push(new Uint8Array(avroLong(bytes.length)), bytes);
    }
  }
  parts.push(new Uint8Array(avroLong(0)));
  return concat(parts);
}

function u64le(value: number): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, BigInt(value), true);
  return out;
}

export function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export type Uploader = { publicKey: Uint8Array; privateKey: CryptoKey };

/** Makes a new ed25519 key for the data items. It is not a wallet and it holds no funds. */
export async function newUploader(): Promise<Uploader> {
  const pair = (await crypto.subtle.generateKey("Ed25519", false, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return { publicKey, privateKey: pair.privateKey };
}

export type DataItem = {
  /** The Arweave id: SHA-256 of the signature. */
  id: Uint8Array;
  bytes: Uint8Array;
};

/** Builds and signs a data item with no target and no anchor. */
export async function createDataItem(
  data: Uint8Array,
  tags: Tag[],
  uploader: Uploader,
): Promise<DataItem> {
  const tagBytes = encodeTags(tags);
  const message = await deepHash([
    utf8.encode("dataitem"),
    utf8.encode("1"),
    utf8.encode(String(SIGNATURE_TYPE)),
    uploader.publicKey,
    new Uint8Array(0), // target
    new Uint8Array(0), // anchor
    tagBytes,
    data,
  ]);
  const signature = new Uint8Array(
    await crypto.subtle.sign("Ed25519", uploader.privateKey, message as BufferSource),
  );
  const bytes = concat([
    new Uint8Array([SIGNATURE_TYPE, 0]),
    signature,
    uploader.publicKey,
    new Uint8Array([0]), // no target
    new Uint8Array([0]), // no anchor
    u64le(tags.length),
    u64le(tagBytes.length),
    tagBytes,
    data,
  ]);
  return { id: await sha("SHA-256", signature), bytes };
}

/** Sends a signed data item to Turbo. */
export async function uploadDataItem(item: DataItem, signal?: AbortSignal): Promise<void> {
  const response = await fetch(TURBO_UPLOAD_URL, {
    method: "POST",
    headers: { "content-type": "application/octet-stream" },
    body: item.bytes as BodyInit,
    signal,
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 200);
    throw new Error(`The image upload failed (${response.status}). ${detail}`.trim());
  }
}

/** Waits until the gateway serves the URL. Wallets read the metadata soon after the mint. */
export async function waitForGateway(url: string, signal?: AbortSignal, timeoutMs = 60_000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const response = await fetch(url, { method: "HEAD", cache: "no-store", signal }).catch(
      () => null,
    );
    if (response?.ok) return;
    if (Date.now() > end)
      throw new Error("The Arweave gateway does not show the image yet. Try again.");
    await new Promise((done) => setTimeout(done, 1500));
  }
}
