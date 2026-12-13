import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { address, type Address } from "@solana/kit";
import { useConnectedWallet } from "@solana/kit-plugin-wallet/react";
import { useClient } from "@solana/react";
import { rpcUrl, type AppClient } from "./client";
import { About } from "./components/About";
import { Compose } from "./components/Compose";
import { BackIcon } from "./components/icons";
import { PostRow, type PostVariant } from "./components/PostRow";
import { ProfileForm } from "./components/ProfileForm";
import { ProfilePage } from "./components/ProfilePage";
import { Skeleton } from "./components/Skeleton";
import { TopBar } from "./components/TopBar";
import { RpcWait } from "./components/RpcWait";
import { TxAnnouncer, TxNote } from "./components/TxNote";
import { useForeverinkData, useNow, useStoredFlag, useThread, useTransaction } from "./hooks";
import { acceptProfileAuthority, shortAddress, type Post, type ProfileEntry } from "./lib";
import { goBack, hrefFor, postHref, useRoute, useScrollMemory } from "./route";

/** A new post keeps its highlight for this time. */
const FRESH_MS = 2400;
/** The localStorage key of the "Show replies" choice of the feed. */
const SHOW_REPLIES_KEY = "foreverink.showReplies";

export function App() {
  const client = useClient<AppClient>();
  const connected = useConnectedWallet(client);
  const wallet = connected ? address(connected.account.address) : null;
  const {
    data,
    loading,
    error,
    refresh,
    byAddress,
    mine,
    pending,
    more,
    loadOlder,
    olderLoading,
    olderError,
  } = useForeverinkData(client.rpc, wallet);
  // Pages with their own data (profiles, threads) load again when this value changes.
  const [refreshKey, setRefreshKey] = useState(0);
  const reload = () => {
    refresh();
    setRefreshKey((key) => key + 1);
  };
  const tx = useTransaction(reload);
  const route = useRoute();
  const now = useNow();
  const [fresh, setFresh] = useState<Address | null>(null);
  // The feed shows only posts that are not replies, unless the user turns replies on.
  const [showReplies, setShowReplies] = useStoredFlag(SHOW_REPLIES_KEY, false);
  // On the feed, only the post list scrolls. The post box and the tabs stay in view.
  const feedLayout = route.kind === "feed" || route.kind === "bag" || route.kind === "missing";
  const list = useRef<HTMLDivElement>(null);
  useScrollMemory(list, hrefFor(route));

  useEffect(() => {
    if (!fresh) return;
    const timer = setTimeout(() => setFresh(null), FRESH_MS);
    return () => clearTimeout(timer);
  }, [fresh]);

  const feed = useMemo(() => data?.feed ?? [], [data]);
  const postsByAddress = useMemo(() => new Map(feed.map((post) => [post.address, post])), [feed]);
  const byAuthority = useMemo(
    () => new Map((data?.profiles ?? []).map((profile) => [profile.data.authority, profile])),
    [data],
  );
  const replyCounts = useMemo(() => {
    const counts = new Map<Address, number>();
    for (const post of feed) {
      if (post.parent) counts.set(post.parent, (counts.get(post.parent) ?? 0) + 1);
    }
    return counts;
  }, [feed]);

  const nameOf = (profile: Address) =>
    byAddress.get(profile)?.data.displayName || shortAddress(profile);

  const renderPost = (post: Post, variant: PostVariant = "feed", showContext = true) => {
    const parent = post.parent ? postsByAddress.get(post.parent) : undefined;
    return (
      <PostRow
        key={post.address}
        post={post}
        author={byAddress.get(post.authorProfile)}
        holder={byAuthority.get(post.owner)}
        wallet={wallet}
        now={now}
        replyCount={replyCounts.get(post.address) ?? 0}
        replyingTo={
          showContext && post.parent ? (parent ? nameOf(parent.authorProfile) : "a post") : null
        }
        variant={variant}
        fresh={post.address === fresh}
        tx={tx}
      />
    );
  };

  const maxBytes = data?.config.maxPostLen ?? 500;
  const withImage = Boolean(data?.config.uriPrefix);

  let content: ReactNode;
  switch (route.kind) {
    case "feed":
    case "bag":
    case "missing": {
      const bag = route.kind === "bag";
      // "Your bag" shows everything that the wallet holds, replies too.
      const posts = bag
        ? feed.filter((post) => post.owner === wallet)
        : showReplies
          ? feed
          : feed.filter((post) => !post.parent);
      const onlyReplies = !bag && posts.length === 0 && feed.length > 0;
      const composeHint = !wallet
        ? "Connect a wallet to post."
        : !data
          ? "Loading your profile…"
          : pending.length > 0
            ? "Accept the profile move above to post."
            : "Pick a name above to post.";
      content = (
        <>
          <div className="feed-head">
            <div className="column">
              {pending.map((profile) => (
                <PendingMove key={profile.address} profile={profile} tx={tx} />
              ))}
              {/* Outside the banner: the banner goes away after the move. */}
              <TxNote tx={tx} source="accept" />
              {wallet && data && !mine && pending.length === 0 && (
                <section className="setup">
                  <h2 className="setup-title">Pick a name. Then post.</h2>
                  <p className="hint">
                    Your profile keeps your name, your posts, and the royalties when someone resells
                    them.
                  </p>
                  <ProfileForm tx={tx} />
                </section>
              )}
              {/* Outside the setup: the setup goes away when the profile exists. */}
              <TxNote tx={tx} source="profile" />
              {/* Always one box in the same place, so that a draft stays while the user connects. */}
              <Compose
                profile={mine}
                blockedHint={composeHint}
                maxBytes={maxBytes}
                withImage={withImage}
                replyTo={null}
                tx={tx}
                onPosted={(post) => {
                  setFresh(post);
                  // The new post is at the top of the list. Show it.
                  list.current?.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />

              <nav className="tabs" aria-label="Lists">
                <a href={hrefFor({ kind: "feed" })} aria-current={bag ? undefined : "page"}>
                  Everyone
                </a>
                {wallet && (
                  <a href={hrefFor({ kind: "bag" })} aria-current={bag ? "page" : undefined}>
                    Your bag
                  </a>
                )}
                <div className="tabs-tools">
                  {!bag && (
                    <label className="toggle">
                      <input
                        type="checkbox"
                        checked={showReplies}
                        onChange={(event) => setShowReplies(event.target.checked)}
                      />
                      Show replies
                    </label>
                  )}
                  <button type="button" className="text-button" disabled={loading} onClick={reload}>
                    {loading ? "Loading…" : "Refresh"}
                  </button>
                </div>
              </nav>
              <RpcWait />
            </div>
          </div>

          <div className="feed-list" ref={list}>
            <div className="column">
              {error && <FeedError error={error} onRetry={reload} />}
              {!data && !error && <Skeleton />}
              {data && bag && !wallet && (
                <p className="notice">Connect a wallet to see the posts that it holds.</p>
              )}
              {data && posts.length === 0 && (!bag || wallet) && (
                <p className="notice">
                  {bag
                    ? "Your bag is empty. Posts that this wallet holds show up here."
                    : onlyReplies
                      ? "The newest posts are all replies. Turn on “Show replies” to see them."
                      : "Nothing on-chain yet. Write the first post."}
                </p>
              )}
              {posts.length > 0 && (
                <div className="list">{posts.map((post) => renderPost(post))}</div>
              )}
              {data && more && (!bag || wallet) && (
                <div className="load-older">
                  <button
                    type="button"
                    className="button"
                    disabled={olderLoading}
                    onClick={() => void loadOlder()}
                  >
                    {olderLoading ? "Loading…" : "Load older posts"}
                  </button>
                  {olderError && (
                    <div className="tx-note failed">
                      <span className="tx-note-text">{olderError}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      );
      break;
    }

    case "about":
      content = <About page={route.page} config={data?.config ?? null} />;
      break;

    case "post":
      content = (
        <Thread
          key={route.address}
          focus={route.address}
          known={postsByAddress}
          feed={feed}
          loaded={data !== null}
          refreshKey={refreshKey}
          renderPost={renderPost}
          reply={(focused) =>
            // Replies cannot have replies. The program refuses them, so do not offer the box.
            focused.parent ? (
              <p className="notice">
                Replies cannot get replies. To join in, reply to{" "}
                <a href={postHref(focused.parent)}>the original post</a>.
              </p>
            ) : mine ? (
              <Compose
                profile={mine}
                maxBytes={maxBytes}
                withImage={withImage}
                replyTo={focused}
                tx={tx}
                onPosted={setFresh}
              />
            ) : (
              <p className="notice">
                {wallet
                  ? "Create a profile on the home page to reply."
                  : "Connect a wallet to reply."}
              </p>
            )
          }
        />
      );
      break;

    case "profile": {
      const profile = byAddress.get(route.address);
      content = (
        <>
          <BackButton />
          {!data && !error && <Skeleton />}
          {error && <FeedError error={error} onRetry={reload} />}
          {data && !profile && <p className="notice">No profile lives at this address.</p>}
          {profile && (
            <ProfilePage
              key={profile.address}
              profile={profile}
              rpc={client.rpc}
              isMine={profile.address === mine?.address}
              tx={tx}
              refreshKey={refreshKey}
              renderPost={(post) => renderPost(post)}
            />
          )}
        </>
      );
      break;
    }
  }

  return (
    <div className={feedLayout ? "shell fixed" : "shell"}>
      <TopBar client={client} profile={mine} onAbout={route.kind === "about"} />
      <main className={feedLayout ? "feed" : "page"}>
        {/* The feed shows the note in its head, which does not scroll. */}
        {!feedLayout && <RpcWait />}
        {content}
      </main>
      <TxAnnouncer status={tx.status} />
    </div>
  );
}

function PendingMove({
  profile,
  tx,
}: {
  profile: ProfileEntry;
  tx: ReturnType<typeof useTransaction>;
}) {
  return (
    <section className="banner">
      <p>
        <strong>{profile.data.displayName || shortAddress(profile.address)}</strong> wants to move
        to this wallet. Accept to take control of the profile, its posts, and its earnings.
      </p>
      <button
        type="button"
        className="button primary"
        disabled={tx.pending}
        onClick={() =>
          void tx.run(
            "accept",
            { pending: "Accepting…", done: "The profile is yours now." },
            (client) => acceptProfileAuthority(client, profile.address),
          )
        }
      >
        Accept
      </button>
    </section>
  );
}

function FeedError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="notice error">
      <p>
        Could not read from the RPC at <strong>{rpcUrl}</strong>. Try again, or change the RPC in
        the settings.
      </p>
      <p className="hint">{error}</p>
      <div className="row">
        <button type="button" className="button" onClick={onRetry}>
          Try again
        </button>
      </div>
    </div>
  );
}

function BackButton() {
  return (
    <div className="backbar">
      <button type="button" className="text-button back" onClick={goBack}>
        <BackIcon /> Back
      </button>
    </div>
  );
}

type ThreadProps = {
  focus: Address;
  known: Map<Address, Post>;
  feed: Post[];
  loaded: boolean;
  /** Changes after each refresh. The thread then loads the posts that are not in the feed again. */
  refreshKey: unknown;
  renderPost: (post: Post, variant?: PostVariant, showContext?: boolean) => ReactNode;
  /** The part under the selected post: the reply box, or a note why there is none. */
  reply: (focused: Post) => ReactNode;
};

function Thread({ focus, known, feed, loaded, refreshKey, renderPost, reply }: ThreadProps) {
  const client = useClient<AppClient>();
  // Wait for the feed. Most posts are in it, so the thread does not load them again.
  const thread = useThread(client.rpc, loaded ? focus : null, known, refreshKey);
  const replies = useMemo(
    () =>
      feed
        .filter((post) => post.parent === focus)
        .sort((a, b) => a.createdAt - b.createdAt || Number(a.index - b.index)),
    [feed, focus],
  );

  return (
    <>
      <BackButton />
      {(!loaded || thread.loading) && !thread.focused && <Skeleton />}
      {thread.notFound && (
        <p className="notice">This post does not exist. Maybe its holder burned it.</p>
      )}
      {thread.failed && !thread.focused && (
        <p className="notice error">Could not load this post from the RPC.</p>
      )}
      {thread.focused && (
        <>
          <div className="list thread">
            {thread.parents.map((post) => renderPost(post, "parent", false))}
            {renderPost(thread.focused, "focus", thread.parents.length === 0)}
          </div>
          {reply(thread.focused)}
          {replies.length > 0 && (
            <>
              <h2 className="section-title">
                {replies.length} {replies.length === 1 ? "reply" : "replies"}
              </h2>
              <div className="list">{replies.map((post) => renderPost(post, "feed", false))}</div>
            </>
          )}
          {/* A reply has no replies, except old ones from before the program refused them. */}
          {(!thread.focused.parent || replies.length > 0) && (
            <p className="hint">The app finds replies among the newest posts of each author.</p>
          )}
        </>
      )}
    </>
  );
}
