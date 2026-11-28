import { pathOf } from "@/lib/brackets";
import { safeEqual } from "@/lib/session-token";
import { DbError, isUuid, store } from "@/lib/store";

export const dynamic = "force-dynamic";
const DAY = 24 * 3600_000;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });

/** The admin page and API open only to whoever holds ADMIN_TOKEN. Without the variable set, they are off. */
function refuse(req: Request) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return json({ error: "Set ADMIN_TOKEN to use the admin page." }, 503);
  return safeEqual(req.headers.get("authorization") ?? "", `Bearer ${token}`) ? null : json({ error: "That admin token was not accepted." }, 401);
}

/** The overview, or with ?id= one bracket's pictures and comments for review. */
export async function GET(req: Request) {
  try {
    const refused = refuse(req);
    if (refused) return refused;
    const s = store(), id = new URL(req.url).searchParams.get("id");
    if (!id) {
      const now = Date.now();
      const [brackets, hosts, week, month] = await Promise.all([s.adminBrackets(200), s.adminHosts(200), s.eventCounts(new Date(now - 7 * DAY)), s.eventCounts(new Date(now - 30 * DAY))]);
      return json({ brackets, hosts, week, month });
    }
    const row = await s.find(id);
    if (!row) return json({ error: "Bracket not found." }, 404);
    const t = row.data, name = (entry: string | null) => t.entries.find(e => e.id === entry)?.name || "?";
    const notes = (await s.reactions(row.id, null)).notes;
    return json({
      id: row.id, title: t.title, owner: row.owner, path: pathOf(row),
      pictures: t.entries.filter(e => e.image).map(e => ({ entry: e.id, name: e.name, ...e.image! })),
      comments: Object.entries(notes).flatMap(([match, list]) => {
        const m = t.matches.find(x => x.id === match);
        return list.map(n => ({ match, matchup: m ? `${name(m.a)} vs. ${name(m.b)}` : match, participant: n.id, name: n.name, note: n.note }));
      }),
    });
  } catch (error) {
    console.error(error);
    return json({ error: "Could not load. Please try again." }, 500);
  }
}

/** Moderation: delete or unlist a bracket, or remove one picture or comment. */
export async function POST(req: Request) {
  try {
    if (req.headers.get("origin") !== new URL(req.url).origin) return json({ error: "Please use the admin page to make changes." }, 403);
    const refused = refuse(req);
    if (refused) return refused;
    const body = await req.json() as Record<string, unknown>, s = store(), id = String(body.id || "");
    if (!isUuid(id)) return json({ error: "Bracket not found." }, 404);
    if (body.action === "comment") {
      if (!isUuid(String(body.participant))) return json({ error: "Comment not found." }, 404);
      await s.unreact(id, String(body.match), String(body.participant));
      return json({ ok: true });
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const row = await s.find(id);
      if (!row) return json({ error: "Bracket not found." }, 404);
      if (body.action === "delete") { await s.remove(id); await s.log({ name: "admin_delete", meta: { status: row.data.status } }); return json({ ok: true }); }
      if (body.action === "unlist") row.visibility = "unlisted";
      else if (body.action === "picture") {
        const entry = row.data.entries.find(e => e.id === body.entry);
        if (!entry) return json({ error: "Entry not found." }, 404);
        delete entry.image;
      } else return json({ error: "Unknown action." }, 400);
      if (await s.save(row)) return json({ ok: true });
    }
    return json({ error: "The bracket changed while saving. Please try again." }, 409);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof DbError ? "Could not save. Please try again." : "Could not do that." }, 500);
  }
}
