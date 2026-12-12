// The layout of the post image, as SVG. The output depends only on the texts. The module uses no
// browser API, so Node can run it too, for example to check an image on Arweave.
//
// A post shows its text. A reply also shows the text of its parent post above its own text:
// smaller, grey, with a bar on the left. Replies cannot have replies, so a reply has no
// grandparent to show. Both texts are on-chain, so anyone can draw the image again.
import widthTable from "./widths.json";

export const SIZE = 1000;
export const FONT_FAMILY = "Archivo Image";

const PADDING = 80;
const FOOTER = 56;
const LINE_HEIGHT = 1.12;
const TEXT_WIDTH = SIZE - 2 * PADDING;
/** The height for the texts: the image without the padding and the footer. */
const TEXT_AREA = SIZE - 2 * PADDING - FOOTER;
const MUTED = "#696c73";
/** The width of a character that is not in the width table, in thousandths of the font size. */
const UNKNOWN_WIDTH = 700;
/** The text sizes, from loud to quiet. A long text takes the first size where all lines fit. */
const FONT_SIZES = [120, 96, 76, 60, 48, 40, 34, 29, 25, 22];

/** The sizes of the parent text in a reply. The parent is always smaller than the reply. */
const QUOTE_SIZES = [40, 34, 29, 25, 22];
/** The parent text uses at most this part of the text area. A longer parent ends with "…". */
const QUOTE_MAX_SHARE = 0.4;
const QUOTE_BAR_WIDTH = 6;
const QUOTE_BAR_COLOR = "#c4c6cc";
/** From the left edge of the bar to the parent text. */
const QUOTE_INDENT = 32;
/** From the bottom of the parent text to the top of the reply text. */
const QUOTE_GAP = 48;
const ELLIPSIS = "…";

const widths = widthTable as Record<string, number>;
const textWidth = (text: string, size: number) =>
  ([...text].reduce((sum, char) => sum + (widths[char.codePointAt(0)!] ?? UNKNOWN_WIDTH), 0) *
    size) /
  1000;

/** Breaks text into lines that fit `maxWidth`. A word that is too long breaks between characters. */
function wrap(text: string, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/[ \t]+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (textWidth(candidate, size) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const char of word) {
        if (line && textWidth(line + char, size) > maxWidth) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Wraps the text into at most `maxLines` lines. If the text is longer, the last line ends with "…". */
function wrapClipped(text: string, size: number, maxWidth: number, maxLines: number): string[] {
  const lines = wrap(text, size, maxWidth);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = [...kept[maxLines - 1]];
  while (last.length > 0 && textWidth(last.join("") + ELLIPSIS, size) > maxWidth) last.pop();
  kept[maxLines - 1] = last.join("").trimEnd() + ELLIPSIS;
  return kept;
}

const normalize = (text: string) => text.trim().replace(/\r\n?/g, "\n");

const escapeXml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** One <text> element. The first baseline is at `top + size`. */
function textElement(lines: string[], x: number, top: number, size: number, fill: string): string {
  const lineHeight = Math.round(size * LINE_HEIGHT);
  const tspans = lines
    .map(
      (line, i) => `<tspan x="${x}" y="${top + size + i * lineHeight}">${escapeXml(line)}</tspan>`,
    )
    .join("");
  return `<text font-family="${FONT_FAMILY}" font-size="${size}" fill="${fill}" xml:space="preserve">${tspans}</text>`;
}

/** The text block of a post without a parent. Version 1 of the renderer drew the same block. */
function postBody(content: string): string {
  let size = FONT_SIZES[FONT_SIZES.length - 1];
  let lines: string[] = [];
  for (const candidate of FONT_SIZES) {
    lines = wrap(content, candidate, TEXT_WIDTH);
    size = candidate;
    if (lines.length * candidate * LINE_HEIGHT <= TEXT_AREA) break;
  }
  return textElement(lines, PADDING, PADDING, size, "#000");
}

/**
 * The text blocks of a reply: the parent text at the top, then the reply text.
 * The reply takes the largest size where both blocks fit. The parent takes the next smaller size,
 * and it uses at most `QUOTE_MAX_SHARE` of the height.
 */
function replyBody(content: string, parent: string): string {
  const quoteWidth = TEXT_WIDTH - QUOTE_INDENT;
  const quoteMaxHeight = TEXT_AREA * QUOTE_MAX_SHARE;
  let size = 0;
  let lines: string[] = [];
  let quoteSize = 0;
  let quote: string[] = [];
  let quoteHeight = 0;
  for (const candidate of FONT_SIZES) {
    size = candidate;
    quoteSize = QUOTE_SIZES.find((q) => q < candidate) ?? QUOTE_SIZES[QUOTE_SIZES.length - 1];
    const quoteLineHeight = Math.round(quoteSize * LINE_HEIGHT);
    const maxLines = Math.max(1, Math.floor(quoteMaxHeight / quoteLineHeight));
    quote = wrapClipped(parent, quoteSize, quoteWidth, maxLines);
    quoteHeight = quote.length * quoteLineHeight;
    lines = wrap(content, candidate, TEXT_WIDTH);
    if (quoteHeight + QUOTE_GAP + lines.length * candidate * LINE_HEIGHT <= TEXT_AREA) break;
  }
  // The bar runs from the top of the capitals in the first line to the bottom of the last line.
  const barTop = PADDING + Math.round(quoteSize * 0.28);
  const barBottom = PADDING + quoteHeight;
  return (
    `<rect x="${PADDING}" y="${barTop}" width="${QUOTE_BAR_WIDTH}" height="${barBottom - barTop}" fill="${QUOTE_BAR_COLOR}"/>` +
    textElement(quote, PADDING + QUOTE_INDENT, PADDING, quoteSize, MUTED) +
    textElement(lines, PADDING, PADDING + quoteHeight + QUOTE_GAP, size, "#000")
  );
}

/**
 * Returns the SVG of the post image. Give `parent`, the text of the parent post, for a reply.
 * The output depends only on the two texts.
 */
export function postImageSvg(text: string, parent: string | null = null): string {
  const content = normalize(text);
  const quoted = parent === null ? "" : normalize(parent);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">` +
    `<rect width="${SIZE}" height="${SIZE}" fill="#fff"/>` +
    (quoted ? replyBody(content, quoted) : postBody(content)) +
    `<text x="${PADDING}" y="${SIZE - PADDING}" font-family="${FONT_FAMILY}" font-size="30" fill="${MUTED}">foreverink</text>` +
    `</svg>`
  );
}
