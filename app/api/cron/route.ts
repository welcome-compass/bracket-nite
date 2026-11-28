import { pathOf, roundCount, roundName, settle, SITE } from "@/lib/brackets";
import { notify } from "@/lib/email";
import { currentRound } from "@/lib/engine";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";
const DAY = 24 * 3600_000;

/**
 * Daily, from Vercel Cron. Closes rounds whose deadline passed while nobody was looking,
 * and reminds people about rounds that close within a day.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const s = store();
  let closed = 0, reminded = 0;
  for (const id of await s.dueIds(new Date(Date.now() + DAY))) {
    try {
      const row = await s.find(id);
      if (!row) continue;
      const before = row.revision, t = (await settle(row)).data;
      if (row.revision !== before || t.status !== "active" || !t.roundEnds) { closed++; continue; }
      const to = await s.subscribers(id);
      if (t.hostNotify !== false) to.push(row.owner);
      const round = roundName(currentRound(t) ?? 0, roundCount(t));
      await notify(to, { subject: `Last call: ${round} closes soon in ${t.title}`, heading: "Voting closes soon.", body: `${round} of ${t.title} closes within a day. Get your votes in before the matchups are decided.`, url: SITE + pathOf(row), action: "Cast your votes" });
      reminded++;
    } catch (error) {
      console.error("cron", id, error);
    }
  }
  return Response.json({ ok: true, closed, reminded });
}
