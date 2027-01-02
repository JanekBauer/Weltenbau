/** Pflanzen und Tiere zum Lesen: was an einem Ort lebt, zu welchem Tierreich er gehört und warum */
import type { Session } from '../app/session';
import { Biome } from '../core/land';
import { Model, buildLife, type Fauna, type Life } from '../core/life';
import type { Nature } from '../core/nature';
import { PlaceKind as K } from '../core/places';
import { mulberry32 } from '../core/random';
import { toLonLat } from '../core/vec';
import { nf } from './dom';
import { INSTEAD, LIFE, TAMED } from './wildtable';
import { placesOf, type Atlasse } from './places';
import { names as listed } from './storytext';

const made = new WeakMap<Nature, { sea: number; life: Life }>();
/** Wird erst gerechnet, wenn jemand danach fragt */
export function lifeOf(s: Session): Life | null {
  const N = s.nature, w = s.world;
  if (!N || !w || N.climate.rain.length !== w.cells) return null;
  let got = made.get(N);
  if (!got || got.sea !== w.sea) made.set(N, (got = { sea: w.sea, life: buildLife(s.sphere, w, N) }));
  return got.life;
}
/** Kräftig genug, um nebeneinander unterscheidbar zu sein, Vorbild für Vorbild. Kommt ein Vorbild öfter vor, wird die Farbe heller. */
const TONES = ['#5d8f63', '#c98a3d', '#d9b84a', '#a5527a', '#3f8f8a', '#c4643f', '#7d6bb0', '#9fb9cc'];
export function faunaColor(L: Life, id: number): string {
  const r = L.realms[id], twin = L.realms.slice(0, id).filter((x) => x.model === r.model).length, mix = Math.min(0.6, (r.model === Model.Insel ? 0.12 : 0.34) * twin);
  return `#${[1, 3, 5].map((i) => { const v = parseInt(TONES[r.model].slice(i, i + 2), 16); return Math.round(v + (255 - v) * mix).toString(16).padStart(2, '0'); }).join('')}`;
}
/** Artenvielfalt von wenig bis viel */
export const RICH_TINTS: [number, string][] = [[0, '#f4efe2'], [0.15, '#e8dca6'], [0.3, '#c7cf7c'], [0.45, '#8fb865'], [0.6, '#4f9a5b'], [0.8, '#1f6f52'], [1, '#0c4a3d']];
export function richColor(v: number): string {
  let i = 1;
  while (i < RICH_TINTS.length - 1 && RICH_TINTS[i][0] < v) i++;
  const [a, x] = RICH_TINTS[i - 1], [b, y] = RICH_TINTS[i], t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return `#${[1, 3, 5].map((k) => Math.round(parseInt(x.slice(k, k + 2), 16) * (1 - t) + parseInt(y.slice(k, k + 2), 16) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** Name nach dem Kontinent oder der Insel, dazu die Himmelsrichtung, wenn sich mehrere Reiche einen Kontinent teilen */
export function faunaName(L: Life, A: Atlasse | null, r: Fauna): string {
  const land = (q: Fauna) => { if (!A) return undefined; const n = new Map<number, number>(); q.cells.forEach((c, i) => { if (i % 5 === 0 || q.cells.length < 50) for (const p of A.places.of(c)) if (p.kind === K.Kontinent || p.kind === K.Insel) n.set(p.id, (n.get(p.id) ?? 0) + 1); }); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const id = land(r), base = id === undefined ? undefined : A!.names.get(id);
  if (!base || !A) return r.model === Model.Insel ? `Inselwelt ${1 + L.realms.filter((q) => q.model === Model.Insel && q.id < r.id).length}` : `Tierreich ${r.id + 1}`;
  const same = L.realms.filter((q) => land(q) === id);
  if (same.length < 2) return base;
  const at = A.places.byId.get(id!)!.at;
  const [lon, lat] = toLonLat(r.mid), [lon0, lat0] = toLonLat(at), dx = Math.atan2(Math.sin(lon - lon0), Math.cos(lon - lon0)) * Math.cos(lat0), dy = lat - lat0, far = Math.hypot(dx, dy);
  const side = far < 0.12 ? 'Mitte' : ['Osten', 'Nordosten', 'Norden', 'Nordwesten', 'Westen', 'Südwesten', 'Süden', 'Südosten'][(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
  return `${base}, ${side}`;
}
/** Zeilen für die Legende: Farbe, Name und der Weg dorthin */
export function faunaRows(s: Session, look?: (cell: number) => void): [string, string, (() => void)?][] {
  const L = lifeOf(s), A = placesOf(s);
  return L ? L.realms.map((r) => [faunaColor(L, r.id), faunaName(L, A, r), look && (() => look(r.cell))]) : [];
}

const split = (t: string) => t.split('|').map((x) => x.trim().split(', '));
/** Pflanzen und Tiere für ein Vorbild und eine Landschaft */
export function livingIn(model: number, biome: number): [plants: string[], animals: string[]] | null {
  const t = LIFE[model]?.[biome] ?? INSTEAD[biome]?.map(([m, b]) => LIFE[m]?.[b]).find(Boolean);
  if (!t) return null;
  const [a, b] = split(t);
  return [a, b];
}
/** Drei aus der Liste, je Gegend andere, aber immer dieselben */
const some = (list: string[], seed: number, n: number) => { const r = mulberry32(seed | 0), l = [...list]; while (l.length > n) l.splice(Math.floor(r() * l.length), 1); return l; };

const LIKE = ['Europa und Nordasien', 'Nordamerika', 'Afrika südlich der Sahara', 'Süd- und Südostasien', 'Südamerika', 'Australien und Neuguinea', 'fernen Inseln wie Madagaskar, Neuseeland und Hawaii', 'der Antarktis'];
const richWord = (v: number) => (v > 0.72 ? 'zu den artenreichsten der Welt' : v > 0.5 ? 'zu den artenreichen' : v > 0.28 ? 'zu den mittleren' : v > 0.1 ? 'zu den artenarmen' : 'zu den fast leblosen');
/** Warum die Vielfalt hier so ist */
export function richWhy(s: Session, L: Life, c: number): string {
  const v = L.rich[c], N = s.nature!, t = N.climate.sea[c] - 0.006 * Math.max(0, s.world.f.height[c] - s.world.sea), island = L.realms[L.realm[c]].area < 1.2e6;
  const b = N.land.biome[c], why = b === Biome.Regenwald ? 'Es ist warm und nass, Pflanzen wachsen das ganze Jahr. In einem Regenwald stehen auf einem Hektar oft mehr Baumarten als in ganz Deutschland.' : v > 0.6 ? 'Es ist das ganze Jahr warm und fällt viel Regen, da finden sehr viele Arten Platz.' : t < 4 ? 'Die Wachstumszeit ist kurz, das halten nur wenige Arten aus.' : N.climate.rain[c] < 350 ? 'Ohne Wasser hilft auch die Wärme wenig.' : 'Wärme und Wasser reichen für viele Arten, aber nicht das ganze Jahr.';
  return `Bei der Artenvielfalt gehört die Gegend ${richWord(v)}. ${why}${island ? ' Auf Inseln leben weniger Arten als auf dem Festland, dafür viele, die es sonst nirgends gibt.' : ''}`;
}
/** Die drei Pflanzen und drei Tiere, die Text, Liste und Relief an dieser Stelle zeigen. Im Meer null. */
export function wildAt(s: Session, L: Life, c: number): [plants: string[], animals: string[]] | null {
  const id = L.realm[c], got = id < 0 ? null : livingIn(L.realms[id].model, s.nature!.land.biome[c]);
  if (!got) return null;
  // Etwa 500 km weiter zeigt sich eine andere Auswahl
  const p = s.sphere.at(c), seed = Math.floor(p[0] * 13) * 73856093 ^ Math.floor(p[1] * 13) * 19349663 ^ Math.floor(p[2] * 13) * 83492791;
  return [some(got[0], seed, 3), some(got[1], seed + 1, 3)];
}
/** Absätze für die Seite eines Orts */
export function lifeText(s: Session, L: Life, A: Atlasse | null, c: number): string[] {
  const id = L.realm[c], N = s.nature!, b = N.land.biome[c];
  if (id < 0) return seaLife(s, c);
  const r = L.realms[id], got = wildAt(s, L, c);
  if (!got) return [];
  const out = [`Typisch sind ${listed(got[0])}. ${b === Biome.Eis || b === Biome.Wueste ? 'Hier halten sich' : 'Hier leben'} ${listed(got[1])}.`, richWhy(s, L, c)];
  out.push(`Die Gegend gehört zu ${/^(Tierreich|Inselwelt) /.test(faunaName(L, A, r)) ? (r.model === Model.Insel ? 'der ' : 'dem ') : 'diesem Tierreich: '}${faunaName(L, A, r)}. ${faunaText(L, A, r)}`);
  return out;
}
/** Vorbild und Grenzen eines Tierreichs */
export function faunaText(L: Life, A: Atlasse | null, r: Fauna): string {
  const by = (w: string) => r.near.filter((x) => x.wall === w).map((x) => faunaName(L, A, L.realms[x.id])), high = by('gebirge'), dry = by('wueste');
  if (r.model === Model.Insel) return `Das nächste Festland liegt etwa ${nf.format(+r.apart.toPrecision(2))} km entfernt. Nur wer fliegt, schwimmt oder auf Treibholz reist, kam her und entwickelte sich allein weiter, so wie auf ${LIKE[6]}. Ohne Raubtiere verlernten Vögel das Fliegen, kleine Tiere wurden oft groß und große klein.`;
  if (r.model === Model.Antarktis) return 'Es ist zu kalt für Landtiere. Alles, was hier lebt, ernährt sich aus dem Meer, so wie in der Antarktis.';
  const walls = [high.length ? `Ein Gebirge trennt es von diesen Reichen: ${listed(high)}` : '', dry.length ? `Eine Wüste trennt es von diesen Reichen: ${listed(dry)}` : ''].filter(Boolean).join('. '), apart = r.near.length ? '' : ` Es ist ringsum von Meer umgeben, das nächste Tierreich ist etwa ${nf.format(+r.apart.toPrecision(2))} km entfernt.`;
  return `Seine Tiere und Pflanzen gleichen denen von ${LIKE[r.model]}.${walls ? ` ${walls}.` : ''}${apart}${r.model === Model.Australis ? ' Weil das Land lange allein lag, setzten sich dort Beuteltiere durch.' : ''}${TAMED[r.model] ? ` Wilde Formen, aus denen Menschen etwas züchten können: ${TAMED[r.model]}.` : ''}`;
}
/** Was im Meer lebt, nach Wärme und Tiefe */
function seaLife(s: Session, c: number): string[] {
  const N = s.nature!, deep = s.world.sea - s.world.f.height[c], t = N.climate.sea[c] + N.climate.current[c];
  if (N.rivers.lake[c]) return ['Im See leben Fische, die es oft nur hier gibt, denn für sie ist jeder See eine Insel.'];
  const top = N.reef[c] ? 'Zwischen den Korallen leben Papageifische, Clownfische, Riffhaie und Meeresschildkröten.' : t > 21 ? (deep < 250 ? 'Im warmen, flachen Wasser wachsen Seegraswiesen, in denen Seekühe und Meeresschildkröten weiden.' : 'Fliegende Fische, Thunfische und Delfine ziehen durch das warme Wasser.') : t > 8 ? (deep < 250 ? 'Im flachen Wasser wachsen Tangwälder. Hier leben Heringe, Seehunde und Hummer.' : 'Kabeljaue, Makrelen und Pottwale ziehen durch das kühle Wasser.') : 'Im kalten Wasser schwärmt Krill. Von ihm leben Bartwale, Robben und Seevögel.';
  return [`${top}${deep > 3500 ? ' Tief unten ist es immer dunkel und etwa 2 bis 4 °C kalt. Dort leuchten Anglerfische, und Seegurken fressen, was von oben herabsinkt.' : ''}`];
}
