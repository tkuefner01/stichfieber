/** E-67: a page opened before a deployment gets the new version, but never during a game. */

const KEY = "stichfieber:fassung";

/** File name of the main script this page runs, null in the dev server. */
export function ownBuild(doc: Pick<Document, "querySelector"> = document): string | null {
  const src = doc.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute("src");
  return src?.split("/").pop() ?? null;
}

/** Reload now? Only in the lobby, and only once per version (a cache could keep the old page). */
export function shouldReload(own: string | null, current: string | null, phase: string, store: Pick<Storage, "getItem" | "setItem">): boolean {
  if (!own || !current || own === current || phase !== "lobby" || store.getItem(KEY) === current) return false;
  store.setItem(KEY, current);
  return true;
}
