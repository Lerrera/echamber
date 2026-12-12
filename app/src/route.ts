// A small router on the URL hash. The app is a static site, so it cannot use server paths.
// Links:  #/  #/bag  #/about  #/about/<page>  #/post/<address>  #/profile/<address>
// The router keeps the scroll position of each page. Thus, "Back" returns to the same place.
import { useEffect, useLayoutEffect, useState, type RefObject } from "react";
import { isAddress, type Address } from "@solana/kit";

/** The pages of the about section, in reading order. "overview" has the link #/about. */
export const ABOUT_PAGES = [
  "overview",
  "how-it-works",
  "verified-program",
  "try-it",
  "in-the-works",
] as const;

export type AboutPage = (typeof ABOUT_PAGES)[number];

const isAboutPage = (value: string): value is AboutPage =>
  (ABOUT_PAGES as readonly string[]).includes(value);

export type Route =
  | { kind: "feed" }
  | { kind: "bag" }
  | { kind: "about"; page: AboutPage }
  | { kind: "post"; address: Address }
  | { kind: "profile"; address: Address }
  | { kind: "missing" };

export function parseHash(hash: string): Route {
  const [page, value, ...rest] = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (!page) return { kind: "feed" };
  if (page === "bag" && !value) return { kind: "bag" };
  // An unknown about page (for example an old link) opens the first page, not the feed.
  // The page "future" has the name "in-the-works" now. Old links to it still work.
  if (page === "about") {
    const about = value === "future" ? "in-the-works" : (value ?? "overview");
    return { kind: "about", page: rest.length === 0 && isAboutPage(about) ? about : "overview" };
  }
  if (value && rest.length === 0 && isAddress(value)) {
    if (page === "post") return { kind: "post", address: value };
    if (page === "profile") return { kind: "profile", address: value };
  }
  return { kind: "missing" };
}

export function hrefFor(route: Route): string {
  switch (route.kind) {
    case "feed":
    case "missing":
      return "#/";
    case "bag":
      return "#/bag";
    case "about":
      return route.page === "overview" ? "#/about" : `#/about/${route.page}`;
    case "post":
      return `#/post/${route.address}`;
    case "profile":
      return `#/profile/${route.address}`;
  }
}

export const postHref = (address: Address) => hrefFor({ kind: "post", address });
export const profileHref = (address: Address) => hrefFor({ kind: "profile", address });
export const aboutHref = (page: AboutPage) => hrefFor({ kind: "about", page });

/** Returns a full link to a post, for example to share it. */
export function postUrl(address: Address): string {
  const { origin, pathname, search } = window.location;
  return `${origin}${pathname}${search}${postHref(address)}`;
}

export function navigate(route: Route): void {
  const hash = hrefFor(route);
  if (window.location.hash !== hash) window.location.hash = hash;
}

/** Scroll positions by hash. */
const scrollPositions = new Map<string, number>();

type HistoryState = { foreverinkDepth?: number } | null;
const storedDepth = () => (history.state as HistoryState)?.foreverinkDepth;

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
  history.replaceState({ ...(history.state ?? {}), foreverinkDepth: depth }, "");
}

/** Goes to the previous app page. If the user opened this page from a link, goes to the feed. */
export function goBack(): void {
  if (depth > 0) history.back();
  else navigate({ kind: "feed" });
}

const currentKey = () => hrefFor(parseHash(window.location.hash));

/**
 * Keeps the scroll position of an element that scrolls by itself (not the window), for example
 * the post list of the feed. `key` names the page. The element gets the last position back.
 */
export function useScrollMemory(element: RefObject<HTMLElement | null>, key: string): void {
  useLayoutEffect(() => {
    const node = element.current;
    if (!node) return;
    // A separate key, so that the window position of the same page does not replace it.
    const stored = `element:${key}`;
    node.scrollTop = scrollPositions.get(stored) ?? 0;
    const onScroll = () => scrollPositions.set(stored, node.scrollTop);
    node.addEventListener("scroll", onScroll, { passive: true });
    return () => node.removeEventListener("scroll", onScroll);
  }, [element, key]);
}

/** Returns the current route. It changes when the hash changes. */
export function useRoute(): Route {
  const [key, setKey] = useState(currentKey);

  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    let current = currentKey();
    const onScroll = () => scrollPositions.set(current, window.scrollY);
    syncDepth(false);
    const onHashChange = () => {
      syncDepth(true);
      current = currentKey();
      setKey(current);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);

  // Go back to the last position on this page, or to the top for a new page.
  useLayoutEffect(() => {
    window.scrollTo(0, scrollPositions.get(key) ?? 0);
  }, [key]);

  return parseHash(key);
}
