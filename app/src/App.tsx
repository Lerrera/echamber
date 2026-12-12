import { useEffect, useMemo, useState, type ReactNode } from "react";
import { address, type Address } from "@solana/kit";
import { useConnectedWallet } from "@solana/kit-plugin-wallet/react";
import { useClient } from "@solana/react";
import type { AppClient } from "./client";
import { CHAIN } from "./config";
import { Compose } from "./components/Compose";
import { EmptyState, PostSkeleton } from "./components/Feedback";
import { BackIcon, LogoMark, RefreshIcon } from "./components/icons";
import { PostCard, type PostVariant } from "./components/PostCard";
import { ProfilePanel } from "./components/ProfilePanel";
import { ProfileView } from "./components/ProfileView";
import { About, Settings } from "./components/Settings";
import { ThreadView } from "./components/ThreadView";
import { Toast } from "./components/Toast";
import { WalletBar } from "./components/WalletBar";
import { useEchamberData, useNow, useTransaction } from "./hooks";
import { shortAddress, type Post } from "./lib";
import { goBack, hrefFor, navigate, useRoute, type FeedTab } from "./route";

const TAB_LABELS: Record<FeedTab, string> = {
  all: "All posts",
  mine: "My posts",
  owned: "Owned by me",
};

const EMPTY_TEXT: Record<FeedTab, string> = {
  all: "No posts yet. Write the first one.",
  mine: "You have not posted yet.",
  owned: "This wallet does not own any posts.",
};

/** "solana:devnet" gives "devnet". */
const NETWORK = CHAIN.replace(/^solana:/, "");

export function App() {
  const client = useClient<AppClient>();
  const connected = useConnectedWallet(client);
  const wallet = connected ? address(connected.account.address) : null;
  const { data, loading, error, refresh, byAddress, mine, pending } = useEchamberData(
    client.rpc,
    wallet,
  );
  const tx = useTransaction(refresh);
  const route = useRoute();
  const now = useNow();
  /** The post that the user wants to reply to. The reply box takes the focus once. */
  const [replyIntent, setReplyIntent] = useState<Address | null>(null);

  const feed = useMemo(() => data?.feed ?? [], [data]);
  const postsByAddress = useMemo(() => new Map(feed.map((post) => [post.address, post])), [feed]);
  const replyCounts = useMemo(() => {
    const counts = new Map<Address, number>();
    for (const post of feed) {
      if (post.parent) counts.set(post.parent, (counts.get(post.parent) ?? 0) + 1);
    }
    return counts;
  }, [feed]);

  const nameOf = (profile: Address) =>
    byAddress.get(profile)?.data.displayName || shortAddress(profile);

  /** Returns the display name of the author of a post, if the app knows the post. */
  const authorOf = (post: Address | null): string | null => {
    const known = post ? postsByAddress.get(post) : undefined;
    return known ? nameOf(known.authorProfile) : null;
  };

  const reply = (post: Address) => {
    setReplyIntent(post);
    navigate({ kind: "post", address: post });
  };

  const renderPost = (post: Post, variant: PostVariant = "feed", showReplyContext = true) => (
    <PostCard
      key={post.address}
      post={post}
      author={byAddress.get(post.authorProfile)}
      wallet={wallet}
      now={now}
      replyCount={replyCounts.get(post.address) ?? 0}
      parentName={authorOf(post.parent)}
      variant={variant}
      showReplyContext={showReplyContext}
      onReply={reply}
      tx={tx}
    />
  );

  const maxBytes = data?.config.maxPostLen ?? 500;
  const tabs: FeedTab[] = ["all"];
  if (mine) tabs.push("mine");
  if (wallet) tabs.push("owned");
  const tab = route.kind === "feed" ? route.tab : "all";

  const tabPosts = useMemo((): Post[] => {
    if (tab === "mine") return mine ? feed.filter((post) => post.authorProfile === mine.address) : [];
    if (tab === "owned") return wallet ? feed.filter((post) => post.owner === wallet) : [];
    return feed;
  }, [feed, tab, mine, wallet]);

  // The title of the page in the bar above the list, and in the browser tab.
  let title = "";
  let content: ReactNode;
  switch (route.kind) {
    case "feed":
      content = (
        <>
          {mine && (
            <Compose
              profile={mine.address}
              name={mine.data.displayName}
              maxBytes={maxBytes}
              replyTo={null}
              tx={tx}
            />
          )}
          {!data && !error && <PostSkeleton />}
          {data && !tabs.includes(tab) && (
            <EmptyState>Connect a wallet to see this list.</EmptyState>
          )}
          {data && tabs.includes(tab) && tabPosts.length === 0 && (
            <EmptyState>{EMPTY_TEXT[tab]}</EmptyState>
          )}
          {tabs.includes(tab) && tabPosts.map((post) => renderPost(post))}
        </>
      );
      break;

    case "post": {
      const focus = route.address;
      title = postsByAddress.has(focus) ? `Post by ${authorOf(focus)}` : "Post";
      content = (
        <ThreadView
          key={focus}
          focus={focus}
          rpc={client.rpc}
          known={postsByAddress}
          ready={data !== null}
          replies={feed.filter((post) => post.parent === focus).reverse()}
          renderPost={renderPost}
          replyBox={(focused) =>
            mine ? (
              <Compose
                key={`reply-${focused.address}`}
                profile={mine.address}
                name={mine.data.displayName}
                maxBytes={maxBytes}
                replyTo={focused.address}
                replyToName={nameOf(focused.authorProfile)}
                autoFocus={replyIntent === focused.address}
                onFocused={() => setReplyIntent(null)}
                tx={tx}
              />
            ) : (
              <p className="reply-hint muted small">
                {wallet ? "Create a profile to reply." : "Connect a wallet to reply."}
              </p>
            )
          }
        />
      );
      break;
    }

    case "profile": {
      const profile = byAddress.get(route.address);
      title = profile ? profile.data.displayName : "Profile";
      content = (
        <ProfileView
          key={route.address}
          address={route.address}
          profile={profile}
          ready={data !== null}
          isMine={mine?.address === route.address}
          feedPosts={feed.filter((post) => post.authorProfile === route.address)}
          rpc={client.rpc}
          tx={tx}
          refreshKey={data}
          renderPost={renderPost}
        />
      );
      break;
    }

    case "missing":
      title = "Not found";
      content = (
        <EmptyState action={<a className="button secondary" href="#/">Go to the feed</a>}>
          This page does not exist.
        </EmptyState>
      );
      break;
  }

  useEffect(() => {
    document.title = title ? `${title} · echamber` : "echamber";
  }, [title]);

  const viewingOwnProfile = route.kind === "profile" && mine?.address === route.address;
  // The profile card asks the user to act: connect, create a profile, or accept a profile.
  const needsAction = !wallet || (data !== null && (!mine || pending.length > 0));
  // On small screens, the sidebar shows above the feed only if the user must act.
  const sidebarClass = [
    "sidebar",
    needsAction ? "needs-action" : "settled",
    route.kind === "feed" ? "on-feed" : "",
  ].join(" ");

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <a
            className="brand"
            href="#/"
            onClick={() => {
              if (route.kind === "feed" && route.tab === "all")
                window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <LogoMark />
            <span>echamber</span>
          </a>
          <div className="topbar-right">
            <span className={`network ${NETWORK}`} title={`Network: ${CHAIN}`}>
              <span className="dot" /> {NETWORK}
            </span>
            <WalletBar client={client} profile={mine?.address} />
          </div>
        </div>
      </header>

      <main className="columns">
        <section className="feed" aria-label={title || "Feed"}>
          <nav className="feed-bar">
            {route.kind === "feed" ? (
              <div className="tabs" role="tablist" aria-label="Lists">
                {tabs.map((value) => (
                  <a
                    role="tab"
                    key={value}
                    href={hrefFor({ kind: "feed", tab: value })}
                    aria-selected={tab === value}
                    className={tab === value ? "tab active" : "tab"}
                  >
                    {TAB_LABELS[value]}
                  </a>
                ))}
              </div>
            ) : (
              <div className="page-title">
                <button type="button" className="icon-button" aria-label="Back" onClick={goBack}>
                  <BackIcon />
                </button>
                <strong>{title}</strong>
              </div>
            )}
            <button
              type="button"
              className={loading ? "icon-button spinning" : "icon-button"}
              aria-label="Refresh"
              title="Refresh"
              disabled={loading}
              onClick={refresh}
            >
              <RefreshIcon />
            </button>
          </nav>

          {error && (
            <div className="banner error" role="alert">
              <strong>Cannot load the feed.</strong> {error}
            </div>
          )}

          <div className="timeline">{content}</div>
        </section>

        <aside className={sidebarClass}>
          {!(viewingOwnProfile && pending.length === 0) && (
            <ProfilePanel
              wallet={wallet}
              mine={mine}
              pending={pending}
              loaded={data !== null}
              rpc={client.rpc}
              tx={tx}
              refreshKey={data}
            />
          )}
          <About config={data?.config ?? null} />
          <Settings />
        </aside>
      </main>

      <Toast tx={tx} />
    </div>
  );
}
