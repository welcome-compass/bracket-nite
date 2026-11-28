import { readSession } from "@/lib/auth";
import { aiReady, draftBracket } from "@/lib/ai";
import { hash } from "@/lib/brackets";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";
const HOUR = 3600_000;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });

/** Drafts a bracket from a topic or a pasted list. Open to visitors, so it is rate limited per person and overall. */
export async function POST(req: Request) {
  try {
    if (req.headers.get("origin") !== new URL(req.url).origin) return json({ error: "Please use this app to make changes." }, 403);
    if (!aiReady()) return json({ error: "Bracket suggestions are not available right now." }, 503);
    const body = await req.json() as { topic?: unknown; paste?: unknown; count?: unknown };
    const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 120) : "";
    const paste = typeof body.paste === "string" ? body.paste.trim().slice(0, 6000) : "";
    if (!topic && !paste) return json({ error: "Tell us what the bracket is about." }, 400);
    const count = [4, 8, 16, 32].includes(Number(body.count)) ? Number(body.count) : 16;

    const account = (await readSession())?.email || null, s = store();
    const actor = (await hash((account || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown") + "|" + (process.env.SESSION_SECRET || ""))).slice(0, 24);
    const [mine, everyone] = await Promise.all([
      s.countEvents("ai_draft", actor, new Date(Date.now() - HOUR)),
      s.countEvents("ai_draft", null, new Date(Date.now() - 24 * HOUR)),
    ]);
    if (mine >= (account ? 30 : 6)) return json({ error: "That’s a lot of brackets. Try again in an hour, or type your own list." }, 429);
    if (everyone >= 3000) return json({ error: "Suggestions are resting for today. Type your own list for now." }, 429);
    await s.log({ name: "ai_draft", actor, meta: { kind: paste ? "paste" : "topic" } });

    const draft = await draftBracket(paste ? { paste, count } : { topic, count });
    if (!draft) return json({ error: "We couldn’t draft that one. Try different words, or type your own list." }, 502);
    if (!draft.ok) return json({ error: "We can’t make a bracket for that. Try another topic." }, 400);
    return json({ title: draft.title, entries: draft.entries });
  } catch (error) {
    console.error(error);
    return json({ error: "We couldn’t draft that one. Please try again." }, 500);
  }
}
