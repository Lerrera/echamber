/** Grey rows that hold the place of posts while the app loads them. */
export function Skeleton() {
  return (
    <div className="slab list" aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <div className="post skeleton" key={i}>
          <span className="skeleton-block avatar-block" />
          <div className="post-main">
            <span className="skeleton-block line short" />
            <span className="skeleton-block line" />
            <span className="skeleton-block line mid" />
          </div>
        </div>
      ))}
    </div>
  );
}
