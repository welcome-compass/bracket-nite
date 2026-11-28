import "server-only";

import { after } from "next/server";
import { aiReady } from "@/lib/ai";
import { notify } from "@/lib/email";
import { championOf, closeRound, compare, currentRound, due, predictionsOpen, publicView, ready, recapOf, scorePicks, type Tournament } from "@/lib/engine";
import { store, type Row } from "@/lib/store";

export const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://bracketnite.com").replace(/\/$/, "");
export const pathOf = (row: Pick<Row, "id" | "slug">) => "/b/" + (row.slug || row.id);

export function roundName(round: number, rounds: number) {
  if (round === rounds - 1) return "The final";
  if (round === rounds - 2) return "Semifinals";
  if (round === rounds - 3) return "Quarterfinals";
  return round === 0 ? "Opening round" : "Round " + (round + 1);
}
export const roundCount = (t: Pick<Tournament, "matches">) => (t.matches.at(-1)?.round ?? 0) + 1;

export function slugFor(title: string) {
  const words = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "");
  const tail = Array.from(crypto.getRandomValues(new Uint8Array(5)), b => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
  return (words ? words + "-" : "") + tail;
}

export async function hash(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
}

/** Emails the host and subscribed players when a round opens or a champion is crowned. Runs after the response. */
export function announceProgress(row: Row, roundBefore: number | null) {
  const t = row.data, champion = championOf(t), round = currentRound(t);
  if (!champion && (round === null || round === roundBefore)) return;
  after(async () => {
    const to = await store().subscribers(row.id);
    if (t.hostNotify !== false) to.push(row.owner);
    const url = SITE + pathOf(row);
    await notify(to, champion
      ? { subject: `${champion.name} wins ${t.title}`, heading: `${champion.name} takes the cup.`, body: `${t.title} has a champion. See how every matchup went, and how your picks held up.`, url, action: "See the results" }
      : { subject: `${roundName(round!, roundCount(t))} is open: ${t.title}`, heading: `${roundName(round!, roundCount(t))} is open.`, body: `New matchups are ready in ${t.title}.${t.roundEnds ? " Voting closes " + new Date(t.roundEnds).toUTCString().slice(0, 22) + " UTC." : ""}`, url, action: "Cast your votes" });
  });
}

/** Closes a round whose deadline has passed. Any request for the bracket may trigger it; only one wins the save. */
export async function settle(row: Row): Promise<Row> {
  for (let attempt = 0; attempt < 3 && due(row.data); attempt++) {
    const t = row.data, before = currentRound(t);
    const open = t.matches.filter(m => m.round === before && ready(m)).map(m => m.id);
    closeRound(t, await store().tally(row.id, open));
    if (await store().save(row)) {
      row.revision++;
      announceProgress(row, before);
      if (t.status === "complete") after(() => store().log({ name: "complete", tournament: row.id }));
      return row;
    }
    const fresh = await store().find(row.id);
    if (!fresh) break;
    row = fresh;
  }
  return row;
}

export type Identity = { account: string | null; secret: string };
export async function identify(row: Row, who: Identity) {
  const s = store();
  return (who.account ? await s.participant(row.id, { account: who.account }) : null)
    || (who.secret ? await s.participant(row.id, { hash: await hash(who.secret) }) : null);
}

/** Everything the bracket page shows one viewer. */
export async function viewFor(row: Row, who: Identity) {
  const s = store(), t = row.data, host = !!who.account && who.account === row.owner;
  const group = t.mode === "group", open = group && t.status === "active" ? t.matches.filter(ready).map(m => m.id) : [];
  const [me, tally, players, source, family] = await Promise.all([
    identify(row, who),
    s.tally(row.id, open),
    group ? s.participantCount(row.id) : 0,
    t.source ? s.find(t.source) : null,
    t.status === "complete" && (row.visibility === "public" || t.root) ? s.family(t.root || row.id) : [],
  ]);
  const [myVotes, reactions] = await Promise.all([
    me && group ? s.votesOf(row.id, me.id) : {},
    group && t.status !== "draft" ? s.reactions(row.id, me?.id ?? null) : null,
  ]);
  // Comments on a public bracket are only shown when they were checked on the way in.
  const showNotes = row.visibility !== "public" || aiReady();
  const voters = Object.fromEntries(Object.entries(tally).map(([match, counts]) => [match, Object.values(counts).reduce((a, b) => a + b, 0)]));
  const matchup = source && source.data.status !== "draft" ? compare(t, source.data) : null;
  const view = publicView(t, { host, participant: me ? { id: me.id, name: me.name } : null, myVotes, voters });
  return {
    id: row.id, slug: row.slug, path: pathOf(row), revision: row.revision, visibility: row.visibility,
    ...view,
    matches: view.matches.map(m => ({ ...m, reactions: reactions?.counts[m.id] ?? {}, myReaction: reactions?.mine[m.id] ?? null, notes: m.closed && showNotes ? (reactions?.notes[m.id] ?? []).slice(0, 12) : [] })),
    notesAllowed: showNotes,
    participantCount: players,
    hostNotify: host ? t.hostNotify !== false : undefined,
    me: me ? { id: me.id, notify: me.notify, account: !!me.account, profile: me.profile, picks: me.picks, score: me.picks ? scorePicks(t, me.picks) : null, recap: group ? recapOf(t, myVotes) : null } : null,
    predictionsOpen: predictionsOpen(t),
    original: source && source.data.status !== "draft" ? { title: source.data.title, path: pathOf(source), ...matchup } : null,
    family: family.length && family.reduce((sum, f) => sum + f.wins, 0) > 1 ? family.slice(0, 5) : null,
    ai: aiReady(),
  };
}
export type BracketView = Awaited<ReturnType<typeof viewFor>>;
