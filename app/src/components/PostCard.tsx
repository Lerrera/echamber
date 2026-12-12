import { useState } from "react";
import { isAddress, type Address } from "@solana/kit";
import {
  burnPost,
  shortAddress,
  timeAgo,
  transferPost,
  type Post,
  type ProfileEntry,
} from "../lib";
import type { TransactionRunner } from "../hooks";
import { explorerAddressUrl } from "../explorer";

export function PostCard(props: {
  post: Post;
  author: ProfileEntry | undefined;
  wallet: Address | null;
  replyCount: number;
  onReply: (post: Address) => void;
  onOpenThread: (post: Address) => void;
  tx: TransactionRunner;
}) {
  const { post, author, wallet, tx } = props;
  const [transferTo, setTransferTo] = useState("");
  const [showTransfer, setShowTransfer] = useState(false);

  const isOwner = wallet !== null && post.owner === wallet;
  // The author profile can move to a new wallet. Thus, compare with its current authority.
  const ownedByAuthor = author !== undefined && post.owner === author.data.authority;
  const name = author?.data.displayName || shortAddress(post.authorProfile);

  const transfer = () => {
    if (!isAddress(transferTo)) return;
    tx.run("Post transferred.", async (client) => {
      await transferPost(client, post.address, transferTo);
      setShowTransfer(false);
      setTransferTo("");
    });
  };
  const burn = () => {
    if (!window.confirm("Burn this post? You cannot undo a burn.")) return;
    tx.run("Post burned.", (client) => burnPost(client, post.address));
  };

  return (
    <article className="card post">
      <header className="row">
        <div>
          <strong>{name}</strong>{" "}
          <a
            className="mono muted"
            href={explorerAddressUrl(post.authorProfile)}
            target="_blank"
            rel="noreferrer"
          >
            {shortAddress(post.authorProfile)}
          </a>
        </div>
        <a
          className="muted"
          href={explorerAddressUrl(post.address)}
          target="_blank"
          rel="noreferrer"
        >
          {timeAgo(post.createdAt)}
        </a>
      </header>
      {post.parent && (
        <button className="link muted" onClick={() => props.onOpenThread(post.parent!)}>
          Reply to {shortAddress(post.parent)}
        </button>
      )}
      <p className="text">{post.text}</p>
      {!ownedByAuthor && (
        <p className="muted small">
          Owned by <span className="mono">{shortAddress(post.owner)}</span>
        </p>
      )}
      <footer className="row actions">
        <button
          className="secondary"
          disabled={!wallet}
          onClick={() => props.onReply(post.address)}
        >
          Reply
        </button>
        {props.replyCount > 0 && (
          <button className="link" onClick={() => props.onOpenThread(post.address)}>
            {props.replyCount} {props.replyCount === 1 ? "reply" : "replies"}
          </button>
        )}
        {isOwner && (
          <>
            <button className="secondary" onClick={() => setShowTransfer(!showTransfer)}>
              Transfer
            </button>
            <button className="danger" disabled={tx.pending} onClick={burn}>
              Burn
            </button>
          </>
        )}
      </footer>
      {showTransfer && (
        <div className="row">
          <input
            value={transferTo}
            placeholder="Address of the new owner"
            onChange={(event) => setTransferTo(event.target.value.trim())}
          />
          <button disabled={!isAddress(transferTo) || tx.pending} onClick={transfer}>
            Send
          </button>
        </div>
      )}
    </article>
  );
}
