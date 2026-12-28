/** Rechnet aus, was Weltbuch und Zeitraffer wann erzählen. */
import type { Epoch } from '../core/history/epochs';
import { alive, type Age, type Happening, type Story } from '../core/history/types';

export interface Chapter { from: number; to: number; age: Age; events: Happening[]; epoch?: Epoch }
/** Ein Kapitel je Zeitalter aus `eras`, ohne sie gleich lange Kapitel mit runden Jahreszahlen. In jedes kommen die wichtigsten Ereignisse. */
export function chapters(S: Story, until: number, most = 6, eras: Epoch[] = []): Chapter[] {
  const frames = S.frames.filter((f) => f.year <= until), first = Math.min(frames[0]?.year ?? 1, S.log[0]?.year ?? 1), span = until - first;
  if (!frames.length) return [];
  const long = [25, 50, 100, 200, 250, 500, 1000, 2500, 5000].find((v) => span / v <= most) ?? span, out: Chapter[] = [];
  for (let from = first; from < until || !out.length;) {
    // Ein kurzer Rest am Ende gehört noch zum letzten Kapitel
    const next = Math.floor(from / long) * long + long, epoch = eras.find((e) => e.to > from), to = epoch ? Math.min(until, epoch.to) : until - next < long * 0.35 ? until : next, all = S.log.filter((e) => e.year >= from && (e.year < to || to === until) && e.year <= until);
    // Weltereignisse zuerst, sind es wenige, kommen kleinere dazu
    const top = all.filter((e) => e.weight >= 3), rest = all.filter((e) => e.weight === 2), want = 16;
    const picked = top.length >= want ? spread(top, want) : [...top, ...spread(rest, want - top.length)];
    out.push({ from, to, age: frames.reduce((a, b) => (Math.abs(b.year - to) < Math.abs(a.year - to) ? b : a)), events: picked.sort((a, b) => a.year - b.year), ...(epoch ? { epoch } : {}) });
    if (to <= from) break;
    from = to;
  }
  return out;
}
/** Gleichmäßig über die Zeit verteilte Auswahl */
export const spread = <T>(a: T[], n: number): T[] => (a.length <= n ? a : Array.from({ length: n }, (_, i) => a[Math.floor((i * a.length) / n)]));

/** Herrscher, wie sie in den gemerkten Ständen auftauchen */
export function rulersOf(frames: Age[], id: number): { name: string; house: string; since: number }[] {
  const out: { name: string; house: string; since: number }[] = [];
  for (const f of frames) { const r = f.realms[id]?.ruler; if (r && alive(f.realms[id]) && !out.some((x) => x.since === r.since && x.name === r.name)) out.push({ name: r.name, house: r.house, since: r.since }); }
  return out.sort((a, b) => a.since - b.since);
}

/** Was der Browser aufnehmen kann, mp4 zuerst, weil es sich überall teilen lässt */
export const videoType = (can: (t: string) => boolean) => ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(can);
/** Stelle im Film (0 bis 1) als Jahr, dazu die beiden Stände davor und danach und wie weit es dazwischen ist */
export function moment(years: number[], at: number): { i: number; mix: number; year: number } {
  const year = years[0] + (years[years.length - 1] - years[0]) * Math.min(1, Math.max(0, at));
  let i = 0;
  while (i < years.length - 2 && years[i + 1] <= year) i++;
  const gap = years[i + 1] - years[i];
  return { i, mix: gap > 0 ? Math.min(1, (year - years[i]) / gap) : 0, year: Math.round(year) };
}
