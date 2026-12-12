import { useState } from "react";
import type { TransactionRunner } from "../hooks";
import { createProfile, updateProfile, utf8Length, type ProfileEntry } from "../lib";

/** The program limits, in bytes of UTF-8. */
const MAX_NAME_BYTES = 32;
const MAX_BIO_BYTES = 160;

type ProfileFormProps = {
  tx: TransactionRunner;
  /** Give a profile to edit it. Without a profile, the form creates one. */
  profile?: ProfileEntry;
  onDone?: () => void;
  onCancel?: () => void;
};

export function ProfileForm({ tx, profile, onDone, onCancel }: ProfileFormProps) {
  const [name, setName] = useState(profile?.data.displayName ?? "");
  const [bio, setBio] = useState(profile?.data.bio ?? "");
  const nameBytes = utf8Length(name.trim());
  const bioBytes = utf8Length(bio);
  const changed = !profile || name.trim() !== profile.data.displayName || bio !== profile.data.bio;
  const valid =
    nameBytes > 0 && nameBytes <= MAX_NAME_BYTES && bioBytes <= MAX_BIO_BYTES && changed;

  const submit = async () => {
    if (!valid || tx.pending) return;
    const ok = profile
      ? await tx.run("profile", { pending: "Saving…", done: "Profile saved." }, async (client) => {
          await updateProfile(client, profile.address, {
            displayName: name.trim() === profile.data.displayName ? null : name.trim(),
            bio: bio === profile.data.bio ? null : bio,
          });
          return true;
        })
      : await tx.run(
          "profile",
          { pending: "Creating profile…", done: "Profile created. Post away." },
          async (client) => {
            await createProfile(client, name.trim(), bio);
            return true;
          },
        );
    if (ok) onDone?.();
  };

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="field">
        <span className="field-label">
          Name
          <span className={nameBytes > MAX_NAME_BYTES ? "count over" : "count"}>
            {nameBytes}/{MAX_NAME_BYTES}
          </span>
        </span>
        <input
          value={name}
          maxLength={64}
          autoComplete="nickname"
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="field">
        <span className="field-label">
          Bio
          <span className={bioBytes > MAX_BIO_BYTES ? "count over" : "count"}>
            {bioBytes}/{MAX_BIO_BYTES}
          </span>
        </span>
        <textarea value={bio} rows={2} onChange={(event) => setBio(event.target.value)} />
      </label>
      <div className="row end">
        {onCancel && (
          <button type="button" className="button" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="button primary" disabled={!valid || tx.pending}>
          {profile ? "Save" : "Create profile"}
        </button>
      </div>
    </form>
  );
}
