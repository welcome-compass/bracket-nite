/** Entry pictures come from Wikipedia's lead image for an article, never from uploads or arbitrary links. */
export type Picture = { url: string; page: string };
type Pages = { query?: { pages?: Record<string, { title?: string; index?: number; thumbnail?: { source?: string } }> } };

/** Only Wikimedia's own image host is ever stored or shown. */
export function wikimediaUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.hostname === "upload.wikimedia.org" ? url.origin + url.pathname : null;
  } catch { return null; }
}

/** The best-ranked search result that has a picture. */
export function pickPicture(body: Pages): Picture | null {
  const pages = Object.values(body.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  for (const page of pages) {
    const url = wikimediaUrl(page.thumbnail?.source);
    if (url && page.title) return { url, page: page.title.slice(0, 200) };
  }
  return null;
}

export async function findPicture(search: string): Promise<Picture | null> {
  const api = (process.env.NODE_ENV !== "production" && process.env.BN_WIKI_API) || "https://en.wikipedia.org/w/api.php";
  const query = new URLSearchParams({ action: "query", generator: "search", gsrsearch: search.slice(0, 200), gsrlimit: "3", prop: "pageimages", piprop: "thumbnail", pithumbsize: "500", pilicense: "any", format: "json" });
  try {
    const response = await fetch(`${api}?${query}`, { headers: { "User-Agent": "BracketNite/1.0 (https://bracketnite.com)" }, signal: AbortSignal.timeout(6000) });
    return response.ok ? pickPicture(await response.json() as Pages) : null;
  } catch { return null; }
}

/** Looks up many at once, a few at a time so Wikipedia isn't flooded. */
export async function findPictures(searches: { id: string; terms: string[] }[]): Promise<Record<string, Picture>> {
  const found: Record<string, Picture> = {}, queue = [...searches];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      for (const term of next.terms) { const picture = await findPicture(term); if (picture) { found[next.id] = picture; break; } }
    }
  }));
  return found;
}
