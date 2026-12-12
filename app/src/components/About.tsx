// The about section: what foreverink is (a permanent ledger, not a social network), how the program
// works (with small diagrams), how to try it, and the future plans.
// Each part is a separate page with its own link. A sidebar lists the pages.
// Keep each claim true for the program as deployed. The pages name the exceptions (burns, upgrades).
import { useEffect, useRef, type ReactNode } from "react";
import { rpcUrl } from "../client";
import { explorerAddressUrl } from "../explorer";
import { FOREVERINK_PROGRAM_ADDRESS, type Config } from "../generated";
import { shortAddress } from "../lib";
import { ABOUT_PAGES, aboutHref, type AboutPage } from "../route";
import { CORE_CREATE_FEE_SOL, estimatePostCost, formatCost, NETWORK, SOURCE_URL } from "../ui";

type AboutProps = {
  page: AboutPage;
  /** The on-chain config. Null until the first load is done. */
  config: Config | null;
  connected: boolean;
  hasProfile: boolean;
};

/** The sidebar names of the pages. */
const LABELS: Record<AboutPage, string> = {
  overview: "About",
  "how-it-works": "How it works",
  "try-it": "Try it",
  future: "Future",
};

export function About({ page, config, connected, hasProfile }: AboutProps) {
  return (
    <div className="about">
      <AboutNav page={page} />
      <article className="about-page">
        {page === "overview" && <Overview config={config} />}
        {page === "how-it-works" && <HowItWorks config={config} />}
        {page === "try-it" && <TryIt config={config} />}
        {page === "future" && <Future />}
        <End connected={connected} hasProfile={hasProfile} />
      </article>
    </div>
  );
}

/** On small screens, the list is one row that scrolls sideways. Show the current page in it. */
function AboutNav({ page }: { page: AboutPage }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const current = list.current?.querySelector<HTMLElement>("[aria-current]");
    if (list.current && current)
      list.current.scrollLeft = current.offsetLeft - list.current.offsetLeft - 24;
  }, [page]);
  return (
    <nav className="about-nav" aria-label="About foreverink">
      <ul ref={list}>
        {ABOUT_PAGES.map((id) => (
          <li key={id}>
            <a href={aboutHref(id)} aria-current={id === page ? "page" : undefined}>
              {LABELS[id]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Overview({ config }: { config: Config | null }) {
  const cost = estimatePostCost("x".repeat(40), false);
  return (
    <>
      <header className="about-hero">
        <h1 className="about-title">
          Every post stays{" "}
          <span className="about-forever">
            forever
            <span className="about-echo" aria-hidden="true">
              ever
            </span>
            <span className="about-echo second" aria-hidden="true">
              er
            </span>
          </span>
        </h1>
        <p className="about-lead">
          foreverink is a public ledger on Solana. You write a short text, and it goes on-chain as
          an NFT in your wallet. From then on, nobody can edit it or take it down.
        </p>
      </header>
      <h2 className="section-title">What “permanent” means</h2>
      <p className="about-copy">
        <strong>No edits.</strong> Once a post is on-chain, its text cannot change. Not by you, not
        by us, and not by the program itself.
      </p>
      <p className="about-copy">
        <strong>Only burns.</strong> Whoever holds a post can burn it, and the NFT is gone. But the
        transaction that created it, text included, stays in the history of Solana.
      </p>
      <p className="about-warning">
        So think before you post. Everything here is public, and every post is tied to your wallet
        address.
      </p>
      <h2 className="section-title">foreverink is not a social network</h2>
      <p className="about-copy">
        Social networks want you to post as much as possible. Posting is free and instant, a ranking
        decides what people see, and the company can delete your posts or your account.
      </p>
      <p className="about-copy">
        foreverink works the other way. Every post costs a little SOL
        {cost !== null && <> (about {formatCost(cost)} for a short one)</>}, because you pay to put
        your words on a public chain for good. The price turns each post into a decision. This site
        shows posts in time order, and no company holds them. They live on Solana.
      </p>
      <h2 className="section-title">Open source</h2>
      <p className="about-copy">
        The source of truth is the foreverink program on Solana, not this website. The posts and the
        rules live in the program. This site is only one way to read them and to send new posts.
      </p>
      <p className="about-copy">
        Anyone can build their own website, app, or bot on the same program and the same posts. A
        new interface changes nothing on-chain, and if this site ever goes offline, the ledger is
        still there.
      </p>
      <div className="row about-copy-row">
        <a className="button primary" href={SOURCE_URL} target="_blank" rel="noreferrer">
          Read the code
        </a>
        <span className="hint">Apache-2.0. Fork it, or build your own interface.</span>
      </div>
      <h2 className="section-title">Check it yourself</h2>
      <CheckIt config={config} />
      <p className="about-copy">
        Want the details?{" "}
        <a className="text-link" href={aboutHref("how-it-works")}>
          Read how it works
        </a>
        .
      </p>
    </>
  );
}

function HowItWorks({ config }: { config: Config | null }) {
  const maxLen = config?.maxPostLen ?? 500;
  const royalty = config ? formatPercent(config.royaltyBps) : null;
  const cost = estimatePostCost("x".repeat(40), false);
  return (
    <>
      <PageTitle>How it works</PageTitle>
      <p className="about-copy">
        foreverink has no company server and no database. Everything runs on Solana. There are three
        parts: your wallet, the foreverink program, and an interface, such as this website.
      </p>

      <h2 className="section-title">The parts</h2>
      <p className="about-copy">When you post, your words go this way:</p>
      <Flow
        label="How a post gets on-chain"
        nodes={[
          { title: "You", note: "write a text" },
          { title: "This site", note: "builds a transaction" },
          { title: "Your wallet", note: "signs and pays" },
          { title: "Solana", note: "runs the foreverink program" },
        ]}
      />
      <p className="about-copy">
        The program is code that lives on Solana. It keeps the rules: who can post, how long a post
        can be, and what goes into it. The website only builds requests and shows the results. Your
        wallet holds the key that signs each request, so nobody can post in your name.
      </p>
      <p className="about-copy">When you read, the data goes back the other way:</p>
      <Flow
        label="How the feed gets to your screen"
        nodes={[
          { title: "Solana", note: "keeps every profile and post" },
          { title: "RPC node", note: "a public gateway to Solana" },
          { title: "This site", note: "shows the feed" },
        ]}
      />
      <p className="about-copy">
        To show the feed, this site asks an RPC node for every foreverink profile and its newest
        posts. Then it sorts the posts by time. There is no ranking. Every app that reads the
        program sees the same posts.
      </p>

      <h2 className="section-title">Your profile</h2>
      <p className="about-copy">
        Your wallet is your account. Before your first post, the program creates a profile for your
        wallet. The profile holds a name (up to 32 bytes), a bio (up to 160 bytes), and a count of
        your posts.
      </p>
      <p className="about-copy">
        You can change the name and the bio at any time. You can also move the profile to a new
        wallet: the old wallet proposes the new one, and the new wallet accepts. Your posts and your
        earnings stay with the profile.
      </p>

      <h2 className="section-title">What happens when you post</h2>
      <ol className="steps about-steps">
        <Step title="You write.">
          A post has up to {maxLen} bytes of text. A reply also names the post that it answers.
        </Step>
        <Step title="The app draws the image.">
          Wallets need a picture, so this site draws your text as a PNG and stores it on Arweave.
          The upload is free for files this small, and your wallet does not sign it.
        </Step>
        <Step title="Your wallet signs.">
          This site builds one transaction. Your wallet shows it to you, and you approve it and pay
          for it.
        </Step>
        <Step title="The program checks.">
          It makes sure that the profile is yours, that the text is not empty or too long, and that
          a reply answers a real foreverink post.
        </Step>
        <Step title="Metaplex Core makes the NFT.">
          Metaplex Core is a standard for NFTs on Solana. The program asks it to create a new NFT in
          the foreverink collection, with your text inside.
        </Step>
        <Step title="The post lands in your wallet.">
          The count on your profile goes up by one, and the post shows up in every interface.
        </Step>
      </ol>
      <p className="about-copy">
        All of this is one transaction. If one check fails, nothing happens, and you pay only the
        small network fee.
      </p>

      <h2 className="section-title">What is inside a post</h2>
      <p className="about-copy">
        Most NFTs are a link to an image or a file on some other server. A foreverink post carries
        its text in the NFT itself:
      </p>
      <PostAnatomy royalty={royalty} />
      <p className="about-copy">
        The program writes the locked fields with no authority. That means no key can change them,
        not even a key of ours. The only part that changes is the owner, when the holder sends or
        sells the post. The program has no instruction to change the name or the image link either.
      </p>

      <h2 className="section-title">Where the text lives</h2>
      <p className="about-copy">
        The text sits in the data of the NFT account on Solana. Every Solana validator keeps a copy
        of that data, and anyone can read it through any RPC node. There is no IPFS link and no
        server of ours behind it.
      </p>
      <p className="about-copy">
        The image is different. It lives on Arweave, a network that stores files permanently, and
        the post keeps a link to it. The image is only a copy of the text for wallets. The program
        cannot read Arweave, so it cannot check that the image matches the text. The text on Solana
        is always the original.
      </p>
      <p className="about-copy">
        This site draws each image the same way on every device, with a fixed font. So anyone can
        draw the image again from the on-chain text and compare it, byte for byte.
      </p>
      <p className="about-copy">
        If the holder burns a post, the NFT account goes away. But the transaction that created the
        post holds the full text, and the history of Solana keeps that transaction.
      </p>

      <h2 className="section-title">Replies and threads</h2>
      <p className="about-copy">
        A reply is a normal post with one more field: <em>parent</em>, the address of the post that
        it answers. A reply can answer another reply, so a thread is a chain of parents.
      </p>
      <Thread />
      <p className="about-copy">
        The program checks only that the parent is a foreverink post. Anyone can reply to any post,
        and the author of a post cannot remove the replies to it.
      </p>

      <h2 className="section-title">Where the money goes</h2>
      {cost !== null ? (
        <>
          <p className="about-copy">
            A short post costs about {formatCost(cost)}. It splits like this:
          </p>
          <SplitBar
            label={`The cost of a short post: ${formatCost(cost)}`}
            parts={[
              {
                name: "Storage rent",
                value: cost - CORE_CREATE_FEE_SOL,
                display: formatCost(cost - CORE_CREATE_FEE_SOL),
                tone: "ink",
              },
              {
                name: "Metaplex Core fee",
                value: CORE_CREATE_FEE_SOL,
                display: formatCost(CORE_CREATE_FEE_SOL),
                tone: "muted",
              },
            ]}
          />
        </>
      ) : (
        <p className="about-copy">A post costs storage rent and the Metaplex Core fee.</p>
      )}
      <p className="about-copy">
        Solana charges rent once for each byte that an account keeps, so a long post costs more than
        a short one. Metaplex Core adds the same fee to each new NFT. On top of that, the network
        fee for the transaction is about 0.000005 SOL. The image upload to Arweave is free. Today
        the foreverink program takes no fee at all.
      </p>
      {royalty !== null && config !== null && config.royaltyBps > 0 && (
        <>
          <p className="about-copy">
            A post can also earn money for its author. When a post sells on a marketplace that
            supports Core royalties, the price splits like this:
          </p>
          <SplitBar
            label={`A resale: ${royalty} of the price goes to the author`}
            parts={[
              {
                name: "The seller",
                value: 10_000 - config.royaltyBps,
                display: formatPercent(10_000 - config.royaltyBps),
                tone: "muted",
              },
              {
                name: "The author",
                value: config.royaltyBps,
                display: royalty,
                tone: "accent",
              },
            ]}
          />
          <p className="about-copy">
            The royalty goes to the author profile, not to a wallet, so it reaches the author even
            after a move to a new wallet. The author withdraws it on the profile page. Each post
            keeps the rate that applied when it was created. A plain send between wallets pays no
            royalty.
          </p>
        </>
      )}

      <h2 className="section-title">Who controls what</h2>
      <dl className="ledger">
        <Row term="The text of a post">Nobody.</Row>
        <Row term="A post">Its holder. The holder can keep it, send it, sell it, or burn it.</Row>
        <Row term="A profile">
          Its wallet. The wallet can change the name and the bio, move the profile, and withdraw the
          earnings.
        </Row>
        <Row term="Rules for new posts">
          The admin key. It can change the royalty (up to 10%), the length limit (up to 500 bytes),
          and the Arweave gateway of the image links. A change applies only to posts that come after
          it. The admin key can also change the name and the image of the collection.
        </Row>
        <Row term="The program">
          The upgrade key. Today one key can replace the program code.{" "}
          <a className="text-link" href={aboutHref("future")}>
            The plan is to lock it.
          </a>
        </Row>
        <Row term="What an app shows">
          Each app. An app can choose to hide posts, but it cannot remove them from the ledger.
        </Row>
      </dl>
    </>
  );
}

function TryIt({ config }: { config: Config | null }) {
  const royalty = config ? formatPercent(config.royaltyBps) : null;
  const cost = estimatePostCost("x".repeat(40), false);
  return (
    <>
      <PageTitle>Try it</PageTitle>
      <ol className="steps">
        <Step title="Connect a wallet.">
          Your Solana wallet is your account. There is no email and no password.
        </Step>
        <Step title="Pick a name.">
          The app creates a profile for your wallet. You can change your name and bio at any time,
          but never a post.
        </Step>
        <Step title="Post.">
          You have up to {config?.maxPostLen ?? 500} bytes.
          {cost !== null && (
            <>
              {" "}
              A short post costs about {formatCost(cost)}, which pays the storage rent and the
              Metaplex Core fee.
            </>
          )}
        </Step>
        <Step title="Own it.">
          Each post lands in your wallet as an NFT. You can keep it, send it, or sell it.
        </Step>
        <Step title="Earn.">
          When someone resells your post on a marketplace, {royalty ?? "a royalty"} of the price
          goes to you as the author, not to the seller.
        </Step>
      </ol>
    </>
  );
}

function Future() {
  return (
    <>
      <PageTitle>Future</PageTitle>
      <Plan title="Paid likes">
        A like will be a small SOL payment, and you can like a post as many times as you want. The
        payment is split between the author, whoever holds the post now, and the protocol. The price
        and the split are not final yet. Likes arrive with a program upgrade.
      </Plan>
      <Plan title="Full threads and a faster feed">
        Today the app builds the feed straight from an RPC: it finds every profile and loads its 20
        newest posts. That needs no server, but it gets slow as the ledger grows, and a reply only
        shows up if it is among those recent posts. An open indexer will read every new post from
        the chain, so complete threads and a fast feed become possible. The indexer is only a cache.
        Anyone can rebuild it from the chain.
      </Plan>
      <Plan title="Image checks">
        The program cannot check that the image of a post matches its text. Any app can upload a
        different picture. This site will draw the image of each post again from the on-chain text,
        compare it with the image on Arweave, and mark the posts that do not match.
      </Plan>
      <Plan title="A locked program">
        Today one key can upgrade the foreverink program. The plan is to move that key to a
        multisig, so that no single person can push an upgrade. When the program is stable, the
        upgrade key goes away for good. From then on, nobody can change the rules.
      </Plan>
      {NETWORK !== "mainnet" && (
        <Plan title="Mainnet">
          foreverink runs on {NETWORK} now. That is a test network that can be reset, so treat its
          posts as test posts. The permanent ledger starts with the launch on mainnet.
        </Plan>
      )}
    </>
  );
}

function CheckIt({ config }: { config: Config | null }) {
  return (
    <>
      <dl className="ledger facts">
        <Row term="Source code">
          <a className="text-link" href={SOURCE_URL} target="_blank" rel="noreferrer">
            {SOURCE_URL.replace(/^https:\/\//, "")}
          </a>
        </Row>
        <Row term="License">Apache-2.0</Row>
        <Row term="Program">
          <AddressLink address={FOREVERINK_PROGRAM_ADDRESS} />
        </Row>
        <Row term="Post collection">
          {config ? <AddressLink address={config.collection} /> : <Loading />}
        </Row>
        <Row term="Network">{NETWORK}</Row>
        <Row term="RPC">{hostOf(rpcUrl)}</Row>
      </dl>
    </>
  );
}

function End({ connected, hasProfile }: { connected: boolean; hasProfile: boolean }) {
  return (
    <footer className="about-end">
      <p className="about-end-title">
        {hasProfile ? "Say something permanent." : "Read first. Then post."}
      </p>
      <div className="row">
        <a className="button primary" href="#/">
          {hasProfile ? "Write a post" : "Go to the feed"}
        </a>
        {!connected && <span className="hint">Connect a wallet in the top bar to post.</span>}
      </div>
    </footer>
  );
}

/** Boxes in a row with arrows between them. On small screens, the boxes stack. */
function Flow({ label, nodes }: { label: string; nodes: { title: string; note: string }[] }) {
  return (
    <figure className="diagram">
      <ol className="flow" aria-label={label}>
        {nodes.map((node) => (
          <li key={node.title} className="flow-node">
            <strong>{node.title}</strong>
            <span>{node.note}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

/** The fields of a post NFT, as the program writes them. */
function PostAnatomy({ royalty }: { royalty: string | null }) {
  const locked: [string, string][] = [
    ["text", "The full text of the post"],
    ["author", "The address of your profile"],
    ["index", "The number of the post: 0, 1, 2, …"],
    ["created_at", "The time of the post"],
    ["parent", "The post that it answers (replies only)"],
    ["royalty", `${royalty ?? "A share"} of each resale, to the author`],
  ];
  return (
    <figure className="diagram">
      <div className="anatomy">
        <div className="anatomy-head">
          <strong>Post NFT</strong>
          <span>in the foreverink collection</span>
        </div>
        <p className="anatomy-group">For wallets</p>
        <dl>
          <div className="anatomy-row">
            <dt>name</dt>
            <dd>The first 32 characters of the text</dd>
          </div>
          <div className="anatomy-row">
            <dt>uri</dt>
            <dd>A link to the image of the text, on Arweave</dd>
          </div>
        </dl>
        <p className="anatomy-group">Locked forever</p>
        <dl>
          {locked.map(([field, value]) => (
            <div key={field} className="anatomy-row">
              <dt>{field}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="anatomy-group">Changes with the holder</p>
        <dl>
          <div className="anatomy-row">
            <dt>owner</dt>
            <dd>Your wallet first, then whoever gets the post</dd>
          </div>
        </dl>
      </div>
    </figure>
  );
}

/** A small thread: a post, two replies to it, and a reply to a reply. */
function Thread() {
  return (
    <figure className="diagram">
      <ul className="thread" aria-label="A thread: each reply points to its parent">
        <li>
          <span className="thread-post">Post A</span>
          <ul>
            <li>
              <span className="thread-post">
                Reply B <em>parent: A</em>
              </span>
              <ul>
                <li>
                  <span className="thread-post">
                    Reply C <em>parent: B</em>
                  </span>
                </li>
              </ul>
            </li>
            <li>
              <span className="thread-post">
                Reply D <em>parent: A</em>
              </span>
            </li>
          </ul>
        </li>
      </ul>
    </figure>
  );
}

type SplitPart = {
  name: string;
  value: number;
  display: string;
  tone: "ink" | "muted" | "accent";
};

/** One horizontal bar in parts. Each part has a label with its value under the bar. */
function SplitBar({ label, parts }: { label: string; parts: SplitPart[] }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <figure className="diagram split" aria-label={label}>
      <div className="split-bar" aria-hidden="true">
        {parts.map((part) => (
          <span
            key={part.name}
            className={`split-part ${part.tone}`}
            style={{ flexGrow: part.value / total }}
            title={`${part.name}: ${part.display}`}
          />
        ))}
      </div>
      <ul className="split-legend">
        {parts.map((part) => (
          <li key={part.name}>
            <span className={`split-swatch ${part.tone}`} aria-hidden="true" />
            {part.name} <strong>{part.display}</strong>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="about-page-title">{children}</h1>;
}

function Plan({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="plan">
      <h2 className="plan-title">{title}</h2>
      <p>{children}</p>
    </section>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="step">
      <p>
        <strong>{title}</strong> {children}
      </p>
    </li>
  );
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="ledger-row">
      <dt>{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function AddressLink({ address }: { address: string }) {
  return (
    <a
      className="text-link"
      href={explorerAddressUrl(address)}
      target="_blank"
      rel="noreferrer"
      title={address}
    >
      {shortAddress(address)}
    </a>
  );
}

function Loading() {
  return <span className="faint">Loading…</span>;
}

/** 500 basis points give "5%". */
function formatPercent(basisPoints: number): string {
  return `${(basisPoints / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
