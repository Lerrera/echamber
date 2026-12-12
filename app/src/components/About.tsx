// The about section: what foreverink is (a permanent ledger, not a social network), how the program
// works (with small diagrams), how anyone can check the program code (with a live check), how to
// try it, and the plans that are in the works.
// Each part is a separate page with its own link. A sidebar lists the pages.
// Keep each claim true for the program as deployed. The pages name the exceptions (burns, upgrades).
import { useEffect, useRef, type ReactNode } from "react";
import { useClient } from "@solana/react";
import { rpcUrl, type AppClient } from "../client";
import { explorerAddressUrl } from "../explorer";
import { FOREVERINK_PROGRAM_ADDRESS, type Config } from "../generated";
import { useBuildCheck, type BuildCheck } from "../hooks";
import { otterStatusUrl } from "../lib";
import { ABOUT_PAGES, aboutHref, hrefFor, type AboutPage } from "../route";
import {
  CORE_CREATE_FEE_SOL,
  estimatePostCost,
  formatCost,
  formatFullDate,
  NETWORK,
  SOURCE_URL,
} from "../ui";

type AboutProps = {
  page: AboutPage;
  /** The on-chain config. Null until the first load is done. */
  config: Config | null;
};

/** The public faucet that gives free devnet SOL. */
const FAUCET_URL = "https://faucet.solana.com";

/** The sidebar names of the pages. */
const LABELS: Record<AboutPage, string> = {
  overview: "About",
  "how-it-works": "How it works",
  "verified-program": "Verified program",
  "try-it": "Try it",
  "in-the-works": "In the works",
};

export function About({ page, config }: AboutProps) {
  return (
    <div className="about">
      <AboutNav page={page} />
      <article className="about-page">
        {page === "overview" && <Overview config={config} />}
        {page === "how-it-works" && <HowItWorks config={config} />}
        {page === "verified-program" && <VerifiedProgram />}
        {page === "try-it" && <TryIt config={config} />}
        {page === "in-the-works" && <InTheWorks />}
        <End />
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
      <h2 className="section-title">Every post is an immutable NFT</h2>
      <p className="about-copy">
        A post is a Metaplex Core NFT. The foreverink program creates it and puts it in the wallet
        of the author, in one transaction.
      </p>
      <p className="about-copy">
        The text is inside the NFT, on Solana, with the author and the time of the post. The program
        locks these fields with no authority. No key can change them: not the author, not us, and
        not the program.
      </p>
      <p className="about-copy">
        Each NFT also has an image of its text, for wallets and marketplaces. This site draws the
        image and stores it on Arweave, a network for permanent files.
      </p>
      <p className="about-copy">
        The holder can keep a post, send it, sell it, or burn it. A burn deletes the NFT, but the
        transaction that created it keeps the text in the history of Solana.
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
        your words on a public chain forever and that is not free (fees). The price turns each post
        into a decision. This site shows posts in time order, and no company holds them.
        They live on Solana.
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
      <p className="about-copy">
        The program also keeps its IDL on-chain. The IDL describes each instruction and account of
        the program, so tools such as Solana Explorer can read posts and call the program without
        this site.
      </p>
      <p className="about-copy">
        And the program on Solana is a verified build of this code.{" "}
        <a className="text-link" href={aboutHref("verified-program")}>
          See how anyone can check that
        </a>
        .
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
  const gateway = config?.uriPrefix ? hostOf(config.uriPrefix) : null;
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
          { title: "This site", note: "draws the image and builds a transaction" },
          { title: "Your wallet", note: "signs and pays" },
          { title: "Solana", note: "runs the foreverink program" },
        ]}
      />
      <p className="about-copy">
        The program is code that lives on Solana. It keeps the rules: who can post, how long a post
        can be, and what goes into it. The website draws the images, builds the requests, and shows
        the results. Your wallet holds the key that signs each request, so nobody can post in your
        name.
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
          A post has up to {maxLen} bytes of text. A reply also names the post that it answers. That
          post cannot be a reply itself.
        </Step>
        <Step title="The app draws the image.">
          Wallets need a picture, so this site draws your text as a PNG. The picture of a reply also
          shows the post that it answers. The site stores the PNG and a small JSON file on Arweave,
          then waits until a gateway serves them. The upload is free for files this small, and your
          wallet does not sign it.
        </Step>
        <Step title="Your wallet signs.">
          This site builds one transaction. Your wallet shows it to you, and you approve it and pay
          for it.
        </Step>
        <Step title="The program checks.">
          It makes sure that the profile is yours, that the text is not empty or too long, and that
          a reply answers a real foreverink post that is not a reply.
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
        If the holder burns a post, the NFT account goes away. But the transaction that created the
        post holds the full text, and the history of Solana keeps that transaction. The images of
        its replies on Arweave also keep its text.
      </p>

      <h2 className="section-title">The image of a post</h2>
      <p className="about-copy">
        Wallets and marketplaces show an NFT as a picture. So each post also gets a picture of its
        text:
      </p>
      <Flow
        label="How the image of a post gets to wallets"
        nodes={[
          { title: "This site", note: "draws the text as a PNG" },
          { title: "Arweave", note: "keeps the PNG and a JSON file" },
          { title: "The post", note: "links to the JSON file" },
          { title: "Wallets", note: "read the JSON and show the PNG" },
        ]}
      />
      <p className="about-copy">
        Arweave is a network that stores files permanently. This site uploads the files through
        ArDrive Turbo, which is free for files this small. A one-time key that this site makes in
        your browser signs the upload. Your wallet does not sign it.
      </p>
      <p className="about-copy">
        Before you post, the “Image preview” button under the post box shows the exact image. The
        upload starts only when you post. The site then waits until the gateway
        {gateway ? <> {gateway}</> : null} serves the files, and only then asks your wallet to sign.
      </p>
      <p className="about-copy">
        The program cannot read Arweave, so it cannot check that the image matches the text. The
        text on Solana is always the original. This site draws each image the same way on every
        device, with a fixed font. So anyone can draw the image again from the on-chain text and
        compare it, byte for byte.
      </p>
      <p className="about-copy">
        The image of a reply shows two texts: the post that it answers, small and grey at the top,
        and the reply below it. Thus, a reply keeps its context in a wallet. Both texts are
        on-chain, so the same check works for replies.
      </p>
      <p className="about-copy">
        The link in a post names one Arweave gateway. If that gateway stops, the files are still on
        Arweave, and any other gateway serves them under the same id.
      </p>

      <h2 className="section-title">Replies</h2>
      <p className="about-copy">
        A reply is a normal post with one more field: <em>parent</em>, the address of the post that
        it answers. Only a post that is not a reply can get replies. So a thread has one level: a
        post and the replies to it.
      </p>
      <Thread />
      <p className="about-copy">
        Long chains of replies lose their context. With one level, each reply sits right under the
        post that it answers, and its image shows that post.
      </p>
      <p className="about-copy">
        The program checks that the parent is a foreverink post and that the parent is not a reply.
        Anyone can reply to any post, and the author of a post cannot remove the replies to it.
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
        <Row term="The image of a post">
          Nobody today. Arweave keeps the files, and the program has no instruction to change the
          link.
        </Row>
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
          <a className="text-link" href={aboutHref("in-the-works")}>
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

function VerifiedProgram() {
  return (
    <>
      <PageTitle>Verified program</PageTitle>
      <p className="about-copy">
        The code of foreverink is public. But the program on Solana is not that code. It is the
        compiled version: a long row of bytes that the network runs, and that no person can read. So
        how do you know that those bytes come from the public code? A verified build lets anyone
        check it.
      </p>

      <h2 className="section-title">A fingerprint of the program</h2>
      <p className="about-copy">
        A computer can make a short fingerprint of any file, called a hash. If one byte of the file
        changes, the fingerprint changes completely. So two files with the same fingerprint are the
        same file.
      </p>
      <p className="about-copy">
        Normally, the same code gives slightly different bytes on different computers, because the
        tools differ. A verified build compiles the code in a fixed environment, with the same tools
        every time. Then the same code always gives the same bytes, and the same fingerprint.
      </p>
      <Flow
        label="How a verified build is checked"
        nodes={[
          { title: "The code", note: "one version on GitHub" },
          { title: "A fixed build", note: "the same tools every time" },
          { title: "A fingerprint", note: "the hash of the bytes" },
          { title: "Solana", note: "the program has the same hash" },
        ]}
      />

      <h2 className="section-title">Who checked it</h2>
      <p className="about-copy">
        We compiled the program this way, and the program on Solana has exactly those bytes. Then
        OtterSec, an independent security company, compiled the same version of the code on its own
        servers and compared the fingerprints. Solana Explorer shows their result on the page of the
        program.
      </p>
      <p className="about-copy">
        The key that deploys the program also signed a small record on Solana. It names the
        repository, the version of the code, and the build settings. So anyone can repeat the build.
      </p>

      <h2 className="section-title">The check, live</h2>
      <p className="about-copy">
        When you opened this page, your browser read the program from Solana and made its
        fingerprint. It also asked OtterSec for the fingerprint of their build.
      </p>
      <BuildCheckFacts />
      <p className="about-copy">
        You do not have to trust this page either. With Docker and the solana-verify tool, you can
        compile the program on your own computer and compare. The{" "}
        <a
          className="text-link"
          href={`${SOURCE_URL}#verify-the-program`}
          target="_blank"
          rel="noreferrer"
        >
          README
        </a>{" "}
        shows the steps.
      </p>

      <h2 className="section-title">What it does not prove</h2>
      <p className="about-copy">
        A verified build shows where the program comes from. It does not show that the code is free
        of bugs. For that, people have to read the code.
        {NETWORK !== "mainnet" && " A security review comes before the launch on mainnet."}
      </p>
      <p className="about-copy">
        The upgrade key can still replace the program. After each upgrade, the check has to run
        again, and the live check above shows when the fingerprints differ. Only a locked program
        stays the same forever.{" "}
        <a className="text-link" href={aboutHref("in-the-works")}>
          Read about the plan to lock it
        </a>
        .
      </p>
    </>
  );
}

/** The live check: the hash on Solana, the hash of the OtterSec build, and the result. */
function BuildCheckFacts() {
  const client = useClient<AppClient>();
  const check = useBuildCheck(client.rpc, FOREVERINK_PROGRAM_ADDRESS, NETWORK);
  const otter = check && typeof check.otter === "object" ? check.otter : null;
  return (
    <dl className="ledger facts">
      <Row term="Program">
        <AddressLink address={FOREVERINK_PROGRAM_ADDRESS} />
      </Row>
      <Row term="Fingerprint on Solana">
        {!check ? (
          <Loading />
        ) : check.chainHash ? (
          <Hash value={check.chainHash} />
        ) : (
          "Could not read the program from the RPC."
        )}
      </Row>
      <Row term="Fingerprint of the OtterSec build">
        {!check ? (
          <Loading />
        ) : check.otter === null ? (
          `OtterSec does not check programs on ${NETWORK}.`
        ) : check.otter === "error" ? (
          "Could not reach OtterSec."
        ) : check.otter.executableHash ? (
          <Hash value={check.otter.executableHash} />
        ) : (
          "OtterSec has no build of this program."
        )}
      </Row>
      {otter?.commit && (
        <Row term="Version of the code">
          {otter.repoUrl ? (
            <a className="text-link" href={otter.repoUrl} target="_blank" rel="noreferrer">
              Commit {otter.commit.slice(0, 7)}
            </a>
          ) : (
            <>Commit {otter.commit.slice(0, 7)}</>
          )}
        </Row>
      )}
      <Row term="Result">
        <Verdict check={check} />
      </Row>
    </dl>
  );
}

/** A hash in two halves of 32 characters. When the line is too short, it breaks in the middle. */
function Hash({ value }: { value: string }) {
  const middle = Math.ceil(value.length / 2);
  return (
    <span className="hash">
      {value.slice(0, middle)}
      <wbr />
      {value.slice(middle)}
    </span>
  );
}

function Verdict({ check }: { check: BuildCheck | null }) {
  if (!check) return <Loading />;
  const statusUrl = otterStatusUrl(NETWORK, FOREVERINK_PROGRAM_ADDRESS);
  const source = statusUrl && (
    <>
      {" "}
      <a className="text-link" href={statusUrl} target="_blank" rel="noreferrer">
        OtterSec status
      </a>
    </>
  );
  const otter = typeof check.otter === "object" ? check.otter : null;
  if (!check.chainHash || !otter) {
    return <>No result. Reload the page to try again.{source}</>;
  }
  if (!otter.executableHash) return <>Not verified.{source}</>;
  if (otter.executableHash !== check.chainHash) {
    return (
      <>
        <strong className="check-bad">No match.</strong> The program changed after the last verified
        build. Do not count on it until a new check passes.{source}
      </>
    );
  }
  return (
    <>
      <strong className="check-ok">Match.</strong> The program on Solana comes from this version of
      the code.
      {otter.verifiedAt !== null && (
        <> OtterSec checked it on {formatFullDate(otter.verifiedAt)}.</>
      )}
      {source}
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
        {NETWORK === "devnet" && (
          <Step title="Get devnet SOL.">
            foreverink runs on devnet for now, so your profile and your posts cost devnet SOL, not
            real SOL. Switch your wallet to devnet. Most wallets have this in the developer or
            network settings. Then paste your wallet address into the{" "}
            <a className="text-link" href={FAUCET_URL} target="_blank" rel="noreferrer">
              Solana faucet
            </a>{" "}
            and ask for SOL. Devnet SOL is free and has no value.
          </Step>
        )}
        <Step title="Pick a name.">
          The app creates a profile for your wallet. You can change your name and bio at any time,
          but never a post.
        </Step>
        <Step title="Write.">
          You have up to {config?.maxPostLen ?? 500} bytes. Click “Image preview” to see the picture
          that wallets will show for your post.
        </Step>
        <Step title="Post.">
          The app stores the image on Arweave for free. Then your wallet asks you to approve one
          transaction.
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

function InTheWorks() {
  return (
    <>
      <PageTitle>In the works</PageTitle>
      <p className="about-copy">
        This page is our list of what comes next, and why. Read it as working notes, not as
        promises. Each idea is here as it stands today, with the open questions left in. Details can
        change before anything ships, the numbers included.
      </p>

      <Plan title="Paid likes">
        <p>
          Likes were part of the first design of foreverink. We took them out of v1 to keep the
          first program small and cheap to deploy, and to get the base right first: posts, replies,
          profiles, and royalties. The config account of the program already keeps 64 empty bytes
          for the like settings. So likes can come back with a program upgrade, and nothing that
          exists has to move.
        </p>
        <p>
          The idea itself is simple. A like is a small payment in SOL, and you can like the same
          post as many times as you want. That makes a like closer to a tip than to a vote. There is
          no free like, for the same reason that there is no free post: when it costs something, it
          means something. And if somebody writes a bot that likes posts all day, the bot pays the
          authors.
        </p>
        <p>
          The payment splits three ways: the author, whoever holds the post at that moment, and the
          protocol. The author part most likely goes to the author profile, the same place as the
          royalties, so it follows the author to a new wallet. The holder part is what makes a post
          worth owning. If you buy a post that people keep liking, the likes pay you, and the author
          still gets a share, the same way the royalty works after a sale. The protocol part goes to
          a treasury that pays for the work on foreverink, such as development and the costs of an
          indexer. Who controls that treasury is still open.
        </p>
        <p>
          The price of one like is open too: one fixed price, or a minimum with any amount above it.
          So is the exact split. The first draft gave 10% to the protocol and split the rest between
          the author and the holder. None of these numbers are final.
        </p>
        <p>
          Where the like count lives is a real question. The locked fields of a post cannot change,
          so the count cannot go inside the post. It can go in a small extra account for each post,
          which costs rent the first time someone likes the post. Or it can live only in the
          transaction logs, where an indexer adds it up. That costs nothing on-chain, but it needs
          the indexer.
        </p>
        <p>
          And an author can like their own post. If the author still holds the post, everything but
          the protocol part comes back to them, so it is a cheap way to look popular. A rule against
          it in the program would not help much, because anyone can like from a second wallet. Apps
          can still show who liked what.
        </p>
        <p>
          Likes need a program upgrade, so they have to land before the program is locked (see “A
          locked program” below).
        </p>
      </Plan>

      <Plan title="All replies and a faster feed">
        <p>
          Right now this site has no server at all. To build the feed, it asks an RPC node for every
          foreverink profile, works out the addresses of the 20 newest posts of each profile, loads
          them all, and sorts them by time. That works, and it means that you do not have to trust
          us for the feed. But it does not scale. The first request gets slower with every new
          profile, and some public RPC nodes limit it or refuse it. The feed also stops at 20 posts
          for each author and 100 posts in total, so older posts drop out of it. They are still on
          the chain, and the page of each author shows more of them.
        </p>
        <p>
          Replies have the same problem in a different form. A reply points to its parent, but a
          post does not know its replies. So to find every reply to a post, you have to look at
          every post. Today the site shows only the replies that happen to be among the posts it
          already loaded, so a post can show fewer replies than it has.
        </p>
        <p>
          The plan is an open indexer: a small service that reads each new post from the chain as it
          lands and keeps it in a database. The program logs a PostCreated event for every post, so
          the indexer does not have to guess. With that, the site can load all replies to a post in
          one request, page back through the whole history of the feed, and stay fast no matter how
          many profiles there are.
        </p>
        <p>
          An indexer is a server, and that goes against how the rest of foreverink works, so we want
          to be careful with it. It is only a cache. It holds nothing that is not already on Solana,
          so anyone can run their own and rebuild it from the chain, and its code will be open like
          the rest. The site can check what the indexer returns against the chain, at least for the
          posts you open. What a check cannot catch is a post that the indexer leaves out. That is
          one more reason to keep the direct mode that the site uses today. If the indexer goes
          down, or you do not trust it, the site reads the chain itself, as it does now.
        </p>
        <p>
          There is also a shortcut for the feed. Some RPC providers run the DAS API, which already
          indexes Metaplex NFTs and can list every post in the collection by time. That gives a
          faster feed with no server of ours, but it depends on those providers, and it cannot ask
          for the replies to one post. It may come first, as a step before the indexer.
        </p>
      </Plan>

      <Plan title="Image checks">
        <p>
          The text of a post is on Solana, and the program locks it. The image is different. It is a
          PNG on Arweave that this site draws and uploads before the post, and the post only keeps a
          link to it. The program cannot read Arweave, so it takes that link on trust. Any app that
          talks to the program can upload any picture and attach it to any text. So a post can say
          one thing on-chain and show something else in a wallet.
        </p>
        <p>
          Our renderer is deterministic: the same text always gives the same PNG, byte for byte, on
          any device. That makes the check simple, at least on paper. The site takes the text from
          the chain, draws the image again, downloads the image that the post links to, and compares
          the two. It does the same with the JSON file next to the image, which repeats the name and
          the text of the post. If anything differs, the site marks the post, so you know that the
          wallet picture is not a true copy of the text.
        </p>
        <p>
          There are a few catches. Drawing an image is real work for a browser, so the site probably
          cannot check every post in the feed at once. More likely, it checks a post when you open
          it, and remembers the result. The renderer also has versions. If we change the look one
          day, old posts keep their old images, so the site has to keep every old version of the
          renderer to check them.
        </p>
        <p>
          Then there are other apps. An app can draw its own images in its own style, on purpose,
          and those images never match ours. That is not an attack. So the mark has to tell the
          cases apart: “drawn by a renderer that we do not know” is not the same as “claims to be
          our renderer, but the image is different”. Each upload names its renderer in its tags, but
          a tag is only a label, and anyone can write any label. The bytes are the only proof.
        </p>
      </Plan>

      <Plan title="A locked program">
        <p>
          Today one key, held by the person who deployed foreverink, can replace the code of the
          program. Old posts are safe from that key in one important way: their text and the other
          locked fields sit in Metaplex Core with no authority, and no upgrade can change them. But
          an upgrade could do a lot else. It could change the rules for new posts, or add an
          instruction that changes the name or the image link of old posts, which the program cannot
          do today. Until the key is gone, you have to trust whoever holds it.
        </p>
        <p>
          The plan has two steps. First, the key moves to a multisig, most likely Squads. Then an
          upgrade needs the approval of several people, each with their own key, so no single person
          can push one through, and no single stolen key is enough. Second, when the program is done
          and has run for a while without surprises, the upgrade key goes away for good. Solana
          supports this directly. After that, nobody can change the program, not even us.
        </p>
        <p>
          The lock cannot be undone, so it should not happen in a rush. After it, nobody can fix a
          bug in place. The only way out would be a new program at a new address, with the old posts
          left on the old one. Everything that needs an upgrade, such as paid likes, has to land
          first. There is no date for the lock yet.
        </p>
        <p>
          The upgrade key is also not the only key. A separate admin key changes the settings for
          new posts: the royalty (up to 10%), the length limit (up to 500 bytes), the Arweave
          gateway, and the name and the image of the collection. The lock does not touch the admin
          key. What happens to it is still open. It can move to the same multisig, or the program
          can get a way to give the role up for good before the lock. Today a new admin has to sign
          to accept the role, so there is no clean way to give it up.
        </p>
      </Plan>

      {NETWORK !== "mainnet" && (
        <Plan title="Mainnet">
          <p>
            foreverink runs on {NETWORK} right now. That is a test network. Its SOL is free, and it
            can be reset, so treat everything on it as a test. The permanent ledger starts with the
            launch on mainnet.
          </p>
          <p>
            Nothing carries over. The profiles and posts on {NETWORK} stay there, and mainnet starts
            empty. Your first post on mainnet is a new post, with a new time.
          </p>
          <p>
            A few things have to be settled before the launch. The program needs a careful security
            review. The feed needs to work with mainnet RPC nodes, which often limit the large request
            that the site makes today, so the indexer or the DAS feed probably comes first. And the settings,
            such as the royalty, need their final values. The costs on this site already use mainnet rent,
            so the price of a post should stay about the same.
          </p>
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
        <Row term="IDL">
          {NETWORK !== "localnet" && (
            <>
              <a
                className="text-link"
                href={explorerAddressUrl(FOREVERINK_PROGRAM_ADDRESS, "idl")}
                target="_blank"
                rel="noreferrer"
              >
                On-chain
              </a>
              , in the Program Metadata program. Also{" "}
            </>
          )}
          <a
            className="text-link"
            href={`${SOURCE_URL}/blob/main/idl/foreverink.json`}
            target="_blank"
            rel="noreferrer"
          >
            idl/foreverink.json
          </a>
          {NETWORK !== "localnet" && " in the repository."}
        </Row>
        <Row term="Verified build">
          <a className="text-link" href={aboutHref("verified-program")}>
            See the live check
          </a>
        </Row>
        <Row term="Post collection">
          {config ? <AddressLink address={config.collection} /> : <Loading />}
        </Row>
        <Row term="Image storage">
          {config ? (
            config.uriPrefix ? (
              <>Arweave, through {hostOf(config.uriPrefix)}</>
            ) : (
              "None"
            )
          ) : (
            <Loading />
          )}
        </Row>
        <Row term="Network">{NETWORK}</Row>
        <Row term="RPC">{hostOf(rpcUrl)}</Row>
      </dl>
    </>
  );
}

function End() {
  return (
    <footer className="about-end">
      <p className="about-end-title">Say something permanent.</p>
      <div className="row">
        <a className="button primary" href={hrefFor({ kind: "feed" })}>
          Write a post
        </a>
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
            <dd>A link to a JSON file on Arweave, with the image of the text</dd>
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

/** A small thread: a post and two replies to it. The program refuses a reply to a reply. */
function Thread() {
  return (
    <figure className="diagram">
      <ul
        className="thread"
        aria-label="A thread: two replies point to post A. A reply to reply B is refused."
      >
        <li>
          <span className="thread-post">Post A</span>
          <ul>
            <li>
              <span className="thread-post">
                Reply B <em>parent: A</em>
              </span>
              <ul>
                <li>
                  <span className="thread-post refused">
                    Reply to B <em>refused</em>
                  </span>
                </li>
              </ul>
            </li>
            <li>
              <span className="thread-post">
                Reply C <em>parent: A</em>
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

/** One plan on the "In the works" page: a title, then one or more paragraphs. */
function Plan({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="plan">
      <h2 className="plan-title">{title}</h2>
      {children}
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

/** The full address, so that the reader can compare it with other sources. */
function AddressLink({ address }: { address: string }) {
  return (
    <a
      className="text-link address"
      href={explorerAddressUrl(address)}
      target="_blank"
      rel="noreferrer"
    >
      {address}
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
