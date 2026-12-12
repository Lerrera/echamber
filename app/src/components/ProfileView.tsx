import type { ReactNode } from "react";
import type { Address } from "@solana/kit";
import { explorerAddressUrl } from "../explorer";
import { useAuthorPosts, useCopy, type TransactionRunner } from "../hooks";
import { shortAddress, type EchamberRpc, type Post, type ProfileEntry } from "../lib";
import { Avatar } from "./Avatar";
import { EmptyState, PostSkeleton } from "./Feedback";
import { CalendarIcon, CheckIcon, CopyIcon, ExternalIcon } from "./icons";
import { ProfileManagement } from "./ProfilePanel";

const joinedFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });

function ProfileHeader(props: { profile: ProfileEntry; children?: ReactNode }) {
  const { profile } = props;
  const { copied, copy } = useCopy();
  const posts = Number(profile.data.postCount);
  const joined = new Date(Number(profile.data.createdAt) * 1000);
  return (
    <section className="profile-hero">
      <div className="profile-hero-top">
        <Avatar seed={profile.address} name={profile.data.displayName} size={76} />
        <div className="profile-hero-name">
          <h1>{profile.data.displayName}</h1>
          <div className="profile-address">
            <span className="mono muted">{shortAddress(profile.address)}</span>
            <button
              type="button"
              className="icon-button small"
              aria-label={copied ? "Copied" : "Copy the profile address"}
              title={copied ? "Copied" : "Copy the profile address"}
              onClick={() => copy(profile.address)}
            >
              {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
            </button>
            <a
              className="icon-button small"
              href={explorerAddressUrl(profile.address)}
              target="_blank"
              rel="noreferrer"
              aria-label="View the profile account in Explorer"
              title="View in Explorer"
            >
              <ExternalIcon size={14} />
            </a>
          </div>
        </div>
      </div>
      {profile.data.bio && <p className="profile-bio">{profile.data.bio}</p>}
      <ul className="profile-facts">
        <li>
          <strong>{posts}</strong> {posts === 1 ? "post" : "posts"}
        </li>
        {profile.data.createdAt > 0n && (
          <li>
            <CalendarIcon size={15} /> Joined {joinedFormat.format(joined)}
          </li>
        )}
      </ul>
      {props.children}
    </section>
  );
}

export function ProfileView(props: {
  address: Address;
  profile: ProfileEntry | undefined;
  /** False until the app loads the profiles. */
  ready: boolean;
  isMine: boolean;
  /** The posts of this author in the feed. The view shows them until it loads all posts. */
  feedPosts: Post[];
  rpc: EchamberRpc;
  tx: TransactionRunner;
  refreshKey: unknown;
  renderPost: (post: Post) => ReactNode;
}) {
  const { profile } = props;
  const loaded = useAuthorPosts(props.rpc, profile, props.refreshKey);

  if (!props.ready) {
    return (
      <>
        <section className="profile-hero" aria-hidden="true">
          <div className="profile-hero-top">
            <span className="skeleton avatar-skeleton large" />
            <div style={{ flex: 1 }}>
              <span className="skeleton line short" />
              <span className="skeleton line medium" />
            </div>
          </div>
        </section>
        <PostSkeleton count={2} />
      </>
    );
  }

  if (!profile) return <EmptyState>The app cannot find this profile.</EmptyState>;

  const posts = loaded.posts ?? props.feedPosts;
  return (
    <>
      <ProfileHeader profile={profile}>
        {props.isMine && (
          <ProfileManagement
            profile={profile}
            rpc={props.rpc}
            tx={props.tx}
            refreshKey={props.refreshKey}
          />
        )}
      </ProfileHeader>
      <h2 className="list-title">Posts</h2>
      {loaded.error && (
        <div className="banner error" role="alert">
          <strong>Cannot load all posts.</strong> {loaded.error}
        </div>
      )}
      {posts.map((post) => props.renderPost(post))}
      {posts.length === 0 && loaded.posts === null && !loaded.error && <PostSkeleton count={2} />}
      {posts.length === 0 && loaded.posts !== null && (
        <EmptyState>
          {props.isMine ? "You have not posted yet." : "This profile has no posts yet."}
        </EmptyState>
      )}
    </>
  );
}
