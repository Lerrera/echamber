import { useState, type MouseEvent } from "react";
import { isAddress, type Address } from "@solana/kit";
import { explorerAddressUrl } from "../explorer";
import { useCopy, type TransactionRunner } from "../hooks";
import {
  burnPost,
  shortAddress,
  timeAgo,
  transferPost,
  type Post,
  type ProfileEntry,
} from "../lib";
import { navigate, postHref, postUrl, profileHref } from "../route";
import { formatFullDate, volumeOf } from "../ui";
import { Dialog } from "./Dialog";
import { MoreIcon } from "./icons";
import { Menu } from "./Menu";
import { PostText } from "./PostText";
import { TxNote } from "./TxNote";

export type PostVariant = "feed" | "parent" | "focus";

type PostRowProps = {
  post: Post;
  author: ProfileEntry | undefined;
  /** The profile of the wallet that holds the post, if that wallet has one. */
  holder: ProfileEntry | undefined;
  wallet: Address | null;
  now: number;
  replyCount: number;
  /** The display name of the author of the parent post. Null hides the line. */
  replyingTo: string | null;
  variant?: PostVariant;
  /** True for a post that the user created a moment ago. */
  fresh?: boolean;
  tx: TransactionRunner;
};

/** Clicks on these elements do not open the post. */
const INTERACTIVE = "a, button, input, textarea, label, dialog, [role='menu'], .tx-note";

export function PostRow(props: PostRowProps) {
  const { post, author, holder, wallet, tx, variant = "feed" } = props;
  const [sendOpen, setSendOpen] = useState(false);
  const [burnOpen, setBurnOpen] = useState(false);
  const { copied, copy } = useCopy();

  const name = author?.data.displayName || shortAddress(post.authorProfile);
  const isHolder = wallet !== null && post.owner === wallet;
  // The author profile can move to a new wallet. Thus, compare with its current authority.
  const authorHolds = author !== undefined && post.owner === author.data.authority;
  const volume = volumeOf(post.text);
  const source = `post:${post.address}`;

  const open = (event: MouseEvent) => {
    if (variant === "focus") return;
    if ((event.target as Element).closest(INTERACTIVE)) return;
    // Do not open the post when the user selects text.
    if (window.getSelection()?.toString()) return;
    navigate({ kind: "post", address: post.address });
  };

  return (
    <article
      className={`post ${variant}${props.fresh ? " fresh" : ""}`}
      onClick={open}
      aria-label={`Post by ${name}`}
    >
      <div className="post-main">
        <header className="post-head">
          <a className="post-author" href={profileHref(post.authorProfile)}>
            {name}
          </a>
          <span className="faint">{shortAddress(post.authorProfile)}</span>
          <a
            className="post-time faint"
            href={postHref(post.address)}
            title={formatFullDate(post.createdAt)}
          >
            <time dateTime={new Date(post.createdAt * 1000).toISOString()}>
              {timeAgo(post.createdAt, props.now)}
            </time>
          </a>
          <Menu label="Post actions" trigger={<MoreIcon />}>
            {(close) => (
              <>
                <button type="button" role="menuitem" onClick={() => copy(postUrl(post.address))}>
                  {copied ? "Link copied" : "Copy link"}
                </button>
                <a
                  role="menuitem"
                  href={explorerAddressUrl(post.address)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={close}
                >
                  View NFT in Explorer
                </a>
                {isHolder && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        close();
                        setSendOpen(true);
                      }}
                    >
                      Send to a wallet
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="danger-text"
                      onClick={() => {
                        close();
                        setBurnOpen(true);
                      }}
                    >
                      Burn
                    </button>
                  </>
                )}
              </>
            )}
          </Menu>
        </header>

        {props.replyingTo !== null && post.parent && (
          <a className="post-context" href={postHref(post.parent)}>
            Reply to {props.replyingTo}
          </a>
        )}

        <p className={`post-text vol-${volume}`}>
          <PostText text={post.text} />
        </p>

        {variant === "focus" && (
          <p className="post-meta">
            <span>
              Post {post.index.toString()} by {name}
            </span>
            <span>{formatFullDate(post.createdAt)}</span>
          </p>
        )}

        {variant !== "parent" && (
          <footer className="post-foot">
            {/* Replies cannot get replies. Old replies to replies still show their count. */}
            {variant === "feed" && (!post.parent || props.replyCount > 0) && (
              <a className="action" href={postHref(post.address)}>
                {props.replyCount === 0
                  ? "Reply"
                  : `${props.replyCount} ${props.replyCount === 1 ? "reply" : "replies"}`}
              </a>
            )}
            {isHolder && !authorHolds && <span className="tag mine">In your bag</span>}
            {!isHolder && !authorHolds && (
              <a
                className="tag"
                href={holder ? profileHref(holder.address) : explorerAddressUrl(post.owner)}
                {...(holder ? {} : { target: "_blank", rel: "noreferrer" })}
              >
                Held by {holder?.data.displayName || shortAddress(post.owner)}
              </a>
            )}
          </footer>
        )}
        <TxNote tx={tx} source={source} />
      </div>

      {isHolder && (
        <>
          <SendDialog
            open={sendOpen}
            onClose={() => setSendOpen(false)}
            post={post}
            tx={tx}
            source={source}
          />
          <Dialog open={burnOpen} onClose={() => setBurnOpen(false)} title="Burn this post?">
            <p>
              The NFT and its text leave the chain for good. Nobody can bring it back. Replies to it
              stay, and their images on Arweave still show its text.
            </p>
            <div className="row end">
              <button type="button" className="button" onClick={() => setBurnOpen(false)}>
                Keep it
              </button>
              <button
                type="button"
                className="button danger"
                disabled={tx.pending}
                onClick={() => {
                  setBurnOpen(false);
                  void tx.run(source, { pending: "Burning…", done: "Burned." }, (client) =>
                    burnPost(client, post.address),
                  );
                }}
              >
                Burn
              </button>
            </div>
          </Dialog>
        </>
      )}
    </article>
  );
}

function SendDialog(props: {
  open: boolean;
  onClose: () => void;
  post: Post;
  tx: TransactionRunner;
  source: string;
}) {
  const [to, setTo] = useState("");
  const valid = isAddress(to) && to !== props.post.owner;
  const close = () => {
    setTo("");
    props.onClose();
  };
  return (
    <Dialog open={props.open} onClose={close} title="Send this post">
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          close();
          void props.tx.run(props.source, { pending: "Sending…", done: "Sent." }, (client) =>
            transferPost(client, props.post.address, to),
          );
        }}
      >
        <p>
          The new holder can sell it, send it, or burn it. The author stays the same and keeps the
          resale royalty.
        </p>
        <label className="field">
          <span className="field-label">Wallet address</span>
          <input
            value={to}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={to !== "" && !valid}
            onChange={(event) => setTo(event.target.value.trim())}
          />
        </label>
        {to !== "" && !valid && (
          <p className="field-error">
            {isAddress(to) ? "This wallet holds the post now." : "This is not a Solana address."}
          </p>
        )}
        <div className="row end">
          <button type="button" className="button" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={!valid || props.tx.pending}>
            Send
          </button>
        </div>
      </form>
    </Dialog>
  );
}
