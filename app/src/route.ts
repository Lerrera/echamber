// A small router on the URL hash. The app is a static site, so it cannot use server paths.
// Links:  #/  #/mine  #/owned  #/post/<address>  #/profile/<address>
// The router keeps the scroll position of each page. Thus, "Back" returns to the same place.
import { useEffect, useLayoutEffect, useState } from "react";
import { isAddress, type Address } from "@solana/kit";

export type FeedTab = "all" | "mine" | "owned";

export type Route =
  | { kind: "feed"; tab: FeedTab }
  | { kind: "post"; address: Address }
  | { kind: "profile"; address: Address }
  | { kind: "missing" };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts.length === 0) return { kind: "feed", tab: "all" };
  const [page, value] = parts;
  if (parts.length === 1 && (page === "mine" || page === "owned")) return { kind: "feed", tab: page };
  if (parts.length === 2 && value && isAddress(value)) {
    if (page === "post") return { kind: "post", address: value };
    if (page === "profile") return { kind: "profile", address: value };
  }
  return { kind: "missing" };
}

export function hrefFor(route: Route): string {
  switch (route.kind) {
    case "feed":
      return route.tab === "all" ? "#/" : `#/${route.tab}`;
    case "post":
      return `#/post/${route.address}`;
    case "profile":
      return `#/profile/${route.address}`;
    case "missing":
      return "#/";
  }
}

export const postHref = (address: Address) => hrefFor({ kind: "post", address });
export const profileHref = (address: Address) => hrefFor({ kind: "profile", address });

/** Returns a full link to a post, for example to share it. */
export function postUrl(address: Address): string {
  const { origin, pathname, search } = window.location;
  return `${origin}${pathname}${search}${postHref(address)}`;
}

export function navigate(route: Route): void {
  const hash = hrefFor(route);
  if (window.location.hash !== hash) window.location.hash = hash;
}

/** A stable key for the page. Two links to the same page give the same key. */
function routeKey(): string {
  return hrefFor(parseHash(window.location.hash));
}

/** Scroll positions by page key. */
const scrollPositions = new Map<string, number>();

type HistoryState = { echamberDepth?: number } | null;
const storedDepth = () => (history.state as HistoryState)?.echamberDepth;

/**
 * The number of app pages before this one in the browser history.
 * Each history entry keeps its depth in `history.state`. Thus, "Back" and "Forward" keep it right.
 */
let depth = storedDepth() ?? 0;

/** Reads the depth of the current entry. A new entry (from a link) is one deeper than the last. */
function syncDepth(newEntry: boolean): void {
  const stored = storedDepth();
  if (typeof stored === "number") {
    depth = stored;
    return;
  }
  if (newEntry) depth += 1;
  history.replaceState({ ...(history.state ?? {}), echamberDepth: depth }, "");
}

/** Goes to the previous app page. If the user opened this page from a link, goes to the feed. */
export function goBack(): void {
  if (depth > 0) history.back();
  else navigate({ kind: "feed", tab: "all" });
}

/** Returns the current route. It changes when the hash changes. */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  const [key, setKey] = useState(routeKey);

  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    let current = routeKey();
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => scrollPositions.set(current, window.scrollY));
    };
    syncDepth(false);
    const onHashChange = () => {
      cancelAnimationFrame(frame);
      syncDepth(true);
      current = routeKey();
      setRoute(parseHash(window.location.hash));
      setKey(current);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("hashchange", onHashChange);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);

  // Go back to the last position on this page, or to the top for a new page.
  useLayoutEffect(() => {
    window.scrollTo(0, scrollPositions.get(key) ?? 0);
  }, [key]);

  return route;
}
