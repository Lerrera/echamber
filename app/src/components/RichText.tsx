// Shows the text of a post. Web links become clickable. All other text stays plain text.
// Post text comes from the chain, so treat it as untrusted: only http and https links are links.
import type { ReactNode } from "react";

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"'`]+/gi;
/** Punctuation at the end of a link is usually part of the sentence. */
const TRAILING_PUNCTUATION = /[.,;:!?)\]}'"]+$/;
const MAX_LINK_LABEL = 48;

function linkLabel(url: URL): string {
  const label = `${url.host}${url.pathname === "/" ? "" : url.pathname}${url.search}${url.hash}`;
  return label.length > MAX_LINK_LABEL ? `${label.slice(0, MAX_LINK_LABEL - 1)}…` : label;
}

export function RichText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const raw = match[0].replace(TRAILING_PUNCTUATION, "");
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      continue;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    const start = match.index;
    if (start > last) parts.push(text.slice(last, start));
    parts.push(
      <a
        key={start}
        className="text-link"
        href={url.href}
        target="_blank"
        rel="noopener noreferrer nofollow ugc"
        title={url.href}
      >
        {linkLabel(url)}
      </a>,
    );
    last = start + raw.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}
