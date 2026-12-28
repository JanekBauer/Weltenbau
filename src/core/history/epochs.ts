/**
 * Teilt die ganze Geschichte in Zeitalter ein, wie es ein Geschichtsschreiber im Nachhinein täte.
 * Rein aus Chronik und Zahlenreihen gelesen: nichts davon wirkt auf die Simulation oder steht in der Datei.
 */
import { clamp } from '../vec';
import { STEP, type Age, type Happening, type Story } from './types';

export type EpochKind = 'aufbruch' | 'sterben' | 'vormacht' | 'krieg' | 'aufruhr' | 'kaelte' | 'frieden' | 'bluete';
/** `name` und `text` mit Platzhaltern wie im Logbuch, `realm` nur bei einer Vormacht */
export interface Epoch { from: number; to: number; kind: EpochKind; realm?: number; name: string; text: string; events: Happening[] }

const NAMES: Record<EpochKind, string[]> = {
  aufbruch: ['Die Zeit der Siedler', 'Die Zeit der jungen Städte', 'Der zweite Aufbruch'],
  sterben: ['Das große Sterben', 'Die dunklen Jahre', 'Die Zeit der leeren Dörfer', 'Die Zeit der Totenglocken', 'Das zweite Sterben'],
  vormacht: ['Die Vormacht von {r}', 'Der neue Glanz von {r}', 'Die späte Größe von {r}'],
  krieg: ['Die Zeit der großen Kriege', 'Das eiserne Zeitalter', 'Die blutigen Jahre', 'Die Zeit der brennenden Grenzen', 'Die Zeit der Söldner'],
  aufruhr: ['Die Zeit der Aufstände', 'Die Zeit der wankenden Throne', 'Die unruhigen Jahre', 'Die Zeit der neuen Grenzen', 'Die Zeit der Thronräuber'],
  kaelte: ['Die kalten Jahre', 'Die Zeit der kurzen Sommer', 'Die Zeit der langen Winter', 'Die Zeit der mageren Ernten', 'Die grauen Jahre'],
  frieden: ['Der lange Friede', 'Die stillen Jahre', 'Die Zeit der offenen Straßen', 'Die Zeit der Verträge', 'Die ruhigen Jahre'],
  bluete: ['Die Blütezeit', 'Das goldene Zeitalter', 'Die Zeit der vollen Speicher', 'Die Zeit der Baumeister', 'Die Zeit der Gelehrten'],
};

/** Zeitalter der ganzen bekannten Geschichte, auch wenn gerade ein früheres Jahr gezeigt wird */
export function epochsOf(S: Story): Epoch[] {
  const last = S.frames.reduce((a, f) => (f.year > a.year ? f : a), S.now), key = `${last.year}/${S.log.length}/${S.log.at(-1)?.text ?? ''}`, old = kept.get(S);
  if (old?.key === key) return old.list;
  const list = epochs(S, last); kept.set(S, { key, list });
  return list;
}
const kept = new WeakMap<Story, { key: string; list: Epoch[] }>();
export const epochAt = (list: Epoch[], year: number) => list.find((e) => year >= e.from && year < e.to) ?? (year === list.at(-1)?.to ? list.at(-1) : undefined);

const million = (n: number) => (n >= 2e6 ? `${Math.round(n / 1e6).toLocaleString('de')} Millionen` : `${Math.max(1, Math.round(n / 1000)).toLocaleString('de')} Tausend`);
/** Abweichung von dem, was in den Jahrhunderten davor und danach üblich war, ungefähr zwischen -2 und 3 */
function unusual(v: number[], reach: number): number[] {
  const dev = (a: number[]) => { const m = a.reduce((x, y) => x + y, 0) / (a.length || 1); return [m, Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length || 1))]; };
  return v.map((x, i) => { const [m, d] = dev(v.slice(Math.max(0, i - reach), i + reach + 1)); return clamp((x - m) / (d || 1), -2, 3); });
}

/** `A` ist der Stand am Ende der erzählten Zeit, `until` das letzte Jahr, das noch zählt. */
export function epochs(S: Pick<Story, 'log' | 'series'>, A: Age, until = A.year): Epoch[] {
  const people = S.series.stadtvolk;
  if (!people) return [];
  const first = people.from * STEP, wide = Math.max(10, Math.ceil((until - first) / 160 / STEP) * STEP), n = Math.floor((until - first) / wide);
  if (n < 5) return [];
  const at = (key: string, year: number) => { const s = S.series[key]; return s?.v[Math.min(Math.floor(year / STEP) - s.from, s.v.length - 1)] ?? 0; };
  const slots = Array.from({ length: n }, (_, i) => first + i * wide), each = (f: (a: number, b: number) => number) => slots.map((y) => f(y, Math.min(until, y + wide)));
  const near = Math.ceil(250 / wide), rare = (v: number[]) => unusual(v, near);
  const folk = (y: number) => at('stadtvolk', y) + at('landvolk', y) || 1, grow = each((a, b) => Math.log(folk(b) / folk(a)) / wide);
  const log = S.log.filter((e) => e.year >= first && e.year <= until), slot = (y: number) => Math.min(n - 1, Math.floor((y - first) / wide));
  const count = (test: (e: Happening) => boolean) => { const v = slots.map(() => 0); for (const e of log) if (test(e)) v[slot(e.year)]++; return v; };
  const blood = rare(each((a, b) => Math.sqrt(Math.max(0, at('tote', b) - at('tote', a)) / folk(a)))), fights = rare(each((a) => at('kriege', a) / Math.sqrt(at('reiche', a) + 1)));
  const riot = rare(count((e) => e.kind === 'aufstand' || (e.kind === 'reich' && e.weight > 1))), wit = rare(count((e) => (e.kind === 'wissen' || e.kind === 'bau') && e.weight > 1)), swell = rare(grow);
  const lead = slots.map((y) => { let id = -1, most = 0; for (const r of A.realms) if (r.founded <= y && !(r.gone! <= y)) { const v = at(`r${r.id}.leute`, y); if (v > most) { most = v; id = r.id; } } return { id, share: most / folk(y) }; });

  // Je Abschnitt bekommt jede Deutung Punkte. Gesucht ist die beste Folge, jeder Wechsel kostet
  const states: { kind: EpochKind; realm?: number; v: number[] }[] = [
    { kind: 'aufbruch', v: each((a, b) => clamp(((at('staedte', b) - at('staedte', a)) / (at('staedte', a) + 8)) * (220 / wide), 0, 2.2) - 0.3) },
    { kind: 'sterben', v: grow.map((g) => clamp(-g * 700, -1, 3)) },
    { kind: 'krieg', v: blood.map((b, i) => 0.6 * b + 0.4 * fights[i] - 0.1) },
    { kind: 'aufruhr', v: riot.map((r) => 0.75 * r - 0.1) },
    { kind: 'kaelte', v: each((a, b) => (S.series.witterung ? (200 - (at('witterung', a) || 100) - (at('witterung', b) || 100)) / 13 - 0.8 : -1)) },
    { kind: 'frieden', v: blood.map((b, i) => -0.55 * b - 0.35 * fights[i] - 0.3 * riot[i] - 0.1 + clamp(grow[i] * 60, -0.4, 0.1)) },
    { kind: 'bluete', v: swell.map((g, i) => (grow[i] > 0 ? 0.4 * g + 0.5 * wit[i] - 0.15 * blood[i] - 0.05 : -1)) },
    ...[...new Set(lead.map((l) => l.id))].filter((id) => id >= 0).map((id) => ({ kind: 'vormacht' as const, realm: id, v: slots.map((y) => clamp((at(`r${id}.leute`, y) / folk(y) - 0.17) * 11, -1.5, 1.6)) })),
  ];
  const COST = 3.6, best = states.map((s) => s.v[0]), back: number[][] = [];
  for (let i = 1; i < n; i++) {
    const top = best.indexOf(Math.max(...best)), jump = best[top] - COST;
    back.push(best.map((b, k) => (b >= jump ? k : top)));
    for (let k = 0; k < best.length; k++) best[k] = Math.max(best[k], jump) + states[k].v[i];
  }
  const path = [best.indexOf(Math.max(...best))];
  for (let i = n - 2; i >= 0; i--) path.unshift(back[i][path[0]]);

  // Die Besiedlung dauert lange. Ab der Hälfte der Städte beginnt ihr zweiter Teil
  const cut = (i: number, j: number) => { const a = at('staedte', slots[i]), b = at('staedte', slots[j - 1]); let k = i + 1; while (k < j - 1 && at('staedte', slots[k]) < (a + b) / 2) k++; return clamp(k, i + 5, j - 5); };
  const out: Epoch[] = [], used = new Map<string, number>();
  for (let i = 0; i < n;) {
    let j = i + 1;
    while (j < n && path[j] === path[i]) j++;
    if (states[path[i]].kind === 'aufbruch' && (j - i) * wide > 280 && !used.has('aufbruch')) j = cut(i, j);
    const { kind, realm } = states[path[i]], from = slots[i], to = j === n ? until : slots[j], list = NAMES[kind], key = kind + (realm ?? ''), k = used.get(key) ?? 0;
    used.set(key, k + 1);
    const turn = Math.floor(k / list.length), name = list[k % list.length].replace('{r}', `{r:${realm}}`) + (turn ? ` (${turn + 1})` : '');
    const mine = log.filter((e) => e.year >= from && (e.year < to || j === n));
    out.push({ from, to, kind, realm, name, text: tale(A, kind, realm, from, to, folk(from), folk(to), at, mine), events: highlights(mine, kind, realm) });
    i = j;
  }
  return out;
}

const FITS: Record<EpochKind, Happening['kind'][]> = { aufbruch: ['stadt', 'reich'], sterben: ['seuche', 'not'], vormacht: ['reich', 'krieg', 'frieden', 'bau', 'herrscher'], krieg: ['krieg', 'frieden', 'schlacht'], aufruhr: ['aufstand', 'reich', 'intrige'], kaelte: ['not', 'seuche', 'krieg'], frieden: ['bund', 'bau', 'wissen', 'frieden'], bluete: ['wissen', 'bau', 'glaube'] };
/** Höchstens fünf Ereignisse, die zum Zeitalter passen, über die Zeit verteilt */
function highlights(list: Happening[], kind: EpochKind, realm?: number): Happening[] {
  const rank = (e: Happening) => e.weight + (FITS[kind].includes(e.kind) ? 1.2 : 0) + (realm !== undefined && e.realms.includes(realm) ? 1.5 : 0);
  if (!list.length) return [];
  const a = list[0].year, span = list[list.length - 1].year - a + 1, parts: (Happening | undefined)[] = [];
  for (const e of list) { const i = Math.floor(((e.year - a) / span) * 5), b = parts[i]; if (!b || rank(e) > rank(b)) parts[i] = e; }
  return parts.filter((e): e is Happening => !!e && e.weight > 1);
}

function tale(A: Age, kind: EpochKind, realm: number | undefined, from: number, to: number, was: number, is: number, at: (key: string, year: number) => number, log: Happening[]): string {
  const wars = A.wars.filter((w) => w.start < to && (w.end ?? to) >= from && w.start >= from - 20).sort((a, b) => b.dead - a.dead), dead = Math.max(0, at('tote', to) - at('tote', from)), change = Math.round((is / was - 1) * 100);
  const born = A.cities.filter((c) => c.founded >= from && c.founded < to).length, fell = A.realms.filter((r) => r.gone !== undefined && r.gone >= from && r.gone < to).length, rose = log.filter((e) => e.kind === 'aufstand').length, plagues = log.filter((e) => e.kind === 'seuche' && e.weight === 3).length;
  const crowd = change <= -3 ? `Die Zahl der Menschen fällt um ${-change} Prozent auf ${million(is)}.` : change >= 150 ? `Aus ${million(was)} Menschen werden ${million(is)}.` : change >= 3 ? `Die Zahl der Menschen wächst um ${change} Prozent auf ${million(is)}.` : `Die Zahl der Menschen bleibt bei ${million(is)}.`;
  const war = wars[0] && wars[0].dead > 0 ? `Der schwerste Krieg ist „${wars[0].name}“ mit ${million(wars[0].dead)} Toten.` : '';
  const lost = fell === 1 ? 'Ein Reich geht unter.' : fell > 1 ? `${fell} Reiche gehen unter.` : '';
  switch (kind) {
    case 'aufbruch': return `${born === 1 ? 'Eine Stadt wird' : `${born} Städte werden`} gegründet. ${crowd}`;
    case 'sterben': return `${crowd} ${plagues === 1 ? 'Eine große Seuche zieht durch das Land.' : plagues > 1 ? `${plagues} große Seuchen ziehen durch das Land.` : at('witterung', from) && at('witterung', (from + to) / 2) < 97 ? 'Kalte Sommer verderben die Ernten.' : war || lost}`.trim();
    case 'vormacht': { const y = (from + to) / 2, share = Math.round((at(`r${realm}.leute`, y) / (at('stadtvolk', y) + at('landvolk', y) || 1)) * 100), r = A.realms[realm!], gone = r.gone !== undefined && r.gone <= to + 5; return `Kein Reich ist größer: ${share} von 100 Menschen leben in {r:${realm}}. ${gone ? 'Am Ende geht es unter.' : crowd}`; }
    case 'krieg': return `${dead > 0 ? `${million(dead)} Menschen fallen in den Kriegen.` : ''} ${war} ${lost}`.replace(/  +/g, ' ').trim();
    case 'aufruhr': return `${rose === 1 ? 'Ein Aufstand erschüttert' : rose ? `${rose} Aufstände erschüttern` : 'Umstürze erschüttern'} die Reiche. ${lost || crowd}`;
    case 'kaelte': return `Es ist kälter als sonst, die Ernten fallen knapper aus. ${crowd}`;
    case 'frieden': return `Kriege sind selten und klein. ${crowd}`;
    default: return `Handwerk, Handel und Wissen kommen schnell voran. ${crowd}`;
  }
}
