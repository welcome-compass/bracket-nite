import { points, type Counts, type Picks } from "@/lib/engine";
import { columns, isUuid, listedAdmin, type AdminAction, type AdminBracket, type Event, type Participant, type Reactions, type Row, type Store } from "@/lib/store";

type StoredParticipant = Participant & { tournament: string; hash: string | null; created: number };
type Memory = { rows: Map<string, Row>; participants: StoredParticipant[]; votes: Map<string, string>; reactions?: Map<string, { kind: string; note: string | null }>; events: (Event & { at: number })[]; adminLog?: AdminAction[] };

const clone = <T,>(value: T): T => structuredClone(value);
const strip = ({ tournament: _t, hash: _h, created: _c, ...p }: StoredParticipant): Participant => { void _t; void _h; void _c; return p; };

/** In-process stand-in for Supabase, for local runs and end-to-end checks. Data is lost on restart. */
export function memoryStore(): Store {
  const g = globalThis as { __bnMemory?: Memory };
  const m: Memory = (g.__bnMemory ??= { rows: new Map(), participants: [], votes: new Map(), events: [] });
  const listed = (r: Row) => ({ id: r.id, slug: r.slug, title: r.data.title, status: r.data.status, mode: r.data.mode, entries: r.data.entries.length, created: r.created, archived: !!r.data.archived });
  const players = (id: string) => m.participants.filter(p => p.tournament === id);
  return {
    async find(key) {
      const row = isUuid(key) ? m.rows.get(key) : [...m.rows.values()].find(r => r.slug === key);
      return row ? clone(row) : null;
    },
    async insert(row) {
      m.rows.set(row.id, clone({ ...row, revision: 0, created: new Date().toISOString() }));
    },
    async save(row) {
      const current = m.rows.get(row.id);
      if (!current || current.revision !== row.revision) return false;
      m.rows.set(row.id, clone({ ...row, revision: row.revision + 1 }));
      return true;
    },
    async remove(id) {
      m.rows.delete(id);
      m.participants = m.participants.filter(p => p.tournament !== id);
      for (const map of [m.votes, m.reactions]) for (const key of [...(map?.keys() ?? [])]) if (key.startsWith(id + "|")) map!.delete(key);
    },
    async owned(owner) {
      return [...m.rows.values()].filter(r => r.owner === owner).reverse().map(listed);
    },
    async joined(account) {
      return m.participants.filter(p => p.account === account).map(p => m.rows.get(p.tournament)!).filter(r => r.owner !== account).map(listed);
    },
    async publicBrackets(limit) {
      return [...m.rows.values()].filter(r => r.visibility === "public" && r.data.status !== "draft" && r.slug).map(r => ({
        id: r.id, slug: r.slug!, title: r.data.title, status: r.data.status, champion: columns(r.data).champion, entries: r.data.entries.length,
        players: players(r.id).length, plays: [...m.rows.values()].filter(c => c.data.root === r.id).length, created: r.created,
      })).sort((a, b) => b.plays - a.plays || b.players - a.players).slice(0, limit);
    },
    async dueIds(now) {
      return [...m.rows.values()].filter(r => { const at = columns(r.data).closes_at; return at && Date.parse(at) <= now.getTime(); }).map(r => r.id);
    },
    async family(root) {
      const wins: Record<string, number> = {};
      for (const r of m.rows.values()) { const c = columns(r.data).champion; if (c && (r.id === root || r.data.root === root)) wins[c] = (wins[c] || 0) + 1; }
      return Object.entries(wins).map(([champion, n]) => ({ champion, wins: n })).sort((a, b) => b.wins - a.wins);
    },
    async participant(tournament, by) {
      const found = players(tournament).find(p => by.id ? p.id === by.id : by.account ? p.account === by.account : by.hash ? p.hash === by.hash : false);
      return found ? clone(strip(found)) : null;
    },
    async join(tournament, p) {
      m.participants.push({ id: p.id, name: p.name, account: p.account ?? null, hash: p.hash ?? null, notify: p.notify, picks: null, profile: null, tournament, created: Date.now() });
    },
    async patchParticipant(id, patch) {
      Object.assign(m.participants.find(p => p.id === id) ?? {}, clone(patch));
    },
    async participantCount(tournament) {
      return players(tournament).length;
    },
    async subscribers(tournament) {
      return players(tournament).filter(p => p.notify && p.account).map(p => p.account!);
    },
    async vote(tournament, match, participant, entry) {
      m.votes.set([tournament, match, participant].join("|"), entry);
    },
    async tally(tournament, matches) {
      const out: Record<string, Counts> = {};
      for (const [key, entry] of m.votes) {
        const [t, match] = key.split("|");
        if (t === tournament && matches.includes(match)) (out[match] ??= {})[entry] = (out[match][entry] || 0) + 1;
      }
      return out;
    },
    async votesOf(tournament, participant) {
      const out: Picks = {};
      for (const [key, entry] of m.votes) { const [t, match, p] = key.split("|"); if (t === tournament && p === participant) out[match] = entry; }
      return out;
    },
    async leaderboard(tournament, limit) {
      const decided = m.rows.get(tournament)?.data.matches.filter(x => x.closed && !x.bye) ?? [];
      return players(tournament).filter(p => p.picks).map(p => ({ id: p.id, name: p.name, created: p.created, score: decided.reduce((sum, x) => sum + (p.picks![x.id] === x.winner ? points(x.round) : 0), 0) }))
        .sort((a, b) => b.score - a.score || a.created - b.created).slice(0, limit).map(({ id, name, score }) => ({ id, name, score }));
    },
    async react(tournament, match, participant, kind, note) {
      (m.reactions ??= new Map()).set([tournament, match, participant].join("|"), { kind, note });
    },
    async unreact(tournament, match, participant) {
      m.reactions?.delete([tournament, match, participant].join("|"));
    },
    async reactions(tournament, participant) {
      const out: Reactions = { counts: {}, notes: {}, mine: {} };
      for (const [key, r] of [...(m.reactions ?? [])].reverse()) {
        const [t, match, who] = key.split("|");
        if (t !== tournament) continue;
        (out.counts[match] ??= {})[r.kind] = (out.counts[match][r.kind] || 0) + 1;
        if (r.note) (out.notes[match] ??= []).push({ id: who, name: m.participants.find(p => p.id === who)?.name || "", note: r.note });
        if (who === participant) out.mine[match] = r;
      }
      return out;
    },
    async log(event) {
      m.events.push({ ...event, at: Date.now() });
    },
    async adminBrackets(limit) {
      return [...m.rows.values()].reverse().slice(0, limit).map((r): AdminBracket => ({
        id: r.id, slug: r.slug, owner: r.owner, title: r.data.title, status: r.data.status, mode: r.data.mode, visibility: r.visibility, archived: !!r.data.archived,
        entries: r.data.entries.length, pictures: r.data.entries.filter(e => e.image).length, players: players(r.id).length,
        comments: [...(m.reactions ?? [])].filter(([key, x]) => key.startsWith(r.id + "|") && x.note).length, created: r.created,
      }));
    },
    async adminHosts(limit) {
      const hosts = new Map<string, { owner: string; brackets: number; players: number; latest: string }>();
      for (const r of m.rows.values()) {
        const h = hosts.get(r.owner) ?? { owner: r.owner, brackets: 0, players: 0, latest: r.created };
        h.brackets++; h.players += players(r.id).length; if (r.created > h.latest) h.latest = r.created;
        hosts.set(r.owner, h);
      }
      return [...hosts.values()].sort((a, b) => b.latest.localeCompare(a.latest)).slice(0, limit);
    },
    async eventCounts(since) {
      const out: Record<string, number> = {};
      for (const e of m.events) if (e.at >= since.getTime()) out[e.name] = (out[e.name] || 0) + 1;
      return out;
    },
    async isAdmin(email) {
      return listedAdmin(email);
    },
    async adminLog(entry) {
      (m.adminLog ??= []).unshift({ ...entry, at: new Date().toISOString() });
    },
    async adminActions(limit) {
      return (m.adminLog ?? []).slice(0, limit);
    },
    async countEvents(name, actor, since) {
      return m.events.filter(e => e.name === name && e.at >= since.getTime() && (!actor || e.actor === actor)).length;
    },
  };
}
