// The about section: what echamber is (a permanent ledger, not a social network), why posts cost
// money, the open-source interface model, how to try it, and the next steps.
// Each part is a separate page with its own link. A sidebar lists the pages.
// Keep each claim true for the program as deployed. The pages name the exceptions (burns, upgrades).
import { useEffect, useRef, type ReactNode } from "react";
import { rpcUrl } from "../client";
import { explorerAddressUrl } from "../explorer";
import { ECHAMBER_PROGRAM_ADDRESS, type Config } from "../generated";
import { shortAddress } from "../lib";
import { ABOUT_PAGES, aboutHref, type AboutPage } from "../route";
import { estimatePostCost, formatCost, NETWORK, SOURCE_URL } from "../ui";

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
  "try-it": "Try it",
  "next-steps": "Next steps",
};

export function About({ page, config, connected, hasProfile }: AboutProps) {
  return (
    <div className="about">
      <AboutNav page={page} />
      <article className="about-page">
        {page === "overview" && <Overview config={config} />}
        {page === "try-it" && <TryIt config={config} />}
        {page === "next-steps" && <NextSteps />}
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
    <nav className="about-nav" aria-label="About echamber">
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
          echamber is <strong>not a social network</strong>. It is a public ledger on Solana that
          keeps every post forever. Each post is an NFT with the text inside. Nobody can edit it or
          take it down.
        </p>
      </header>
      <h2 className="section-title">A ledger, not a feed</h2>
      <p className="about-copy">
        A social network wants fast, free posts, so that you post more. echamber wants the opposite.
        Each post costs SOL{cost !== null && <>, about {formatCost(cost)} for a short one</>}. That
        is the price of a permanent record: the chain keeps your words forever. The price also makes
        you think before you write.
      </p>
      <h2 className="section-title">What “permanent” means</h2>
      <Fact title="No edits.">
        Nobody can change a post. Not the author, not us, not the program.
      </Fact>
      <Fact title="Only burns.">
        The holder can burn a post. The transaction that created it, with the text, stays in the
        Solana history.
      </Fact>
      <p className="about-warning">
        Think before you post. Every post is public, and your wallet address links to it.
      </p>
      <h2 className="section-title">Open source</h2>
      <p className="about-copy">
        This website is not the source of truth. The posts and the rules live in the echamber
        program on Solana. This website only reads that program and sends transactions to it.
      </p>
      <p className="about-copy">
        Anyone can build a different website, app, or bot for the same posts. A new interface does
        not change the program or the posts. If this website goes offline, the ledger stays.
      </p>
      <div className="row about-copy-row">
        <a className="button primary" href={SOURCE_URL} target="_blank" rel="noreferrer">
          Read the code
        </a>
        <span className="hint">Apache-2.0. Fork it, or build your own interface.</span>
      </div>
      <h2 className="section-title">Check it yourself</h2>
      <CheckIt config={config} />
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
        <Step title="Connect a wallet.">Your wallet is your account. No email, no password.</Step>
        <Step title="Pick a name.">You can edit your name and bio. You cannot edit posts.</Step>
        <Step title="Post.">
          Up to {config?.maxPostLen ?? 500} bytes.
          {cost !== null && <> A short post costs about {formatCost(cost)} in network fees.</>}
        </Step>
        <Step title="Own it.">
          The post is an NFT in your wallet. Hold it, send it, or sell it.
        </Step>
        <Step title="Earn.">
          Each resale pays {royalty ? `a ${royalty}` : "a"} royalty to the author.
        </Step>
      </ol>
    </>
  );
}

function NextSteps() {
  return (
    <>
      <PageTitle>Next steps</PageTitle>
      <dl className="ledger">
        <Row term="Paid likes">A like sends SOL to the author and the holder of the post.</Row>
        <Row term="Full threads">An indexer that finds every reply and loads the feed faster.</Row>
        <Row term="Wallet previews">Posts show as images in wallets and marketplaces.</Row>
        <Row term="Locked program">
          The upgrade key moves to a multisig. Then the program becomes immutable.
        </Row>
        {NETWORK !== "mainnet" && <Row term="Mainnet">echamber runs on {NETWORK} now.</Row>}
      </dl>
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
          <AddressLink address={ECHAMBER_PROGRAM_ADDRESS} />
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

function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="about-page-title">{children}</h1>;
}

function Fact({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="fact">
      <h3 className="fact-title">{title}</h3>
      <p>{children}</p>
    </div>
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
