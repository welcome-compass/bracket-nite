import { track as vercelTrack } from "@vercel/analytics";

/** Browser helpers shared by the screens. */
export async function api<T = { ok: true }>(body?: unknown, query = ""): Promise<T> {
  const response = await fetch("/api" + query, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

const session = (key: string, value?: string) => {
  try { if (value !== undefined) sessionStorage.setItem(key, value); return sessionStorage.getItem(key); } catch { return null; }
};
/** The bracket that brought this visitor here, so a bracket they go on to make can be credited to it. */
export const referrer = (id?: string) => session("bn_ref", id);
export const savedDraft = (value?: string) => session("bn_draft", value);

/** Fire-and-forget product analytics, to our own events table and to Vercel Analytics. Never blocks or breaks the page. */
export function track(name: string, id?: string | null, via?: string) {
  try { vercelTrack(name, via ? { via } : undefined); } catch { /* analytics must never break the page */ }
  void fetch("/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "event", name, id, via, ref: referrer() }), keepalive: true }).catch(() => {});
}

/** Opens the phone's share sheet, or copies the link where there isn't one. */
export async function shareLink(link: { title: string; text: string; url: string }): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  if (typeof navigator.share === "function") {
    try { await navigator.share(link); return "shared"; } catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
  }
  try { await navigator.clipboard.writeText(`${link.text} ${link.url}`); return "copied"; } catch { return "failed"; }
}

/** Shares an image through the share sheet when the device can, otherwise downloads it. */
export async function shareImage(url: string, filename: string, text: string): Promise<"shared" | "saved" | "cancelled"> {
  const blob = await (await fetch(url)).blob();
  const file = new File([blob], filename, { type: "image/png" });
  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return "shared"; } catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
  }
  const href = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = href; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
  return "saved";
}

export function timeLeft(iso: string, now = Date.now()) {
  const minutes = Math.max(0, Math.round((Date.parse(iso) - now) / 60_000));
  if (minutes < 60) return minutes <= 1 ? "under a minute" : `${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} hours` : `${Math.round(hours / 24)} days`;
}
