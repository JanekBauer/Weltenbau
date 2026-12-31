/** Das Meer zum Lesen und Sehen: Strömungen, Tiefe, Salz */
import type { Session } from '../app/session';
import { seaFlow, type SeaFlow } from '../core/flow';
import type { Nature } from '../core/nature';
import { R2D, add, eastNorth, norm, scale, toLonLat, type Vec3 } from '../core/vec';
import { Cause } from '../core/world';
import { PlaceKind } from '../core/places';
import { nf } from './dom';
import { openSalt, waterOf } from './groundtexts';
import { placesOf } from './places';

const made = new WeakMap<Nature, { sea: number; flow: SeaFlow; lines?: Stream[] }>();
function entry(s: Session) {
  const N = s.nature, w = s.world;
  if (!N || !w || N.climate.rain.length !== w.cells) return null;
  let got = made.get(N);
  if (!got || got.sea !== w.sea) made.set(N, (got = { sea: w.sea, flow: seaFlow(s.sphere, w.f.height, w.sea, N.rivers.lake, N.climate) }));
  return got;
}
export const flowOf = (s: Session): SeaFlow | null => entry(s)?.flow ?? null;

/** Eine Stromlinie. `warm` je Punkt: über 0 bringt sie Wärme zu den Polen, unter 0 Kälte zum Äquator. `gap`: Abstand zur nächsten in km */
export interface Stream { at: Vec3[]; warm: number[]; fast: number[]; gap: number }
/** Linien in gleichmäßigem Abstand, erst die weiten für die Weltkarte, dann immer engere für die Nähe */
export function streams(s: Session): Stream[] {
  const got = entry(s);
  if (!got) return [];
  if (got.lines) return got.lines;
  const { east, north } = got.flow, S = s.sphere, speed = (c: number) => Math.hypot(east[c], north[c]), out: Stream[] = [], step = Math.min(110, S.spacingKm * 0.6);
  const seeds = Array.from({ length: S.n }, (_, c) => c).filter((c) => speed(c) > 0.07).sort((a, b) => speed(b) - speed(a));
  const flow = (d: Vec3): [number, number, number] => { const c = S.locate(...d); if (!speed(c)) return [0, 0, c]; let e = 0, n = 0, w = 0; const add1 = (m: number) => { const g = Math.exp((S.pos[m * 3] * d[0] + S.pos[m * 3 + 1] * d[1] + S.pos[m * 3 + 2] * d[2] - 1) * (6371 / S.spacingKm) ** 2 * 1.6); e += g * east[m]; n += g * north[m]; w += g; }; add1(c); for (let q = S.off[c]; q < S.off[c + 1]; q++) add1(S.nb[q]); return [e / w, n / w, c]; };
  for (const gap of [820, 410, 210]) {
    if (gap < S.spacingKm * 1.4) break;
    // Belegt gilt eine Zelle, wenn eine Linie näher als die Hälfte des Abstands liegt
    const taken = new Uint8Array(S.n), mark = (d: Vec3) => { const line = [S.locate(...d)], seen = new Set(line); for (let i = 0, r = Math.max(1, Math.round((gap * 0.5) / S.spacingKm)); r > 0; r--) { const end = line.length; for (; i < end; i++) for (let q = S.off[line[i]]; q < S.off[line[i] + 1]; q++) if (!seen.has(S.nb[q])) { seen.add(S.nb[q]); line.push(S.nb[q]); } } for (const c of line) taken[c] = 1; };
    for (const l of out) l.at.forEach((d, i) => { if (i % 2 === 0) mark(d); });
    for (const c of seeds) {
      if (taken[c]) continue;
      const half = (sign: number) => { const at: Vec3[] = [], warm: number[] = [], fast: number[] = []; let d = S.at(c); for (let i = 0; i < (gap * 1.6) / step; i++) { const [e, n, m] = flow(d), v = Math.hypot(e, n); if (v < 0.045 || (taken[m] && i > 2)) break; at.push(d); warm.push((n / v) * (d[1] < 0 ? -1 : 1) * Math.min(1, Math.abs(d[1]) * 4)); fast.push(v); const [E, N] = eastNorth(d), k = (sign * step) / 6371 / v; d = norm(add(d, add(scale(E, e * k), scale(N, n * k)))); } return { at, warm, fast }; };
      const back = half(-1), on = half(1), join = <T>(a: T[], b: T[]) => [...a.reverse(), ...b.slice(1)], at = join(back.at, on.at);
      if (at.length * step < gap * 0.7) continue;
      out.push({ at, warm: join(back.warm, on.warm), fast: join(back.fast, on.fast), gap });
      at.forEach((d, i) => { if (i % 2 === 0) mark(d); });
    }
  }
  return (got.lines = out);
}
export const STREAM_COLORS = { warm: '#c23b22', kalt: '#1f4fa3', gleich: '#33434c' };

const WAYS = ['Osten', 'Nordosten', 'Norden', 'Nordwesten', 'Westen', 'Südwesten', 'Süden', 'Südosten'];
/** Strömung an einer Meereszelle oder vor einer Küste */
export function currentText(s: Session, c: number): string {
  const F = flowOf(s), S = s.sphere;
  if (!F) return '';
  const land = s.world.f.height[c] > s.world.sea, at = land ? [...S.nb.subarray(S.off[c], S.off[c + 1])].reduce((a, m) => (Math.hypot(F.east[m], F.north[m]) > Math.hypot(F.east[a], F.north[a]) ? m : a), c) : c, e = F.east[at], n = F.north[at], v = Math.hypot(e, n), lat = toLonLat(S.at(at))[1] * R2D;
  if (v < (land ? 0.3 : 0.05)) return land ? '' : 'Eine starke Strömung gibt es hier nicht. In der Mitte großer Wirbel sammelt sich Treibgut, so wie in der Sargassosee.';
  const pole = (n / v) * Math.sign(lat || 1), warm = pole > 0.45 && Math.abs(lat) > 8, cold = pole < -0.45 && Math.abs(lat) > 8, way = WAYS[(Math.round(Math.atan2(n, e) / (Math.PI / 4)) + 8) % 8], kind = v > 0.6 ? 'schneller' : v > 0.25 ? 'kräftiger' : 'schwacher';
  // Der schnellste Teil des Golfstroms läuft mit etwa 9 km in der Stunde
  const sail = v > 0.3 ? ` Er schafft an der Oberfläche bis zu ${nf.format(Math.max(1, Math.round(v * 8)))} km in der Stunde, Segler nutzen ihn oder weichen ihm aus.` : '';
  const why = warm ? (v > 0.3 ? 'Er bringt Wärme aus den Tropen mit, so wie der Golfstrom und der Kuroshio.' : 'Er bringt etwas Wärme mit.') : cold ? 'Er bringt kaltes Wasser mit, so wie der Humboldtstrom vor Peru. Über ihm regnet es wenig, dafür ist er oft reich an Fischen.' : Math.abs(lat) < 25 ? 'Der Passatwind treibt ihn an.' : 'Die Westwinde treiben ihn an.';
  return `${land ? 'Vor der Küste zieht' : 'Hier zieht'} ein ${kind} ${warm ? 'warmer Strom' : cold ? 'kalter Strom' : 'Strom'} nach ${way}. ${why}${sail}`;
}
/** Tiefenzone, Druck und Salz */
export function depthText(s: Session, c: number): string {
  const N = s.nature!, w = s.world, deep = w.sea - w.f.height[c], k = N.climate, cause = w.f.cause[c];
  if (N.rivers.lake[c]) return '';
  const zone = deep < 200 ? 'Hier liegt der Schelf, der überflutete Rand des Kontinents. In der letzten Eiszeit war solcher Boden trockenes Land.' : deep < 3000 && w.f.crust[c] ? 'Hier fällt der Rand des Kontinents steil zur Tiefsee ab. An solchen Hängen rutschen manchmal gewaltige Mengen Schlamm in die Tiefe.' : cause === Cause.Graben || deep > 7000 ? 'Hier liegt eine Tiefseerinne. Sie entsteht, wo eine Platte unter eine andere taucht.' : deep < 3200 ? 'Der Boden ist hier noch jung und warm und ragt deshalb als Rücken auf.' : 'Hier liegt die Tiefsee-Ebene. Feiner Schlamm deckt den Boden zu, in tausend Jahren wächst er nur wenige Millimeter bis Zentimeter.';
  const dark = deep > 1000 ? ` Ab etwa 1.000 m ist es völlig dunkel. Am Grund drückt das Wasser mit etwa ${nf.format(Math.round(deep / 100) * 10)} bar.` : deep > 200 ? ' Unterhalb von 200 m reicht das Licht nicht mehr für Pflanzen.' : '';
  // Verdunstung gegen Regen, dazu Süßwasser aus Flüssen: 33 bis 37 Gramm sind im offenen Meer üblich
  const home = placesOf(s)?.places.of(c).find((p) => p.kind === PlaceKind.Meer), pool = home && waterOf(s.sphere, w, N, home), salt = Math.min(41, Math.max(pool?.shut ? 5 : 28, (pool?.shut ? pool.salt : openSalt(k.sea[c], k.rain[c])) - mouth(s, c))), brine = salt > 36.6 ? 'viel, weil mehr verdunstet, als regnet' : salt < 33.4 ? 'wenig, weil Regen und Flüsse es verdünnen' : 'so viel wie im Mittel aller Meere';
  return `${zone}${dark} In einem Liter Wasser sind etwa ${nf.format(Math.round(salt))} Gramm Salz, das ist ${brine}.`;
}
/** So viel Süßwasser bringen Flüsse in der Nähe */
function mouth(s: Session, c: number): number { const { to, flow } = s.nature!.rivers, S = s.sphere; let v = 0; for (const o of [c, ...S.nb.subarray(S.off[c], S.off[c + 1])]) for (let q = S.off[o]; q < S.off[o + 1]; q++) if (to[S.nb[q]] === o) v += flow[S.nb[q]]; return Math.min(5, Math.log10(1 + v / 2000) * 3); }
