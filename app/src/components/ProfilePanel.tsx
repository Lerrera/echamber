import { useEffect, useState } from "react";
import { isAddress, unwrapOption, type Address } from "@solana/kit";
import { useAction, useClient } from "@solana/react";
import type { AppClient } from "../client";
import {
  acceptProfileAuthority,
  createProfile,
  formatSol,
  proposeProfileAuthority,
  shortAddress,
  utf8Length,
  withdrawEarnings,
  type EchamberRpc,
  type ProfileEntry,
} from "../lib";
import type { TransactionRunner } from "../hooks";
import { profileHref } from "../route";
import { Avatar } from "./Avatar";
import { LogoMark } from "./icons";
import { WalletBar } from "./WalletBar";

const MAX_DISPLAY_NAME_BYTES = 32;
const MAX_BIO_BYTES = 160;

function CreateProfileForm({ tx }: { tx: TransactionRunner }) {
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const valid =
    name.trim().length > 0 &&
    utf8Length(name) <= MAX_DISPLAY_NAME_BYTES &&
    utf8Length(bio) <= MAX_BIO_BYTES;
  return (
    <div className="stack">
      <p className="muted">
        Create a profile to post. The profile keeps your name, your posts, and your royalties.
      </p>
      <label className="field">
        <span className="field-label">
          Display name
          <span className="small muted">
            {utf8Length(name)} / {MAX_DISPLAY_NAME_BYTES}
          </span>
        </span>
        <input value={name} placeholder="satoshi" onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span className="field-label">
          Bio <span className="small muted">optional · {utf8Length(bio)} / {MAX_BIO_BYTES}</span>
        </span>
        <textarea
          value={bio}
          placeholder="A few words about you"
          rows={2}
          onChange={(e) => setBio(e.target.value)}
        />
      </label>
      <button
        type="button"
        className="button primary block"
        disabled={!valid || tx.pending}
        onClick={() =>
          tx.run("Profile created.", (client) => createProfile(client, name.trim(), bio))
        }
      >
        Create profile
      </button>
    </div>
  );
}

/** Shows the earnings of a profile (resale royalties): its balance above the rent-exempt minimum. */
function useEarnings(rpc: EchamberRpc, profile: Address, refreshKey: unknown) {
  const load = useAction(async () => {
    const info = await rpc.getAccountInfo(profile, { encoding: "base64" }).send();
    if (!info.value) return 0n;
    const size = BigInt(atob(info.value.data[0]).length);
    const rent = await rpc.getMinimumBalanceForRentExemption(size).send();
    const earnings = info.value.lamports - rent;
    return earnings > 0n ? earnings : 0n;
  });
  useEffect(() => {
    load.dispatch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, refreshKey]);
  return load.data ?? null;
}

/** The earnings of the profile and the move to a different wallet. Only the owner sees this. */
export function ProfileManagement(props: {
  profile: ProfileEntry;
  rpc: EchamberRpc;
  tx: TransactionRunner;
  refreshKey: unknown;
}) {
  const { profile, tx } = props;
  const earnings = useEarnings(props.rpc, profile.address, props.refreshKey);
  const pendingAuthority = unwrapOption(profile.data.pendingAuthority);
  const [moveTo, setMoveTo] = useState("");
  const moveValid = isAddress(moveTo) && moveTo !== profile.data.authority;

  return (
    <div className="management">
      <div className="earnings">
        <div>
          <span className="small muted">Royalty earnings</span>
          <span className="stat-value">{earnings === null ? "…" : formatSol(earnings)}</span>
        </div>
        <button
          type="button"
          className="button secondary"
          disabled={!earnings || tx.pending}
          title={earnings ? undefined : "No earnings to withdraw"}
          onClick={() =>
            tx.run("Earnings withdrawn.", (client) => withdrawEarnings(client, profile.address))
          }
        >
          Withdraw
        </button>
      </div>
      <p className="small muted">Resale royalties of your posts go to this profile.</p>
      <details className="disclosure">
        <summary>Move the profile to a different wallet</summary>
        {pendingAuthority ? (
          <div className="stack">
            <p className="small">
              Waiting for <span className="mono">{shortAddress(pendingAuthority)}</span> to accept.
            </p>
            <button
              type="button"
              className="button secondary"
              disabled={tx.pending}
              onClick={() =>
                tx.run("Proposal cancelled.", (client) =>
                  proposeProfileAuthority(client, profile.address, null),
                )
              }
            >
              Cancel the proposal
            </button>
          </div>
        ) : (
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              if (moveValid)
                tx.run("Proposal sent.", (client) =>
                  proposeProfileAuthority(client, profile.address, moveTo),
                );
            }}
          >
            <p className="small">
              Step 1: propose the new wallet here. Step 2: connect the new wallet and accept. Your
              posts, authorship, and earnings stay with the profile.
            </p>
            <input
              value={moveTo}
              placeholder="New wallet address"
              aria-label="New wallet address"
              aria-invalid={moveTo !== "" && !moveValid}
              spellCheck={false}
              onChange={(e) => setMoveTo(e.target.value.trim())}
            />
            {moveTo !== "" && !moveValid && (
              <p className="field-error">
                {isAddress(moveTo)
                  ? "This wallet controls the profile now."
                  : "This is not a valid Solana address."}
              </p>
            )}
            <button type="submit" className="button primary" disabled={!moveValid || tx.pending}>
              Propose
            </button>
          </form>
        )}
      </details>
    </div>
  );
}

function OwnProfile(props: {
  profile: ProfileEntry;
  rpc: EchamberRpc;
  tx: TransactionRunner;
  refreshKey: unknown;
}) {
  const { profile } = props;
  const posts = Number(profile.data.postCount);
  return (
    <div className="stack">
      <a className="profile-head" href={profileHref(profile.address)}>
        <Avatar seed={profile.address} name={profile.data.displayName} size={48} />
        <div>
          <strong className="profile-name">{profile.data.displayName}</strong>
          <span className="small muted">
            {posts} {posts === 1 ? "post" : "posts"} · View profile
          </span>
        </div>
      </a>
      <ProfileManagement {...props} />
    </div>
  );
}

function Welcome() {
  const client = useClient<AppClient>();
  return (
    <div className="welcome">
      <LogoMark size={36} />
      <h2>Posts that you own</h2>
      <p className="muted">
        Every post on echamber is an NFT on Solana. Anybody can read the feed. Connect a wallet to
        post and reply.
      </p>
      <WalletBar client={client} />
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="stack" aria-hidden="true">
      <div className="profile-head">
        <span className="skeleton avatar-skeleton" />
        <div style={{ flex: 1 }}>
          <span className="skeleton line short" />
          <span className="skeleton line medium" />
        </div>
      </div>
      <span className="skeleton block" />
    </div>
  );
}

export function ProfilePanel(props: {
  wallet: Address | null;
  mine: ProfileEntry | null;
  pending: ProfileEntry[];
  /** False until the app loads the profiles. */
  loaded: boolean;
  rpc: EchamberRpc;
  tx: TransactionRunner;
  refreshKey: unknown;
}) {
  const { wallet, mine, pending, tx } = props;
  if (!wallet) {
    return (
      <section className="card">
        <Welcome />
      </section>
    );
  }
  return (
    <section className="card">
      <h2>Your profile</h2>
      {!props.loaded && <ProfileSkeleton />}
      {props.loaded && pending.length > 0 && (
        <div className="stack">
          {pending.map((profile) => (
            <div key={profile.address} className="notice">
              <p>
                The profile <strong>{profile.data.displayName}</strong> proposes this wallet as its
                new owner.
              </p>
              <button
                type="button"
                className="button primary"
                disabled={tx.pending}
                onClick={() =>
                  tx.run("Profile accepted.", (client) =>
                    acceptProfileAuthority(client, profile.address),
                  )
                }
              >
                Accept
              </button>
            </div>
          ))}
        </div>
      )}
      {props.loaded && mine && (
        <OwnProfile profile={mine} rpc={props.rpc} tx={tx} refreshKey={props.refreshKey} />
      )}
      {props.loaded && !mine && <CreateProfileForm tx={tx} />}
    </section>
  );
}
