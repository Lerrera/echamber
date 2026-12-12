import { useState, type ReactNode } from "react";
import { isAddress, unwrapOption, type Address } from "@solana/kit";
import { explorerAddressUrl } from "../explorer";
import { useAuthorPosts, useCopy, useEarnings, type TransactionRunner } from "../hooks";
import {
  formatSol,
  proposeProfileAuthority,
  shortAddress,
  withdrawEarnings,
  type ForeverinkRpc,
  type Post,
  type ProfileEntry,
} from "../lib";
import { ProfileForm } from "./ProfileForm";
import { Skeleton } from "./Skeleton";
import { TxNote } from "./TxNote";

type ProfilePageProps = {
  profile: ProfileEntry;
  rpc: ForeverinkRpc;
  isMine: boolean;
  tx: TransactionRunner;
  refreshKey: unknown;
  renderPost: (post: Post) => ReactNode;
};

export function ProfilePage({
  profile,
  rpc,
  isMine,
  tx,
  refreshKey,
  renderPost,
}: ProfilePageProps) {
  const { posts, error } = useAuthorPosts(rpc, profile, refreshKey);
  const [editing, setEditing] = useState(false);
  const { copied, copy } = useCopy();
  const count = Number(profile.data.postCount);

  return (
    <>
      <section className="profile">
        <div className="profile-head">
          <div className="profile-id">
            <h1 className="profile-name">
              {profile.data.displayName || shortAddress(profile.address)}
            </h1>
            <button
              type="button"
              className="link-button faint"
              onClick={() => copy(profile.address)}
            >
              {copied ? "Copied" : shortAddress(profile.address)}
            </button>
          </div>
        </div>
        {editing ? (
          <ProfileForm
            tx={tx}
            profile={profile}
            onDone={() => setEditing(false)}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <>
            {profile.data.bio && <p className="profile-bio">{profile.data.bio}</p>}
            <p className="profile-stats">
              <span>
                <strong>{count}</strong> {count === 1 ? "post" : "posts"} minted
              </span>
              <a href={explorerAddressUrl(profile.data.authority)} target="_blank" rel="noreferrer">
                Wallet {shortAddress(profile.data.authority)}
              </a>
            </p>
            {isMine && (
              <div className="row">
                <button type="button" className="button" onClick={() => setEditing(true)}>
                  Edit profile
                </button>
              </div>
            )}
          </>
        )}
        {/* Outside the form: the form closes after the save. */}
        <TxNote tx={tx} source="profile" />
        {isMine && <Owner profile={profile} rpc={rpc} tx={tx} refreshKey={refreshKey} />}
      </section>

      {error && <p className="notice">{error}</p>}
      {!posts && !error && <Skeleton />}
      {posts && posts.length === 0 && (
        <p className="notice">
          {isMine ? "No posts yet. Say something permanent." : "No posts yet."}
        </p>
      )}
      {posts && posts.length > 0 && <div className="list">{posts.map(renderPost)}</div>}
    </>
  );
}

/** The earnings and the move to a different wallet. Only the profile authority sees this. */
function Owner({ profile, rpc, tx, refreshKey }: Omit<ProfilePageProps, "isMine" | "renderPost">) {
  const earnings = useEarnings(rpc, profile.address, refreshKey);
  const pending = unwrapOption(profile.data.pendingAuthority);
  const [moveTo, setMoveTo] = useState("");
  const moveValid = isAddress(moveTo) && moveTo !== profile.data.authority;

  return (
    <div className="owner">
      <div className="earnings">
        <div>
          <span className="earnings-value">{earnings === null ? "…" : formatSol(earnings)}</span>
          <span className="hint">Royalties from resales of your posts</span>
        </div>
        <button
          type="button"
          className="button primary"
          disabled={!earnings || tx.pending}
          onClick={() =>
            void tx.run(
              "withdraw",
              { pending: "Withdrawing…", done: "Earnings withdrawn." },
              (client) => withdrawEarnings(client, profile.address),
            )
          }
        >
          Withdraw
        </button>
      </div>
      <TxNote tx={tx} source="withdraw" />

      <details className="disclosure">
        <summary>Move this profile to a different wallet</summary>
        {pending ? (
          <div className="stack">
            <p>
              Waiting for <strong>{shortAddress(pending)}</strong> to accept. Connect that wallet
              and open the app to accept.
            </p>
            <div className="row">
              <button
                type="button"
                className="button"
                disabled={tx.pending}
                onClick={() =>
                  void tx.run(
                    "move",
                    { pending: "Cancelling…", done: "Move cancelled." },
                    (client) => proposeProfileAuthority(client, profile.address, null),
                  )
                }
              >
                Cancel the move
              </button>
            </div>
          </div>
        ) : (
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              if (!moveValid) return;
              void tx.run("move", { pending: "Proposing…", done: "Move proposed." }, (client) =>
                proposeProfileAuthority(client, profile.address, moveTo as Address),
              );
            }}
          >
            <p>
              Your name, posts, and earnings move with the profile. First propose the new wallet.
              Then connect the new wallet and accept.
            </p>
            <label className="field">
              <span className="field-label">New wallet address</span>
              <input
                value={moveTo}
                spellCheck={false}
                autoComplete="off"
                aria-invalid={moveTo !== "" && !moveValid}
                onChange={(event) => setMoveTo(event.target.value.trim())}
              />
            </label>
            {moveTo !== "" && !moveValid && (
              <p className="field-error">
                {isAddress(moveTo)
                  ? "This wallet controls the profile now."
                  : "This is not a Solana address."}
              </p>
            )}
            <div className="row">
              <button type="submit" className="button" disabled={!moveValid || tx.pending}>
                Propose the move
              </button>
            </div>
          </form>
        )}
        {/* After the end of both parts: a proposal or a cancel swaps them. */}
        <TxNote tx={tx} source="move" />
      </details>
    </div>
  );
}
