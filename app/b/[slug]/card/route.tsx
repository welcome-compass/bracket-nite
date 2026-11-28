import { bracketCard, bracketSize, championCard, pictures, png, recapCard } from "@/lib/cards";
import { championOf, recapOf } from "@/lib/engine";
import { isUuid, store } from "@/lib/store";

export const dynamic = "force-dynamic";
const missing = () => new Response("Not found", { status: 404 });

/** Downloadable share images: ?kind=champion, ?kind=bracket, or ?kind=recap&p=<player id>. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const row = await store().find((await params).slug);
  if (!row || row.data.status === "draft") return missing();
  const t = row.data, query = new URL(req.url).searchParams, kind = query.get("kind");
  if (kind === "bracket") { const { width, height } = bracketSize(t); return png(bracketCard(t), width, height); }
  if (kind === "recap") {
    const id = query.get("p") || "";
    const player = isUuid(id) ? await store().participant(row.id, { id }) : null;
    if (!player) return missing();
    return png(recapCard(t, player, recapOf(t, await store().votesOf(row.id, player.id))), 1080, 1920);
  }
  const champion = championOf(t);
  return champion ? png(championCard(t, await pictures(t, [champion.id])), 1080, 1920) : missing();
}
