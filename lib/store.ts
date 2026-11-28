import "server-only";

import { db } from "@/lib/supabase";
import { memoryStore } from "@/lib/store-memory";
import { championOf, upgrade, type Counts, type Picks, type Tournament } from "@/lib/engine";

export type Visibility = "unlisted" | "public";
export type Row = { id: string; owner: string; data: Tournament; revision: number; created: string; slug: string | null; visibility: Visibility };
export type Profile = { label: string; line: string };
export type Participant = { id: string; name: string; account: string | null; notify: boolean; picks: Picks | null; profile: Profile | null };
export type Listed = { id: string; slug: string | null; title: string; status: string; mode: string; entries: number; created: string; archived?: boolean };
export type AdminBracket = { id: string; slug: string | null; owner: string; title: string; status: string; mode: string; visibility: Visibility; archived: boolean; entries: number; pictures: number; players: number; comments: number; created: string };
/** One change made from /admin: who, what, when, and to which bracket. */
export type AdminAction = { at: string; admin: string; action: string; tournament?: string | null; title?: string | null; owner?: string | null; detail?: Record<string, unknown> | null };
export type AdminHost = { owner: string; brackets: number; players: number; latest: string };
export type PublicBracket = { id: string; slug: string; title: string; status: string; champion: string | null; entries: number; players: number; plays: number; created: string };
export type Reactions = { counts: Record<string, Record<string, number>>; notes: Record<string, { id: string; name: string; note: string }[]>; mine: Record<string, { kind: string; note: string | null }> };
export type Event = { name: string; tournament?: string | null; actor?: string | null; ref?: string | null; meta?: Record<string, unknown> };

/** Everything the app asks of the database. Supabase in production, memory for local runs without it. */
export interface Store {
  find(key: string): Promise<Row | null>;
  insert(row: Omit<Row, "created" | "revision">): Promise<void>;
  /** Writes only if nobody else saved first. False means reload and retry. */
  save(row: Row): Promise<boolean>;
  /** Deletes a bracket with its players, votes and reactions. */
  remove(id: string): Promise<void>;
  owned(owner: string): Promise<Listed[]>;
  joined(account: string): Promise<Listed[]>;
  publicBrackets(limit: number): Promise<PublicBracket[]>;
  dueIds(now: Date): Promise<string[]>;
  family(root: string): Promise<{ champion: string; wins: number }[]>;
  participant(tournament: string, by: { id?: string; account?: string | null; hash?: string | null }): Promise<Participant | null>;
  join(tournament: string, p: { id: string; name: string; account?: string; hash?: string; notify: boolean }): Promise<void>;
  patchParticipant(id: string, patch: Partial<Pick<Participant, "notify" | "picks" | "profile">>): Promise<void>;
  participantCount(tournament: string): Promise<number>;
  subscribers(tournament: string): Promise<string[]>;
  vote(tournament: string, match: string, participant: string, entry: string): Promise<void>;
  tally(tournament: string, matches: string[]): Promise<Record<string, Counts>>;
  votesOf(tournament: string, participant: string): Promise<Picks>;
  leaderboard(tournament: string, limit: number): Promise<{ id: string; name: string; score: number }[]>;
  react(tournament: string, match: string, participant: string, kind: string, note: string | null): Promise<void>;
  unreact(tournament: string, match: string, participant: string): Promise<void>;
  /** Counts for every matchup, recent comments, and one player's own reactions. */
  reactions(tournament: string, participant: string | null): Promise<Reactions>;
  log(event: Event): Promise<void>;
  countEvents(name: string, actor: string | null, since: Date): Promise<number>;
  /** Summaries for the admin page. */
  adminBrackets(limit: number): Promise<AdminBracket[]>;
  adminHosts(limit: number): Promise<AdminHost[]>;
  eventCounts(since: Date): Promise<Record<string, number>>;
  /** Admin accounts are rows in `admins`, or addresses in ADMIN_EMAILS. */
  isAdmin(email: string): Promise<boolean>;
  adminLog(entry: Omit<AdminAction, "at">): Promise<void>;
  adminActions(limit: number): Promise<AdminAction[]>;
}

export class DbError extends Error {}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID.test(value);
const SLUG = /^[a-z0-9-]{1,80}$/;

/** Columns kept beside `data` so lists, the gallery and the cron job can query without opening every bracket. */
export function columns(t: Tournament) {
  return {
    status: t.status,
    title: t.title,
    champion: championOf(t)?.name ?? null,
    root: t.root && isUuid(t.root) ? t.root : null,
    closes_at: t.status === "active" ? t.roundEnds ?? null : null,
  };
}

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new DbError(result.error.message);
  return result.data;
}

const ROW = "id,owner,data,revision,created,slug,visibility";
const PARTICIPANT = "id,name,account,notify,picks,profile";

const supabaseStore: Store = {
  async find(key) {
    const column = isUuid(key) ? "id" : SLUG.test(key) ? "slug" : null;
    if (!column) return null;
    const row = check(await db().from("tournaments").select(ROW).eq(column, key).maybeSingle<Row>());
    if (row) upgrade(row.data);
    return row;
  },
  async insert(row) {
    check(await db().from("tournaments").insert({ ...row, revision: 0, ...columns(row.data) }));
  },
  async save(row) {
    const { votes: _votes, participants: _participants, ...data } = row.data;
    void _votes; void _participants;
    const saved = check(await db().from("tournaments")
      .update({ data, revision: row.revision + 1, visibility: row.visibility, ...columns(row.data) })
      .eq("id", row.id).eq("revision", row.revision).select("id"));
    return (saved ?? []).length > 0;
  },
  async remove(id) {
    check(await db().from("tournaments").delete().eq("id", id));
  },
  async owned(owner) {
    const rows = check(await db().from("tournaments").select("id,slug,data,created").eq("owner", owner).order("created", { ascending: false }).limit(100));
    return (rows as Pick<Row, "id" | "slug" | "data" | "created">[]).map(r => ({ id: r.id, slug: r.slug, title: r.data.title, status: r.data.status, mode: r.data.mode, entries: r.data.entries.length, created: r.created, archived: !!r.data.archived }));
  },
  async joined(account) {
    return check(await db().rpc("bn_joined", { who: account })) as Listed[];
  },
  async publicBrackets(limit) {
    return check(await db().rpc("bn_public_brackets", { lim: limit })) as PublicBracket[];
  },
  async dueIds(now) {
    const rows = check(await db().from("tournaments").select("id").lte("closes_at", now.toISOString()).limit(200));
    return (rows as { id: string }[]).map(r => r.id);
  },
  async family(root) {
    return check(await db().rpc("bn_family", { family: root })) as { champion: string; wins: number }[];
  },
  async participant(tournament, by) {
    let query = db().from("participants").select(PARTICIPANT).eq("tournament_id", tournament);
    if (by.id) query = query.eq("id", by.id);
    else if (by.account) query = query.eq("account", by.account);
    else if (by.hash) query = query.eq("hash", by.hash);
    else return null;
    return check(await query.maybeSingle<Participant>());
  },
  async join(tournament, p) {
    check(await db().from("participants").insert({ id: p.id, tournament_id: tournament, name: p.name, account: p.account ?? null, hash: p.hash ?? null, notify: p.notify }));
  },
  async patchParticipant(id, patch) {
    check(await db().from("participants").update(patch).eq("id", id));
  },
  async participantCount(tournament) {
    const { count, error } = await db().from("participants").select("id", { count: "exact", head: true }).eq("tournament_id", tournament);
    if (error) throw new DbError(error.message);
    return count ?? 0;
  },
  async subscribers(tournament) {
    const rows = check(await db().from("participants").select("account").eq("tournament_id", tournament).eq("notify", true).not("account", "is", null).limit(1000));
    return (rows as { account: string }[]).map(r => r.account);
  },
  async vote(tournament, match, participant, entry) {
    check(await db().from("votes").upsert({ tournament_id: tournament, match_id: match, participant_id: participant, entry_id: entry }));
  },
  async tally(tournament, matches) {
    if (!matches.length) return {};
    const rows = check(await db().rpc("bn_tally", { tid: tournament, matches })) as { match_id: string; entry_id: string; votes: number }[];
    const out: Record<string, Counts> = {};
    for (const r of rows) (out[r.match_id] ??= {})[r.entry_id] = Number(r.votes);
    return out;
  },
  async votesOf(tournament, participant) {
    const rows = check(await db().from("votes").select("match_id,entry_id").eq("tournament_id", tournament).eq("participant_id", participant));
    return Object.fromEntries((rows as { match_id: string; entry_id: string }[]).map(r => [r.match_id, r.entry_id]));
  },
  async leaderboard(tournament, limit) {
    const rows = check(await db().rpc("bn_leaderboard", { tid: tournament, lim: limit })) as { participant_id: string; name: string; score: number }[];
    return rows.map(r => ({ id: r.participant_id, name: r.name, score: Number(r.score) }));
  },
  async react(tournament, match, participant, kind, note) {
    check(await db().from("reactions").upsert({ tournament_id: tournament, match_id: match, participant_id: participant, kind, note }));
  },
  async unreact(tournament, match, participant) {
    check(await db().from("reactions").delete().eq("tournament_id", tournament).eq("match_id", match).eq("participant_id", participant));
  },
  async reactions(tournament, participant) {
    const [counts, notes, mine] = await Promise.all([
      db().rpc("bn_reactions", { tid: tournament }),
      db().rpc("bn_notes", { tid: tournament, lim: 300 }),
      participant ? db().from("reactions").select("match_id,kind,note").eq("tournament_id", tournament).eq("participant_id", participant) : { data: [], error: null },
    ]);
    const out: Reactions = { counts: {}, notes: {}, mine: {} };
    for (const r of check(counts) as { match_id: string; kind: string; total: number }[]) (out.counts[r.match_id] ??= {})[r.kind] = Number(r.total);
    for (const r of check(notes) as { match_id: string; participant_id: string; name: string; note: string }[]) (out.notes[r.match_id] ??= []).push({ id: r.participant_id, name: r.name, note: r.note });
    for (const r of check(mine) as { match_id: string; kind: string; note: string | null }[]) out.mine[r.match_id] = { kind: r.kind, note: r.note };
    return out;
  },
  async log(event) {
    check(await db().from("events").insert({ name: event.name, tournament_id: event.tournament ?? null, actor: event.actor ?? null, ref: event.ref && isUuid(event.ref) ? event.ref : null, meta: event.meta ?? null }));
  },
  async countEvents(name, actor, since) {
    let query = db().from("events").select("id", { count: "exact", head: true }).eq("name", name).gte("at", since.toISOString());
    if (actor) query = query.eq("actor", actor);
    const { count, error } = await query;
    if (error) throw new DbError(error.message);
    return count ?? 0;
  },
  async adminBrackets(limit) {
    const rows = check(await db().rpc("bn_admin_brackets", { lim: limit })) as AdminBracket[];
    return rows.map(r => ({ ...r, players: Number(r.players), comments: Number(r.comments) }));
  },
  async adminHosts(limit) {
    const rows = check(await db().rpc("bn_admin_hosts", { lim: limit })) as AdminHost[];
    return rows.map(r => ({ ...r, brackets: Number(r.brackets), players: Number(r.players) }));
  },
  async eventCounts(since) {
    const rows = check(await db().rpc("bn_event_counts", { since: since.toISOString() })) as { name: string; total: number }[];
    return Object.fromEntries(rows.map(r => [r.name, Number(r.total)]));
  },
  async isAdmin(email) {
    if (listedAdmin(email)) return true;
    return (check(await db().from("admins").select("email").eq("email", email.toLowerCase()).limit(1)) as unknown[]).length > 0;
  },
  async adminLog(entry) {
    check(await db().from("admin_log").insert({ admin: entry.admin, action: entry.action, tournament_id: entry.tournament ?? null, title: entry.title ?? null, owner: entry.owner ?? null, detail: entry.detail ?? null }));
  },
  async adminActions(limit) {
    const rows = check(await db().from("admin_log").select("at, admin, action, tournament_id, title, owner, detail").order("at", { ascending: false }).limit(limit)) as (AdminAction & { tournament_id: string | null })[];
    return rows.map(({ tournament_id, ...r }) => ({ ...r, tournament: tournament_id }));
  },
};

/** ADMIN_EMAILS is an optional comma-separated list, alongside the `admins` table. */
export const listedAdmin = (email: string) => (process.env.ADMIN_EMAILS || "").toLowerCase().split(",").map(e => e.trim()).filter(Boolean).includes(email.toLowerCase());

/** `BN_STORE=memory` runs the app without Supabase. Never in production. */
export function store(): Store {
  return process.env.BN_STORE === "memory" && process.env.NODE_ENV !== "production" ? memoryStore() : supabaseStore;
}
