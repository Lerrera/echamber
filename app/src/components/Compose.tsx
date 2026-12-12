import { useLayoutEffect, useRef, useState } from "react";
import type { Address } from "@solana/kit";
import type { TransactionRunner } from "../hooks";
import { createPost, utf8Length, type ProfileEntry } from "../lib";
import { estimatePostCost, formatCost, volumeOf } from "../ui";

type ComposeProps = {
  /** The profile of the author. Null shows the box, but the post button stays off. */
  profile: ProfileEntry | null;
  /** Tells the user why the post button is off. Shows only while `profile` is null. */
  blockedHint?: string;
  maxBytes: number;
  /** The parent post of a reply. */
  replyTo: Address | null;
  tx: TransactionRunner;
  /** Receives the address of the new post. */
  onPosted: (post: Address) => void;
  autoFocus?: boolean;
};

/**
 * The text box for a new post or a reply.
 * The text gets smaller while it gets longer, the same as in the feed.
 * Without a profile, the user can type, but cannot post. The text stays while the user connects.
 */
export function Compose({
  profile,
  blockedHint,
  maxBytes,
  replyTo,
  tx,
  onPosted,
  autoFocus,
}: ComposeProps) {
  const [text, setText] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const bytes = utf8Length(text);
  const over = bytes > maxBytes;
  const empty = text.trim().length === 0;
  const blocked = profile === null;
  const cost = estimatePostCost(text || " ", replyTo !== null);

  // Grow the box with the text.
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [text]);

  const submit = async () => {
    if (!profile || empty || over || tx.pending) return;
    const post = await tx.run(
      { pending: replyTo ? "Replying…" : "Posting…", done: replyTo ? "Reply posted." : "Posted." },
      (client) => createPost(client, { profile: profile.address, text, parent: replyTo }),
    );
    if (post) {
      setText("");
      onPosted(post);
    }
  };

  return (
    <form
      className="compose"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="compose-main">
        <textarea
          ref={area}
          // An empty box uses the "big" size, so that the placeholder fits on one line.
          className={`post-text vol-${text ? volumeOf(text) : "big"}`}
          value={text}
          rows={1}
          autoFocus={autoFocus}
          placeholder={replyTo ? "Reply on-chain" : "Say something permanent"}
          aria-label={replyTo ? "Reply" : "New post"}
          aria-invalid={over}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void submit();
          }}
        />
        <div className="compose-foot">
          <span className={over ? "count over" : "count"} aria-live="polite">
            {bytes}/{maxBytes} bytes
          </span>
          <span className="hint compose-hint">
            {blocked ? (blockedHint ?? "Connect a wallet to post.") : "No edits. Only burns."}
          </span>
          <button
            type="submit"
            className="button primary"
            disabled={blocked || empty || over || tx.pending}
          >
            {replyTo ? "Reply" : "Post"}
            {cost !== null && <span className="price">{formatCost(cost)}</span>}
          </button>
        </div>
      </div>
    </form>
  );
}
