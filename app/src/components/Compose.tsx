import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Address } from "@solana/kit";
import type { TransactionRunner } from "../hooks";
import type { ImageStage } from "../image/post-image";
import { createPost, utf8Length, type Post, type ProfileEntry } from "../lib";
import { estimatePostCost, formatCost, volumeOf } from "../ui";
import { TxNote } from "./TxNote";

const STAGE_LABELS: Record<ImageStage, string> = {
  drawing: "Drawing the image…",
  uploading: "Uploading the image to Arweave…",
  waiting: "Waiting for the Arweave gateway…",
};

type ComposeProps = {
  /** The profile of the author. Null shows the box, but the post button stays off. */
  profile: ProfileEntry | null;
  /** Tells the user why the post button is off. Shows only while `profile` is null. */
  blockedHint?: string;
  maxBytes: number;
  /** True if the config has a URI prefix. Then each post gets an image on Arweave. */
  withImage: boolean;
  /** The parent post of a reply. It must not be a reply: replies cannot have replies. */
  replyTo: Post | null;
  tx: TransactionRunner;
  /** Receives the address of the new post. */
  onPosted: (post: Address) => void;
  autoFocus?: boolean;
};

/**
 * The text box for a new post or a reply.
 * The text gets smaller while it gets longer, the same as in the feed.
 * Without a profile, the user can type, but cannot post. The text stays while the user connects.
 */
export function Compose({
  profile,
  blockedHint,
  maxBytes,
  withImage,
  replyTo,
  tx,
  onPosted,
  autoFocus,
}: ComposeProps) {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const bytes = utf8Length(text);
  const over = bytes > maxBytes;
  const empty = text.trim().length === 0;
  const blocked = profile === null;
  const cost = estimatePostCost(text || " ", replyTo !== null, withImage);
  const source = replyTo ? "reply" : "compose";

  // Grow the box with the text.
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [text]);

  const submit = async () => {
    if (!profile || empty || over || tx.pending) return;
    const post = await tx.run(
      source,
      { pending: replyTo ? "Replying…" : "Posting…", done: replyTo ? "Reply posted." : "Posted." },
      (client, step) =>
        createPost(client, {
          profile: profile.address,
          text,
          parent: replyTo?.address ?? null,
          prepareImage: withImage
            ? async (post, prefix) => {
                // The renderer is large. Load it only when the user posts.
                const { preparePostImage } = await import("../image/post-image");
                const id = await preparePostImage({
                  text,
                  post,
                  parent: replyTo && { address: replyTo.address, text: replyTo.text },
                  prefix,
                  onStage: (stage) => step(STAGE_LABELS[stage]),
                });
                step(null);
                return id;
              }
            : undefined,
        }),
    );
    if (post) {
      setText("");
      onPosted(post);
    }
  };

  return (
    <form
      className="compose"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="compose-main">
        <textarea
          ref={area}
          // An empty box uses the "big" size, so that the placeholder fits on one line.
          className={`post-text vol-${text ? volumeOf(text) : "big"}`}
          value={text}
          rows={1}
          autoFocus={autoFocus}
          placeholder={replyTo ? "Reply on-chain" : "Say something permanent"}
          aria-label={replyTo ? "Reply" : "New post"}
          aria-invalid={over}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void submit();
          }}
        />
        <div className="compose-foot">
          <span className={over ? "count over" : "count"} aria-live="polite">
            {bytes}/{maxBytes} bytes
          </span>
          <span className="hint compose-hint">
            {blocked ? (blockedHint ?? "Connect a wallet to post.") : "No edits. Only burns."}
          </span>
          {withImage && !empty && (
            <button
              type="button"
              className="text-button compose-preview-toggle"
              aria-expanded={preview}
              onClick={() => setPreview(!preview)}
            >
              {preview ? "Hide image preview" : "Image preview"}
            </button>
          )}
          <button
            type="submit"
            className="button primary"
            disabled={blocked || empty || over || tx.pending}
          >
            {replyTo ? "Reply" : "Post"}
            {cost !== null && <span className="price">{formatCost(cost)}</span>}
          </button>
        </div>
        <TxNote tx={tx} source={source} />
        {withImage && preview && !empty && (
          <ImagePreview text={text} parent={replyTo?.text ?? null} />
        )}
      </div>
    </form>
  );
}

/**
 * Shows the exact image that wallets will show for the post. The image updates a short time
 * after the user stops typing. The image of a reply also shows the parent text.
 */
function ImagePreview({ text, parent }: { text: string; parent: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let created: string | null = null;
    const timer = setTimeout(async () => {
      try {
        const { renderPostImage } = await import("../image/render");
        const png = await renderPostImage(text, parent);
        if (cancelled) return;
        created = URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
        setUrl(created);
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (created) URL.revokeObjectURL(created);
    };
  }, [text, parent]);

  return (
    <figure className="compose-preview">
      {url ? (
        <img src={url} alt="The image of the post in wallets" width={240} height={240} />
      ) : (
        <span className="compose-preview-empty">{failed ? "No preview." : "Drawing…"}</span>
      )}
      <figcaption className="hint">
        {parent === null
          ? "Wallets show this image."
          : "Wallets show this image, with the post that you answer above your reply."}{" "}
        It goes to Arweave with the post, and the text stays on-chain.
      </figcaption>
    </figure>
  );
}
