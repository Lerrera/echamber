// Draws the image of a post: the text in black on white, in Archivo, with the name below.
// A reply also shows the text of its parent post. The layout is in layout.ts.
// The drawing is deterministic. The same texts, renderer version, and font give the same PNG,
// byte for byte, on every device. Thus, anyone can draw the image again from the on-chain texts
// and compare it with the image on Arweave.
//
// The PNG is grayscale and compressed with fflate, a deflate written in JavaScript. Thus, the
// bytes do not depend on the browser, and most images stay below the free upload size of Turbo.
//
// To change the look, change RENDERER_VERSION. Old posts keep their images.
// The font comes from scripts/build-image-font.py. A new font is also a new version.
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { zlibSync } from "fflate";
import wasmUrl from "@resvg/resvg-wasm/index_bg.wasm?url";
import fontUrl from "./archivo-image.ttf?url";
import { FONT_FAMILY, postImageSvg } from "./layout";

/**
 * The version of the look. Version 2 adds the parent text above the text of a reply.
 * A post without a parent looks the same as in version 1, byte for byte.
 */
export const RENDERER_VERSION = "foreverink-image@2";

let ready: Promise<Uint8Array> | null = null;

/** Loads the renderer (about 2.5 MB) and the font one time. */
function loadRenderer(): Promise<Uint8Array> {
  ready ??= (async () => {
    const [, font] = await Promise.all([
      initWasm(fetch(wasmUrl)),
      fetch(fontUrl).then(async (response) => new Uint8Array(await response.arrayBuffer())),
    ]);
    return font;
  })().catch((error: unknown) => {
    ready = null;
    throw error;
  });
  return ready;
}

/** Draws the PNG of a post. Give `parent`, the text of the parent post, for a reply. */
export async function renderPostImage(
  text: string,
  parent: string | null = null,
): Promise<Uint8Array> {
  const font = await loadRenderer();
  const resvg = new Resvg(postImageSvg(text, parent), {
    font: { fontBuffers: [font], defaultFontFamily: FONT_FAMILY, sansSerifFamily: FONT_FAMILY },
    fitTo: { mode: "original" },
  });
  try {
    const image = resvg.render();
    const png = encodeGrayPng(image.pixels, image.width, image.height);
    image.free();
    return png;
  } finally {
    resvg.free();
  }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

/**
 * Encodes opaque RGBA pixels as an 8-bit grayscale PNG. Each row uses the "Up" filter,
 * which compresses text on a plain background well.
 */
function encodeGrayPng(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const raw = new Uint8Array((width + 1) * height);
  let previous = new Uint8Array(width);
  for (let y = 0; y < height; y++) {
    const row = new Uint8Array(width);
    const start = y * (width + 1);
    raw[start] = 2; // filter type "Up"
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      row[x] = Math.round((rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) / 1000);
      raw[start + 1 + x] = (row[x] - previous[x]) & 0xff;
    }
    previous = row;
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 0, 0, 0, 0], 8); // 8 bits, grayscale, deflate, adaptive filters, no interlace
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", zlibSync(raw, { level: 9 })),
    pngChunk("IEND", new Uint8Array(0)),
  ];
  const png = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    png.set(part, offset);
    offset += part.length;
  }
  return png;
}
