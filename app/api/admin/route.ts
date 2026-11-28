import { pathOf } from "@/lib/brackets";
import { readSession } from "@/lib/auth";
import { DbError, isUuid, store } from "@/lib/store";

export const dynamic = "force-dynamic";
const DAY = 24 * 3600_000;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });

/**
 * The admin page and API open only to designated accounts: a signed-in email listed in the
 * `admins` table (or ADMIN_EMAILS). Everyone else learns nothing about what is behind it.
 */
async function admit(): Promise<{ admin: string } | Response> {
  const session = await readSession();
  if (!session) return json({ error: "Sign in to open the admin page." }, 401);
  if (!(await store().isAdmin(session.email))) return json({ error: "This account does not have admin access.", email: session.email }, 403);
  return { admin: session.email };
}

/** The overview, or with ?id= one bracket's pictures and comments for review. */
export async function GET(req: Request) {
  try {
    const who = await admit();
    if (who instanceof Response) return who;
    const s = store(), id = new URL(req.url).searchParams.get("id");
    if (!id) {
      const now = Date.now();
      const [brackets, hosts, week, month, log] = await Promise.all([s.adminBrackets(200), s.adminHosts(200), s.eventCounts(new Date(now - 7 * DAY)), s.eventCounts(new Date(now - 30 * DAY)), s.adminActions(100)]);
      return json({ admin: who.admin, brackets, hosts, week, month, log });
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

/** Moderation: delete or unlist a bracket, or remove one picture or comment. Each change is logged against the admin who made it. */
export async function POST(req: Request) {
  try {
    if (req.headers.get("origin") !== new URL(req.url).origin) return json({ error: "Please use the admin page to make changes." }, 403);
    const who = await admit();
    if (who instanceof Response) return who;
    const body = await req.json() as Record<string, unknown>, s = store(), id = String(body.id || "");
    if (!isUuid(id)) return json({ error: "Bracket not found." }, 404);
    for (let attempt = 0; attempt < 3; attempt++) {
      const row = await s.find(id);
      if (!row) return json({ error: "Bracket not found." }, 404);
      const record = (detail?: Record<string, unknown>) => s.adminLog({ admin: who.admin, action: String(body.action), tournament: row.id, title: row.data.title, owner: row.owner, detail });
      if (body.action === "comment") {
        const participant = String(body.participant), match = String(body.match);
        if (!isUuid(participant)) return json({ error: "Comment not found." }, 404);
        const note = (await s.reactions(row.id, null)).notes[match]?.find(n => n.id === participant);
        if (!note) return json({ error: "Comment not found." }, 404);
        await s.unreact(id, match, participant);
        await record({ player: note.name, comment: note.note });
        return json({ ok: true });
      }
      if (body.action === "delete") {
        await s.remove(id);
        await record({ status: row.data.status, visibility: row.visibility });
        await s.log({ name: "admin_delete", meta: { status: row.data.status } });
        return json({ ok: true });
      }
      let detail: Record<string, unknown> | undefined;
      if (body.action === "unlist") row.visibility = "unlisted";
      else if (body.action === "picture") {
        const entry = row.data.entries.find(e => e.id === body.entry);
        if (!entry) return json({ error: "Entry not found." }, 404);
        detail = { entry: entry.name, page: entry.image?.page };
        delete entry.image;
      } else return json({ error: "Unknown action." }, 400);
      if (await s.save(row)) { await record(detail); return json({ ok: true }); }
    }
    return json({ error: "The bracket changed while saving. Please try again." }, 409);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof DbError ? "Could not save. Please try again." : "Could not do that." }, 500);
  }
}
