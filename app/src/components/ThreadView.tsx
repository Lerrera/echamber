import type { ReactNode } from "react";
import type { Address } from "@solana/kit";
import { useThread } from "../hooks";
import type { EchamberRpc, Post } from "../lib";
import { EmptyState, PostSkeleton } from "./Feedback";
import type { PostVariant } from "./PostCard";

export function ThreadView(props: {
  focus: Address;
  rpc: EchamberRpc;
  /** The posts of the feed. The view loads other posts from the RPC. */
  known: Map<Address, Post>;
  /** False until the app loads the feed. */
  ready: boolean;
  /** The direct replies to the selected post, oldest first. */
  replies: Post[];
  renderPost: (post: Post, variant: PostVariant, showReplyContext: boolean) => ReactNode;
  /** The reply box under the selected post, or a hint if the user cannot reply. */
  replyBox: (focused: Post) => ReactNode;
}) {
  const thread = useThread(props.rpc, props.ready ? props.focus : null, props.known);
  const { focused, parents } = thread;

  if (!props.ready || (thread.loading && !focused)) return <PostSkeleton count={1} />;

  if (!focused) {
    return (
      <EmptyState>
        {thread.failed
          ? "The app cannot load this post. Make sure that the RPC works, then refresh."
          : "The app cannot find this post. Maybe its owner burned it."}
      </EmptyState>
    );
  }

  return (
    <div className="thread">
      {thread.loading && <PostSkeleton count={1} />}
      {/* The oldest loaded post shows "Reply to" if its parent is not available. */}
      {parents.map((post, index) => props.renderPost(post, "parent", index === 0))}
      {props.renderPost(focused, "focused", parents.length === 0 && !thread.loading)}
      {props.replyBox(focused)}
      {props.replies.map((post) => props.renderPost(post, "feed", false))}
      {props.replies.length === 0 && <p className="thread-end muted small">No replies yet.</p>}
    </div>
  );
}
