import { useEffect, useRef, useState } from "react";
import type { Address } from "@solana/kit";
import { createPost, utf8Length } from "../lib";
import type { TransactionRunner } from "../hooks";
import { profileHref } from "../route";
import { Avatar } from "./Avatar";

/** A ring that fills as the text gets longer. It shows the remaining bytes near the limit. */
function LengthRing({ used, max }: { used: number; max: number }) {
  const radius = 9;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.min(used / max, 1);
  const remaining = max - used;
  const state = remaining < 0 ? "over" : remaining <= 40 ? "near" : "ok";
  return (
    <span className={`length-ring ${state}`} title={`${used} of ${max} bytes`}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r={radius} className="track" />
        <circle
          cx="12"
          cy="12"
          r={radius}
          className="fill"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
        />
      </svg>
      {state !== "ok" && <span className="small">{remaining}</span>}
    </span>
  );
}

export function Compose(props: {
  profile: Address;
  name: string;
  maxBytes: number;
  /** The post to reply to. Null for a new post. */
  replyTo: Address | null;
  replyToName?: string | null;
  /** True puts the cursor in the text area. Then the box calls `onFocused`. */
  autoFocus?: boolean;
  onFocused?: () => void;
  tx: TransactionRunner;
}) {
  const [text, setText] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const bytes = utf8Length(text);
  const tooLong = bytes > props.maxBytes;
  const empty = text.trim().length === 0;
  const canSend = !empty && !tooLong && !props.tx.pending;

  // Grow the text area with its content.
  useEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [text]);

  useEffect(() => {
    if (!props.autoFocus) return;
    area.current?.focus();
    props.onFocused?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.autoFocus]);

  const submit = () => {
    if (!canSend) return;
    const parent = props.replyTo;
    props.tx.run(parent ? "Reply sent." : "Post created.", async (client) => {
      await createPost(client, { profile: props.profile, text, parent });
      setText("");
    });
  };

  return (
    <section className={props.replyTo ? "compose reply" : "compose"}>
      <a href={profileHref(props.profile)} className="compose-avatar" title="Your profile">
        <Avatar seed={props.profile} name={props.name} size={props.replyTo ? 34 : 40} />
      </a>
      <div className="compose-main">
        {props.replyTo && props.replyToName && (
          <p className="small muted reply-to">
            Reply to <strong>{props.replyToName}</strong>
          </p>
        )}
        <textarea
          ref={area}
          value={text}
          placeholder={props.replyTo ? "Write your reply" : "What is on your mind?"}
          rows={props.replyTo ? 1 : 2}
          aria-label={props.replyTo ? "Reply text" : "Post text"}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) submit();
          }}
        />
        <div className="compose-footer">
          <span className="small muted compose-hint">
            <span className="hint-long">Every post is an NFT on Solana. </span>
            Cost: about 0.003 to 0.004 SOL.
          </span>
          <div className="compose-send">
            {text.length > 0 && <LengthRing used={bytes} max={props.maxBytes} />}
            <button
              type="button"
              className="button primary"
              disabled={!canSend}
              title="Send (Ctrl+Enter)"
              onClick={submit}
            >
              {props.replyTo ? "Reply" : "Post"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
