import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ReactElement, ReactNode } from "react";
import { roundCount, roundName } from "@/lib/brackets";
import { championOf, ready, seedOf, verdicts, type Match, type Recap, type Tournament } from "@/lib/engine";
import { wikimediaUrl } from "@/lib/wiki";

/** Share images, drawn from a bracket's own data in the scorecard style. No stored files. */
const C = { navy: "#1d304e", blue: "#2859c5", gold: "#efbf50", ground: "#e9edf1", paper: "#fafbf9", ink: "#20324e", muted: "#59697e", line: "#c7d0dc", wash: "#fbf2d9", pale: "#d0dbec" };
let serif: Promise<Buffer> | null = null;
const font = () => (serif ??= readFile(join(process.cwd(), "assets/DMSerifDisplay-Regular.ttf")));

export async function png(node: ReactElement, width: number, height: number) {
  return new ImageResponse(node, {
    width, height,
    fonts: [{ name: "Serif", data: await font(), style: "normal", weight: 400 }],
    headers: { "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=600" },
  });
}

export type Pics = Record<string, string>;
/** Entry pictures inlined for the renderer. A slow, missing or odd image is skipped so a card never breaks. */
export async function pictures(t: Tournament, ids: (string | null | undefined)[]): Promise<Pics> {
  const out: Pics = {};
  await Promise.all(t.entries.filter(e => e.image && ids.includes(e.id)).map(async e => {
    try {
      const url = wikimediaUrl(e.image!.url);
      if (!url) return;
      const response = await fetch(url, { headers: { "User-Agent": "BracketNite/1.0 (https://bracketnite.com)" }, signal: AbortSignal.timeout(2500) });
      const type = response.headers.get("content-type")?.split(";")[0] || "";
      if (!response.ok || !["image/jpeg", "image/png"].includes(type)) return;
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length <= 3_000_000) out[e.id] = `data:${type};base64,${bytes.toString("base64")}`;
    } catch { /* no picture on this card */ }
  }));
  return out;
}
/** The entries a link preview shows: the champion, or the matchup being played. */
export function previewEntries(t: Tournament) {
  const champion = championOf(t), live = t.matches.find(ready);
  return champion ? [champion.id] : live ? [live.a, live.b] : [];
}
// eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a PNG, not served as HTML
const Pic = ({ src, size, gold }: { src: string; size: number; gold?: boolean }) => <img src={src} width={size} height={size} style={{ objectFit: "cover", borderRadius: 10, border: gold ? "3px solid #c6a24b" : `2px solid ${C.line}` }} />;

const nameOf = (t: Tournament, id: string | null) => t.entries.find(e => e.id === id)?.name || "";
/** Shrinks type so long names still fit. */
const fit = (text: string, big: number, small: number, at = 18) => Math.round(Math.max(small, Math.min(big, big * at / Math.max(text.length, 1))));

function Sheet({ label, status, children, scale = 1 }: { label: string; status: string; children: ReactNode; scale?: number }) {
  return <div style={{ width: "100%", height: "100%", display: "flex", background: C.ground, padding: 36 * scale }}>
    <div style={{ flex: 1, display: "flex", flexDirection: "column", background: C.paper, border: `2px solid ${C.ink}`, borderRadius: 10, boxShadow: `8px 8px 0 ${C.line}`, overflow: "hidden" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: C.navy, color: "#fff", padding: `${22 * scale}px ${32 * scale}px`, fontSize: 24 * scale }}>
        <div style={{ display: "flex", alignItems: "center", fontWeight: 700, letterSpacing: 3 }}>
          <div style={{ width: 16 * scale, height: 16 * scale, background: C.gold, borderRadius: 3, marginRight: 14 * scale }} />{label}
        </div>
        <div style={{ display: "flex", color: C.pale }}>{status}</div>
      </div>
      {children}
    </div>
  </div>;
}

function Seed({ n, gold, size = 54 }: { n: number; gold?: boolean; size?: number }) {
  return <div style={{ width: size, height: size, borderRadius: size, display: "flex", alignItems: "center", justifyContent: "center", background: gold ? C.gold : C.navy, color: gold ? C.navy : "#fff", fontFamily: "Serif", fontSize: size * .5 }}>{n}</div>;
}

function Contender({ t, id, caption, pic }: { t: Tournament; id: string; caption: string; pic?: string }) {
  const name = nameOf(t, id);
  return <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#fff", border: `2px solid ${C.line}`, borderRadius: 8, padding: 28 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}><Seed n={seedOf(t, id)} />{pic && <Pic src={pic} size={150} />}</div>
    <div style={{ display: "flex", fontFamily: "Serif", fontSize: fit(name, pic ? 56 : 68, 34, 14), lineHeight: 1.05, color: C.ink }}>{name}</div>
    <div style={{ display: "flex", fontSize: 22, color: C.muted }}>{caption}</div>
  </div>;
}

/** The link preview: the champion, the matchup being voted on, or the title. */
export function preview(t: Tournament, pics: Pics = {}) {
  const champion = championOf(t), rounds = roundCount(t);
  const live = t.matches.find(ready);
  const status = champion ? "Champion crowned" : live ? `${roundName(live.round, rounds)} · ${t.mode === "group" ? "Voting open" : "In play"}` : `${t.entries.length} contenders`;
  return <Sheet label="BRACKET NITE" status={status}>
    {champion ? <div style={{ flex: 1, display: "flex", alignItems: "center", padding: "0 56px", background: C.wash }}>
      {pics[champion.id] ? <div style={{ display: "flex", marginRight: 44 }}><Pic src={pics[champion.id]} size={260} gold /></div>
        : <div style={{ width: 150, height: 150, borderRadius: 150, background: C.gold, border: "3px solid #c6a24b", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Serif", fontSize: 84, color: C.navy, marginRight: 44 }}>1</div>}
      <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 24, letterSpacing: 4, color: C.muted }}>THE CHAMPION</div>
        <div style={{ display: "flex", fontFamily: "Serif", fontSize: fit(champion.name, 104, 48, 14), lineHeight: 1.05, color: C.ink, margin: "10px 0 18px" }}>{champion.name}</div>
        <div style={{ display: "flex", fontSize: 28, color: C.muted }}>{t.title} · {t.entries.length} contenders</div>
      </div>
    </div> : live ? <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "30px 36px 34px" }}>
      <div style={{ display: "flex", fontFamily: "Serif", fontSize: fit(t.title, 44, 30, 34), color: C.ink, marginBottom: 22 }}>{t.title}</div>
      <div style={{ flex: 1, display: "flex", alignItems: "stretch" }}>
        <Contender t={t} id={live.a!} pic={pics[live.a!]} caption={t.entries.find(e => e.id === live.a)?.tag || "Contender"} />
        <div style={{ width: 84, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Serif", fontSize: 32, color: C.muted }}>vs.</div>
        <Contender t={t} id={live.b!} pic={pics[live.b!]} caption={t.entries.find(e => e.id === live.b)?.tag || "Contender"} />
      </div>
    </div> : <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 56px" }}>
      <div style={{ display: "flex", fontFamily: "Serif", fontSize: fit(t.title, 96, 48, 20), lineHeight: 1.05, color: C.ink }}>{t.title}</div>
      <div style={{ display: "flex", fontSize: 30, color: C.muted, marginTop: 24 }}>{t.entries.length} contenders. One champion.</div>
    </div>}
  </Sheet>;
}

const Foot = () => <div style={{ display: "flex", justifyContent: "space-between", padding: "30px 48px", borderTop: `2px solid ${C.line}`, fontSize: 30, color: C.muted }}>
  <div style={{ display: "flex", color: C.ink, fontWeight: 700 }}>bracketnite.com</div>
  <div style={{ display: "flex" }}>Make your own bracket</div>
</div>;

function Fact({ label, value }: { label: string; value: string }) {
  return <div style={{ display: "flex", flexDirection: "column", padding: "30px 0", borderTop: `2px solid ${C.line}` }}>
    <div style={{ display: "flex", fontSize: 26, letterSpacing: 3, color: C.muted }}>{label}</div>
    <div style={{ display: "flex", fontFamily: "Serif", fontSize: fit(value, 58, 36, 26), color: C.ink, marginTop: 8, lineHeight: 1.12 }}>{value}</div>
  </div>;
}

/** Tall card for stories: the champion and the road it took. */
export function championCard(t: Tournament, pics: Pics = {}) {
  const champion = championOf(t)!, rounds = roundCount(t);
  const road = t.matches.filter(m => m.winner === champion.id && !m.bye);
  const notable = t.matches.map(m => ({ m, v: verdicts(t, m) })).filter(x => x.v.length && x.v[0] !== "No votes cast").at(-1);
  return <Sheet label="BRACKET NITE" status="Champion crowned" scale={1.3}>
    <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 48px" }}>
      <div style={{ display: "flex", fontSize: 30, color: C.muted }}>{t.title}</div>
      <div style={{ display: "flex", alignItems: "center", margin: "44px 0 12px" }}>
        {pics[champion.id] ? <div style={{ display: "flex", marginRight: 30 }}><Pic src={pics[champion.id]} size={280} gold /></div>
          : <div style={{ width: 120, height: 120, borderRadius: 120, background: C.gold, border: "3px solid #c6a24b", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Serif", fontSize: 68, color: C.navy, marginRight: 30 }}>1</div>}
        <div style={{ display: "flex", fontSize: 30, letterSpacing: 5, color: C.muted }}>THE CHAMPION</div>
      </div>
      <div style={{ display: "flex", fontFamily: "Serif", fontSize: fit(champion.name, 128, 64, 12), lineHeight: 1.04, color: C.ink, marginBottom: 48 }}>{champion.name}</div>
      <div style={{ display: "flex", fontSize: 26, letterSpacing: 3, color: C.muted, marginBottom: 14 }}>THE ROAD TO THE CUP</div>
      {road.slice(-5).map(m => {
        const loser = m.winner === m.a ? m.b : m.a;
        return <div key={m.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "20px 0", borderTop: `2px solid ${C.line}`, fontSize: 32, color: C.ink }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ display: "flex", fontSize: 24, color: C.muted }}>{roundName(m.round, rounds)}</div>
            <div style={{ display: "flex" }}>beat {nameOf(t, loser).slice(0, 34)}</div>
          </div>
          {m.counts && m.counts[m.winner!] > 0 && <div style={{ display: "flex", fontFamily: "Serif", fontSize: 40 }}>{m.counts[m.winner!]}–{m.counts[loser!]}</div>}
        </div>;
      })}
      {notable && <div style={{ display: "flex", marginTop: 34, padding: "22px 26px", background: C.wash, border: "2px solid #c6a24b", borderRadius: 8, fontSize: 30, color: C.ink }}>
        {notable.v[0]}: {nameOf(t, notable.m.winner).slice(0, 30)} over {nameOf(t, notable.m.winner === notable.m.a ? notable.m.b : notable.m.a).slice(0, 30)}
      </div>}
    </div>
    <Foot />
  </Sheet>;
}

/** Tall card for one player: how their votes compared with the group. */
export function recapCard(t: Tournament, player: { name: string; profile: { label: string; line: string } | null }, recap: Recap) {
  const pct = recap.voted ? Math.round(recap.withGroup / recap.voted * 100) : 0;
  return <Sheet label="BRACKET NITE" status="Player scorecard" scale={1.3}>
    <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 48px" }}>
      <div style={{ display: "flex", fontSize: 30, color: C.muted }}>{t.title}</div>
      <div style={{ display: "flex", fontFamily: "Serif", fontSize: fit(player.profile?.label || player.name, 112, 60, 13), lineHeight: 1.05, color: C.ink, margin: "36px 0 18px" }}>{player.profile?.label || player.name}</div>
      <div style={{ display: "flex", fontSize: 34, lineHeight: 1.4, color: C.muted, marginBottom: 40 }}>{player.profile ? `${player.name}: ${player.profile.line}` : "How my picks held up against the group."}</div>
      <div style={{ display: "flex", alignItems: "center", padding: "34px 0", borderTop: `2px solid ${C.line}` }}>
        <div style={{ display: "flex", fontFamily: "Serif", fontSize: 150, color: C.blue, marginRight: 30, lineHeight: 1 }}>{pct}%</div>
        <div style={{ display: "flex", flex: 1, fontSize: 34, lineHeight: 1.35, color: C.ink }}>with the group, on {recap.withGroup} of {recap.voted} matchups</div>
      </div>
      {recap.hotTake && <Fact label="HOT TAKE" value={`${recap.hotTake.pick} over ${recap.hotTake.over}`} />}
      {recap.loneWolf.length > 0 && <Fact label="STOOD ALONE FOR" value={recap.loneWolf.slice(0, 2).join(" and ")} />}
      {recap.champion !== null && <Fact label="THE FINAL" value={recap.champion ? "Called the champion" : "Backed the runner-up"} />}
    </div>
    <Foot />
  </Sheet>;
}

function Mini({ t, m }: { t: Tournament; m: Match }) {
  const line = (id: string | null, top: boolean) => {
    const won = !!id && m.winner === id;
    return <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 44, padding: "0 12px", fontSize: 19, color: id ? C.ink : C.muted, background: won ? C.wash : "#fff", borderLeft: `5px solid ${won ? C.gold : "#fff"}`, borderTop: top ? "none" : `1px solid ${C.line}` }}>
      <div style={{ display: "flex", overflow: "hidden", whiteSpace: "nowrap", maxWidth: 210 }}>{id ? nameOf(t, id).slice(0, 24) : m.bye ? "Free pass" : "—"}</div>
      {m.counts && id && (m.counts[m.a!] || m.counts[m.b!]) ? <div style={{ display: "flex", color: C.muted }}>{m.counts[id] || 0}</div> : null}
    </div>;
  };
  return <div style={{ display: "flex", flexDirection: "column", width: 270, border: `1px solid ${C.line}`, borderRadius: 6, overflow: "hidden", margin: "5px 0" }}>{line(m.a, true)}{line(m.b, false)}</div>;
}

/** The whole bracket as one wide picture. */
export function bracketSize(t: Tournament) {
  return { width: roundCount(t) * 300 + 420, height: Math.max(630, t.matches.filter(m => m.round === 0).length * 100 + 230) };
}
export function bracketCard(t: Tournament) {
  const rounds = roundCount(t), champion = championOf(t);
  return <Sheet label="BRACKET NITE" status={t.title.slice(0, 60)}>
    <div style={{ flex: 1, display: "flex", padding: "26px 30px" }}>
      {Array.from({ length: rounds }, (_, r) => <div key={r} style={{ display: "flex", flexDirection: "column", width: 300 }}>
        <div style={{ display: "flex", fontSize: 18, color: C.muted, marginBottom: 8 }}>{roundName(r, rounds)}</div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-around" }}>{t.matches.filter(m => m.round === r).map(m => <Mini key={m.id} t={t} m={m} />)}</div>
      </div>)}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: champion ? C.wash : "#fff", border: `2px solid ${champion ? "#c6a24b" : C.line}`, borderRadius: 8, padding: 20 }}>
        <div style={{ display: "flex", fontSize: 18, letterSpacing: 3, color: C.muted }}>CHAMPION</div>
        <div style={{ display: "flex", textAlign: "center", fontFamily: "Serif", fontSize: fit(champion?.name || "", 46, 26, 12), color: C.ink, marginTop: 10 }}>{champion?.name || "Still to be decided"}</div>
        <div style={{ display: "flex", fontSize: 18, color: C.muted, marginTop: 18 }}>bracketnite.com</div>
      </div>
    </div>
  </Sheet>;
}
