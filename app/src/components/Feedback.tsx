// Placeholders for the loading and empty states of a list.
import type { ReactNode } from "react";
import { LogoMark } from "./icons";

export function PostSkeleton({ count = 3 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <div className="post skeleton-post" key={index} aria-hidden="true">
          <div className="post-gutter">
            <span className="skeleton avatar-skeleton" />
          </div>
          <div className="post-main">
            <span className="skeleton line short" />
            <span className="skeleton line" />
            <span className="skeleton line medium" />
          </div>
        </div>
      ))}
    </>
  );
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <LogoMark size={40} />
      <p>{children}</p>
      {action}
    </div>
  );
}
