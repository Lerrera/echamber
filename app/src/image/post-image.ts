// Makes the wallet image of a new post: draws the PNG, uploads it and a metadata JSON to Arweave,
// and waits until the gateway serves both. The program then writes `uri_prefix + JSON id` into
// the post. Wallets read that JSON and show the image.
//
// Each upload carries tags that name the app, the renderer, and the post. Anyone can search them.
// The tags and the "client" field are labels. Nothing proves that a given app made the upload.
import type { Address } from "@solana/kit";
import { postUrl } from "../route";
import {
  base64url,
  createDataItem,
  newUploader,
  uploadDataItem,
  waitForGateway,
  type Tag,
  type Uploader,
} from "./arweave";
import { RENDERER_VERSION, renderPostImage } from "./render";

const APP_NAME = "foreverink";
const APP_VERSION = "1";
/** The program copies this number of characters of the text into the Core `name`. */
const NAME_MAX_CHARS = 32;

export type ImageStage = "drawing" | "uploading" | "waiting";

/** The same name as the program writes into the Core asset (`post_name` in create_post.rs). */
export function postName(text: string): string {
  const oneLine = [...text]
    .map((char) => (/\p{Cc}/u.test(char) ? " " : char))
    .join("")
    .trim();
  const chars = [...oneLine];
  if (chars.length <= NAME_MAX_CHARS) return oneLine;
  return chars.slice(0, NAME_MAX_CHARS - 1).join("") + "…";
}

let uploader: Promise<Uploader> | null = null;

/**
 * Prepares the image of a post and returns the Arweave id of its metadata JSON.
 * `prefix` is the gateway from the config, for example "https://ardrive.net/".
 */
export async function preparePostImage(input: {
  text: string;
  post: Address;
  prefix: string;
  onStage?: (stage: ImageStage) => void;
  signal?: AbortSignal;
}): Promise<Uint8Array> {
  const { text, post, prefix, onStage, signal } = input;
  uploader ??= newUploader();
  const key = await uploader;
  const tags = (contentType: string): Tag[] => [
    { name: "Content-Type", value: contentType },
    { name: "App-Name", value: APP_NAME },
    { name: "App-Version", value: APP_VERSION },
    { name: "Renderer", value: RENDERER_VERSION },
    { name: "Client", value: location.host },
    { name: "Post", value: post },
  ];

  onStage?.("drawing");
  const png = await renderPostImage(text);
  const image = await createDataItem(png, tags("image/png"), key);
  const imageUrl = prefix + base64url(image.id);

  const metadata = {
    name: postName(text),
    description: text,
    image: imageUrl,
    external_url: postUrl(post),
    properties: {
      category: "image",
      files: [{ uri: imageUrl, type: "image/png" }],
      renderer: RENDERER_VERSION,
      client: location.host,
    },
  };
  const json = await createDataItem(
    new TextEncoder().encode(JSON.stringify(metadata)),
    tags("application/json"),
    key,
  );

  onStage?.("uploading");
  await Promise.all([uploadDataItem(image, signal), uploadDataItem(json, signal)]);

  // Wallets read the metadata soon after the mint. A missing file can stay cached as "no image".
  onStage?.("waiting");
  await Promise.all([
    waitForGateway(imageUrl, signal),
    waitForGateway(prefix + base64url(json.id), signal),
  ]);
  return json.id;
}
