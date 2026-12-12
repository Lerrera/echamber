import { useEffect, useMemo, useState, type ReactNode } from "react";
import { address, type Address } from "@solana/kit";
import { useConnectedWallet, WalletReadyGate } from "@solana/kit-plugin-wallet/react";
import { useClient } from "@solana/react";
import { rpcUrl, type AppClient } from "./client";
import { Compose } from "./components/Compose";
import { BackIcon, RefreshIcon } from "./components/icons";
import { PostRow, type PostVariant } from "./components/PostRow";
import { ProfileForm } from "./components/ProfileForm";
import { ProfilePage } from "./components/ProfilePage";
import { Skeleton } from "./components/Skeleton";
import { Toast } from "./components/Toast";
import { TopBar, WalletButton } from "./components/TopBar";
import { useEchamberData, useNow, useThread, useTransaction } from "./hooks";
import { acceptProfileAuthority, shortAddress, type Post, type ProfileEntry } from "./lib";
import { goBack, useRoute } from "./route";

/** A new post keeps its highlight for this time. */
const FRESH_MS = 2400;

export function App() {
  const client = useClient<AppClient>();
  const connected = useConnectedWallet(client);
  const wallet = connected ? address(connected.account.address) : null;
  const { data, loading, error, refresh, byAddress, mine, pending } = useEchamberData(
    client.rpc,
    wallet,
  );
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

  let content: ReactNode;
  switch (route.kind) {
    case "feed":
    case "bag":
    case "missing": {
      const bag = route.kind === "bag";
      const posts = bag ? feed.filter((post) => post.owner === wallet) : feed;
      content = (
        <>
          {!wallet && <Intro client={client} />}
          {pending.map((profile) => (
            <PendingMove key={profile.address} profile={profile} tx={tx} />
          ))}
          {wallet && data && !mine && pending.length === 0 && (
            <section className="slab setup">
              <h2 className="setup-title">Pick a name. Then post.</h2>
              <p className="hint">
                Your profile keeps your name, your posts, and the royalties when someone resells
                them.
              </p>
              <ProfileForm tx={tx} />
            </section>
          )}
          {mine && (
            <div className="slab">
              <Compose
                profile={mine}
                maxBytes={maxBytes}
                replyTo={null}
                tx={tx}
                onPosted={setFresh}
              />
            </div>
          )}

          <nav className="tabs" aria-label="Lists">
            <a href="#/" aria-current={bag ? undefined : "page"}>
              Everyone
            </a>
            {wallet && (
              <a href="#/bag" aria-current={bag ? "page" : undefined}>
                Your bag
              </a>
            )}
            <button
              type="button"
              className={loading ? "icon-button spinning" : "icon-button"}
              aria-label="Refresh"
              disabled={loading}
              onClick={reload}
            >
              <RefreshIcon />
            </button>
          </nav>

          {error && <FeedError error={error} onRetry={reload} />}
          {!data && !error && <Skeleton />}
          {data && bag && !wallet && (
            <p className="slab notice">Connect a wallet to see the posts that it holds.</p>
          )}
          {data && posts.length === 0 && (!bag || wallet) && (
            <p className="slab notice">
              {bag
                ? "Your bag is empty. Posts that this wallet holds show up here."
                : "Nothing on-chain yet. Write the first post."}
            </p>
          )}
          {posts.length > 0 && (
            <div className="slab list">{posts.map((post) => renderPost(post))}</div>
          )}
        </>
      );
      break;
    }

    case "post":
      content = (
        <Thread
          key={route.address}
          focus={route.address}
          known={postsByAddress}
          feed={feed}
          loaded={data !== null}
          renderPost={renderPost}
          reply={
            mine ? (
              <div className="slab">
                <Compose
                  profile={mine}
                  maxBytes={maxBytes}
                  replyTo={route.address}
                  tx={tx}
                  onPosted={setFresh}
                />
              </div>
            ) : (
              <p className="slab notice">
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
          {data && !profile && <p className="slab notice">No profile lives at this address.</p>}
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
    <>
      <TopBar client={client} profile={mine} />
      <main className="page">{content}</main>
      <Toast status={tx.status} onDismiss={tx.dismiss} />
    </>
  );
}

/** The first thing a visitor without a wallet sees. */
function Intro({ client }: { client: AppClient }) {
  return (
    <section className="intro">
      <h1 className="intro-title">Every post is an NFT.</h1>
      <p className="intro-text">
        The text lives on Solana, not on a server. Hold it, sell it, or burn it. Nobody can edit it.
      </p>
      <WalletReadyGate client={client} fallback={null}>
        <WalletButton client={client} profile={null} />
      </WalletReadyGate>
    </section>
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
    <section className="slab banner">
      <p>
        <strong>{profile.data.displayName || shortAddress(profile.address)}</strong> wants to move
        to this wallet. Accept to take control of the profile, its posts, and its earnings.
      </p>
      <button
        type="button"
        className="button primary"
        disabled={tx.pending}
        onClick={() =>
          void tx.run({ pending: "Accepting…", done: "The profile is yours now." }, (client) =>
            acceptProfileAuthority(client, profile.address),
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
    <div className="slab notice error">
      <p>
        Could not read from the RPC at <strong>{rpcUrl}</strong>. Try again, or change the RPC in
        the settings.
      </p>
      <p className="hint">{error}</p>
      <div className="row">
        <button type="button" className="button ghost" onClick={onRetry}>
          Try again
        </button>
      </div>
    </div>
  );
}

function BackButton() {
  return (
    <div className="backbar">
      <button type="button" className="button ghost back" onClick={goBack}>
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
  renderPost: (post: Post, variant?: PostVariant, showContext?: boolean) => ReactNode;
  reply: ReactNode;
};

function Thread({ focus, known, feed, loaded, renderPost, reply }: ThreadProps) {
  const client = useClient<AppClient>();
  // Wait for the feed. Most posts are in it, so the thread does not load them again.
  const thread = useThread(client.rpc, loaded ? focus : null, known);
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
        <p className="slab notice">This post does not exist. Maybe its holder burned it.</p>
      )}
      {thread.failed && !thread.focused && (
        <p className="slab notice error">Could not load this post from the RPC.</p>
      )}
      {thread.focused && (
        <>
          <div className="slab list thread">
            {thread.parents.map((post) => renderPost(post, "parent", false))}
            {renderPost(thread.focused, "focus", thread.parents.length === 0)}
          </div>
          {reply}
          {replies.length > 0 && (
            <>
              <h2 className="section-title">
                {replies.length} {replies.length === 1 ? "reply" : "replies"}
              </h2>
              <div className="slab list">
                {replies.map((post) => renderPost(post, "feed", false))}
              </div>
            </>
          )}
          <p className="hint center">
            The app finds replies among the newest posts of each author.
          </p>
        </>
      )}
    </>
  );
}
