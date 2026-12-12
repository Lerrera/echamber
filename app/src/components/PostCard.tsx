import { useState, type MouseEvent } from "react";
import { isAddress, type Address } from "@solana/kit";
import {
  burnPost,
  shortAddress,
  timeAgo,
  transferPost,
  type Post,
  type ProfileEntry,
} from "../lib";
import { useCopy, type TransactionRunner } from "../hooks";
import { explorerAddressUrl } from "../explorer";
import { navigate, postHref, postUrl, profileHref } from "../route";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./ConfirmDialog";
import {
  BurnIcon,
  CheckIcon,
  ExternalIcon,
  LinkIcon,
  MoreIcon,
  ReplyIcon,
  TagIcon,
  TransferIcon,
} from "./icons";
import { Menu } from "./Menu";
import { RichText } from "./RichText";

/**
 * How the card shows the post.
 * - `feed`: a post in a list. A click on the card opens the post.
 * - `parent`: a parent post above the selected post. A line joins it to the next post.
 * - `focused`: the selected post of a thread, with larger text and the full date.
 */
export type PostVariant = "feed" | "parent" | "focused";

const VARIANT_CLASS: Record<PostVariant, string> = {
  feed: "in-list",
  parent: "parent",
  focused: "focused",
};

/** Elements that have their own click action. A click on them does not open the post. */
const INTERACTIVE = "a, button, input, textarea, label, summary, dialog, [role='menu']";

const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function PostCard(props: {
  post: Post;
  author: ProfileEntry | undefined;
  wallet: Address | null;
  /** The time now in Unix seconds, for the relative time. */
  now: number;
  replyCount: number;
  /** The display name of the author of the parent post. */
  parentName: string | null;
  variant?: PostVariant;
  /** False hides the "Reply to" line, for example when a thread line shows the parent. */
  showReplyContext?: boolean;
  onReply: (post: Address) => void;
  tx: TransactionRunner;
}) {
  const { post, author, wallet, tx, variant = "feed" } = props;
  const [transferTo, setTransferTo] = useState("");
  const [showTransfer, setShowTransfer] = useState(false);
  const [confirmBurn, setConfirmBurn] = useState(false);
  const { copied, copy } = useCopy();

  const isOwner = wallet !== null && post.owner === wallet;
  // The author profile can move to a new wallet. Thus, compare with its current authority.
  const ownedByAuthor = author !== undefined && post.owner === author.data.authority;
  const name = author?.data.displayName || shortAddress(post.authorProfile);
  const created = new Date(post.createdAt * 1000);
  const transferValid = isAddress(transferTo) && transferTo !== post.owner;

  const transfer = () => {
    if (!transferValid) return;
    tx.run("Post transferred.", async (client) => {
      await transferPost(client, post.address, transferTo);
      setShowTransfer(false);
      setTransferTo("");
    });
  };
  const burn = () => {
    setConfirmBurn(false);
    tx.run("Post burned.", (client) => burnPost(client, post.address));
  };

  const openOnClick = (event: MouseEvent<HTMLElement>) => {
    if (variant === "focused" || event.defaultPrevented) return;
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if ((event.target as Element).closest(INTERACTIVE)) return;
    // Do not open the post when the user selects text.
    if (window.getSelection()?.toString()) return;
    navigate({ kind: "post", address: post.address });
  };

  return (
    <article className={`post ${VARIANT_CLASS[variant]}`} onClick={openOnClick}>
      <div className="post-gutter">
        <a href={profileHref(post.authorProfile)} tabIndex={-1} aria-hidden="true">
          <Avatar seed={post.authorProfile} name={author?.data.displayName} />
        </a>
      </div>
      <div className="post-main">
        <header className="post-header">
          <a className="post-name" href={profileHref(post.authorProfile)}>
            {name}
          </a>
          <span className="mono muted post-handle">{shortAddress(post.authorProfile)}</span>
          {variant !== "focused" && (
            <>
              <span className="muted" aria-hidden="true">
                ·
              </span>
              <a className="muted post-time" href={postHref(post.address)}>
                <time dateTime={created.toISOString()} title={fullDate.format(created)}>
                  {timeAgo(post.createdAt, props.now)}
                </time>
              </a>
            </>
          )}
          {isOwner && (
            <div className="post-menu">
              <Menu label="Post actions" trigger={<MoreIcon />}>
                {(close) => (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        close();
                        setShowTransfer(true);
                      }}
                    >
                      <TransferIcon /> Transfer
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="danger-text"
                      disabled={tx.pending}
                      onClick={() => {
                        close();
                        setConfirmBurn(true);
                      }}
                    >
                      <BurnIcon /> Burn
                    </button>
                  </>
                )}
              </Menu>
            </div>
          )}
        </header>

        {post.parent && props.showReplyContext !== false && (
          <a className="reply-context" href={postHref(post.parent)}>
            Reply to <span>{props.parentName ?? shortAddress(post.parent)}</span>
          </a>
        )}

        <p className="post-text">
          <RichText text={post.text} />
        </p>

        {variant === "focused" && (
          <p className="post-date muted">
            <time dateTime={created.toISOString()}>{fullDate.format(created)}</time>
          </p>
        )}

        {!ownedByAuthor && (
          <p className="owner-badge">
            <TagIcon size={14} /> Owned by <span className="mono">{shortAddress(post.owner)}</span>
          </p>
        )}

        {showTransfer && (
          <form
            className="inline-form"
            onSubmit={(event) => {
              event.preventDefault();
              transfer();
            }}
          >
            <div className="inline-form-row">
              <input
                value={transferTo}
                placeholder="Address of the new owner"
                aria-label="Address of the new owner"
                aria-invalid={transferTo !== "" && !transferValid}
                autoFocus
                spellCheck={false}
                onChange={(event) => setTransferTo(event.target.value.trim())}
              />
              <button type="submit" className="button primary" disabled={!transferValid || tx.pending}>
                Send
              </button>
              <button
                type="button"
                className="button ghost"
                onClick={() => {
                  setShowTransfer(false);
                  setTransferTo("");
                }}
              >
                Cancel
              </button>
            </div>
            {transferTo !== "" && !transferValid && (
              <p className="field-error">
                {isAddress(transferTo)
                  ? "This wallet owns the post now."
                  : "This is not a valid Solana address."}
              </p>
            )}
          </form>
        )}

        <footer className="post-actions">
          <button
            type="button"
            className="action"
            title="Reply"
            onClick={() => props.onReply(post.address)}
          >
            <ReplyIcon size={17} />
            <span>
              {props.replyCount === 0
                ? "Reply"
                : `${props.replyCount} ${props.replyCount === 1 ? "reply" : "replies"}`}
            </span>
          </button>
          <button
            type="button"
            className={copied ? "action copied" : "action"}
            title="Copy the link to this post"
            onClick={() => copy(postUrl(post.address))}
          >
            {copied ? <CheckIcon size={16} /> : <LinkIcon size={16} />}
            <span>{copied ? "Copied" : "Copy link"}</span>
          </button>
          <a
            className="action"
            href={explorerAddressUrl(post.address)}
            target="_blank"
            rel="noreferrer"
            title="View the post NFT in Explorer"
          >
            <ExternalIcon size={16} />
            <span>NFT</span>
          </a>
        </footer>
      </div>

      {confirmBurn && (
        <ConfirmDialog
          title="Burn this post?"
          confirmLabel="Burn"
          danger
          onConfirm={burn}
          onClose={() => setConfirmBurn(false)}
        >
          <p>The burn destroys the post NFT. Nobody can read the post in echamber after a burn.</p>
          <p>You cannot undo a burn.</p>
        </ConfirmDialog>
      )}
    </article>
  );
}
