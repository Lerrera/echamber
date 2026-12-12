import { useState } from "react";
import type { Address } from "@solana/kit";
import { createPost, shortAddress, utf8Length } from "../lib";
import type { TransactionRunner } from "../hooks";

export function Compose(props: {
  profile: Address;
  maxBytes: number;
  replyTo: Address | null;
  onCancelReply: () => void;
  tx: TransactionRunner;
}) {
  const [text, setText] = useState("");
  const bytes = utf8Length(text);
  const tooLong = bytes > props.maxBytes;
  const empty = text.trim().length === 0;

  const submit = () => {
    const parent = props.replyTo;
    props.tx.run(parent ? "Reply sent." : "Post created.", async (client) => {
      await createPost(client, { profile: props.profile, text, parent });
      setText("");
      props.onCancelReply();
    });
  };

  return (
    <section className="card compose">
      {props.replyTo && (
        <div className="reply-banner">
          Reply to <span className="mono">{shortAddress(props.replyTo)}</span>
          <button className="link" onClick={props.onCancelReply}>
            Cancel
          </button>
        </div>
      )}
      <textarea
        value={text}
        placeholder="Write a post. It stays on Solana."
        rows={3}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="row">
        <span className={tooLong ? "error" : "muted"}>
          {bytes} / {props.maxBytes} bytes
        </span>
        <button disabled={empty || tooLong || props.tx.pending} onClick={submit}>
          {props.replyTo ? "Reply" : "Post"}
        </button>
      </div>
      <p className="hint">
        A post costs approximately 0.004 to 0.007 SOL of rent and a 0.0015 SOL Metaplex Core fee.
      </p>
    </section>
  );
}
