import { useMemo, useState } from "react";
import { address, type Address } from "@solana/kit";
import { useConnectedWallet } from "@solana/kit-plugin-wallet/react";
import { useClient } from "@solana/react";
import type { AppClient } from "./client";
import { Compose } from "./components/Compose";
import { PostCard } from "./components/PostCard";
import { ProfilePanel } from "./components/ProfilePanel";
import { Settings } from "./components/Settings";
import { WalletBar } from "./components/WalletBar";
import { useEchamberData, useTransaction } from "./hooks";
import { shortAddress, type Post } from "./lib";

type Tab = "all" | "mine" | "owned";

export function App() {
  const client = useClient<AppClient>();
  const connected = useConnectedWallet(client);
  const wallet = connected ? address(connected.account.address) : null;
  const { data, loading, error, refresh, byAddress, mine, pending } = useEchamberData(
    client.rpc,
    wallet,
  );
  const tx = useTransaction(refresh);

  const [tab, setTab] = useState<Tab>("all");
  const [replyTo, setReplyTo] = useState<Address | null>(null);
  const [thread, setThread] = useState<Address | null>(null);

  const feed = data?.feed ?? [];
  const replyCounts = useMemo(() => {
    const counts = new Map<Address, number>();
    for (const post of feed) {
      if (post.parent) counts.set(post.parent, (counts.get(post.parent) ?? 0) + 1);
    }
    return counts;
  }, [feed]);

  const visible = useMemo((): Post[] => {
    if (thread) {
      const parent = feed.find((post) => post.address === thread);
      const replies = feed.filter((post) => post.parent === thread).reverse();
      return parent ? [parent, ...replies] : replies;
    }
    if (tab === "mine")
      return mine ? feed.filter((post) => post.authorProfile === mine.address) : [];
    if (tab === "owned") return wallet ? feed.filter((post) => post.owner === wallet) : [];
    return feed;
  }, [feed, tab, thread, mine, wallet]);

  return (
    <div className="layout">
      <header className="topbar">
        <h1>echamber</h1>
        <WalletBar client={client} />
      </header>

      <div className="status">
        {tx.pending && <span>Sending the transaction…</span>}
        {!tx.pending && tx.error && <span className="error">{tx.error}</span>}
        {!tx.pending && !tx.error && tx.done && <span className="success">{tx.done}</span>}
        {error && <span className="error">Cannot load data: {error}</span>}
      </div>

      <main className="columns">
        <section className="feed">
          {mine && (
            <Compose
              profile={mine.address}
              maxBytes={data?.config.maxPostLen ?? 500}
              replyTo={replyTo}
              onCancelReply={() => setReplyTo(null)}
              tx={tx}
            />
          )}

          <nav className="tabs">
            {thread ? (
              <>
                <span>
                  Thread of <span className="mono">{shortAddress(thread)}</span>
                </span>
                <button className="link" onClick={() => setThread(null)}>
                  Back to the feed
                </button>
              </>
            ) : (
              (["all", "mine", "owned"] as const).map((value) => (
                <button
                  key={value}
                  className={tab === value ? "tab active" : "tab"}
                  disabled={value !== "all" && !wallet}
                  onClick={() => setTab(value)}
                >
                  {value === "all" ? "All posts" : value === "mine" ? "My posts" : "Owned by me"}
                </button>
              ))
            )}
            <button className="link" disabled={loading} onClick={refresh}>
              {loading ? "Loading…" : "Refresh"}
            </button>
          </nav>

          {visible.length === 0 && !loading && <p className="muted">No posts yet.</p>}
          {visible.map((post) => (
            <PostCard
              key={post.address}
              post={post}
              author={byAddress.get(post.authorProfile)}
              wallet={wallet}
              replyCount={replyCounts.get(post.address) ?? 0}
              onReply={(address) => {
                setReplyTo(address);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onOpenThread={setThread}
              tx={tx}
            />
          ))}
        </section>

        <aside className="sidebar">
          <ProfilePanel
            wallet={wallet}
            mine={mine}
            pending={pending}
            rpc={client.rpc}
            tx={tx}
            refreshKey={data}
          />
          <Settings />
        </aside>
      </main>
    </div>
  );
}
