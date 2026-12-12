import { useEffect, useState } from "react";
import { isAddress, unwrapOption, type Address } from "@solana/kit";
import { useAction } from "@solana/react";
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
      <p>Create a profile to post. The profile keeps your identity and your royalties.</p>
      <input value={name} placeholder="Display name" onChange={(e) => setName(e.target.value)} />
      <textarea
        value={bio}
        placeholder="Bio (optional)"
        rows={2}
        onChange={(e) => setBio(e.target.value)}
      />
      <button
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

function OwnProfile(props: {
  profile: ProfileEntry;
  rpc: EchamberRpc;
  tx: TransactionRunner;
  refreshKey: unknown;
}) {
  const { profile, tx } = props;
  const earnings = useEarnings(props.rpc, profile.address, props.refreshKey);
  const pendingAuthority = unwrapOption(profile.data.pendingAuthority);
  const [moveTo, setMoveTo] = useState("");

  return (
    <div className="stack">
      <div>
        <strong>{profile.data.displayName}</strong>{" "}
        <span className="mono muted">{shortAddress(profile.address)}</span>
      </div>
      {profile.data.bio && <p>{profile.data.bio}</p>}
      <p className="muted small">{profile.data.postCount.toString()} posts</p>
      <div className="row">
        <span>Earnings: {earnings === null ? "…" : formatSol(earnings)}</span>
        <button
          disabled={!earnings || tx.pending}
          onClick={() =>
            tx.run("Earnings withdrawn.", (client) => withdrawEarnings(client, profile.address))
          }
        >
          Withdraw
        </button>
      </div>
      <details>
        <summary>Move the profile to a different wallet</summary>
        {pendingAuthority ? (
          <div className="stack">
            <p className="small">
              Waiting for <span className="mono">{shortAddress(pendingAuthority)}</span> to accept.
            </p>
            <button
              className="secondary"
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
          <div className="stack">
            <p className="small">
              Step 1: propose the new wallet here. Step 2: connect the new wallet and accept. Your
              posts, authorship, and earnings stay with the profile.
            </p>
            <input
              value={moveTo}
              placeholder="New wallet address"
              onChange={(e) => setMoveTo(e.target.value.trim())}
            />
            <button
              disabled={!isAddress(moveTo) || tx.pending}
              onClick={() =>
                isAddress(moveTo) &&
                tx.run("Proposal sent.", (client) =>
                  proposeProfileAuthority(client, profile.address, moveTo),
                )
              }
            >
              Propose
            </button>
          </div>
        )}
      </details>
    </div>
  );
}

export function ProfilePanel(props: {
  wallet: Address | null;
  mine: ProfileEntry | null;
  pending: ProfileEntry[];
  rpc: EchamberRpc;
  tx: TransactionRunner;
  refreshKey: unknown;
}) {
  const { wallet, mine, pending, tx } = props;
  return (
    <section className="card">
      <h2>Profile</h2>
      {!wallet && <p className="muted">Connect a wallet to post.</p>}
      {wallet && pending.length > 0 && (
        <div className="stack">
          {pending.map((profile) => (
            <div key={profile.address} className="notice">
              <p>
                The profile <strong>{profile.data.displayName}</strong> proposes this wallet as its
                new owner.
              </p>
              <button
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
      {wallet && mine && (
        <OwnProfile profile={mine} rpc={props.rpc} tx={tx} refreshKey={props.refreshKey} />
      )}
      {wallet && !mine && <CreateProfileForm tx={tx} />}
    </section>
  );
}
