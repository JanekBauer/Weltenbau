/** Küstenarten: Was am Rand des Landes liegt, folgt aus Höhe, Klima, Flüssen, Riffen und dem Meer davor. Es wird bei Bedarf neu berechnet und nie gespeichert. */
import { Reef } from './fish';
import { Biome } from './land';
import type { Nature } from './nature';
import { deltas } from './rivers';
import type { Sphere } from './sphere';
import { tidesOf } from './tides';
import type { World } from './world';

export const Coast = { Keine: 0, Steil: 1, Fjord: 2, Strand: 3, Watt: 4, Mangroven: 5, Delta: 6, Trichter: 7, Riff: 8, Frost: 9, Eis: 10 } as const;
export const COAST_NAMES = ['', 'Steilküste', 'Fjordküste', 'Sandstrand', 'Watt und Salzwiesen', 'Mangroven', 'Flussdelta', 'Trichtermündung', 'Riffküste', 'Dauerfrostküste', 'Eisküste'];

/** Art je Küstenzelle an Land, sonst 0. Ufer von Seen zählen nicht. */
export function buildCoasts(S: Sphere, w: Pick<World, 'f' | 'sea' | 'seed' | 'moons'>, N: Nature): Uint8Array {
  const out = new Uint8Array(S.n), { height } = w.f, { climate: k, rivers: R, land } = N, open = (c: number) => height[c] <= w.sea && !R.lake[c], fans = deltas(S, height, w.sea, R), tide = tidesOf(S, w, N);
  const mouth = new Uint8Array(S.n);
  for (const c of fans.keys()) mouth[c] = 1;
  for (const c of R.order) { const d = R.to[c]; if (!mouth[c] && d >= 0 && height[c] > w.sea && open(d) && R.flow[c] > 1500 && height[c] - w.sea < 350) mouth[c] = 2; }
  for (let c = 0; c < S.n; c++) {
    if (height[c] <= w.sea) continue;
    let wet = 0, deep = 0, coral = 0, flood = 0, high = height[c] - w.sea;
    const near = S.nb.subarray(S.off[c], S.off[c + 1]);
    for (const m of near) if (open(m)) { wet++; flood = Math.max(flood, tide[m]); deep += Math.min(2500, w.sea - height[m]); if (N.reef[m] === Reef.Riff) coral++; } else high = Math.max(high, height[m] - w.sea);
    if (!wet) continue;
    deep /= wet;
    // Wie flach das Meer weiter draußen bleibt: Nur auf breitem Schelf läuft die Flut hoch auf
    let shelf = 0, all = 0;
    for (const m of near) if (open(m)) for (let q = S.off[m]; q < S.off[m + 1]; q++) if (open(S.nb[q])) { all++; if (w.sea - height[S.nb[q]] < 220) shelf++; }
    const wide = all ? shelf / all : 0, up = height[c] - w.sea, mean = k.sea[c], cold = mean - k.swing[c], lat = Math.asin(Math.abs(S.pos[c * 3 + 1])) * 57.3;
    const b = land.biome[c], steep = up > 900 || (high > 1900 && up > 550) || (deep > 1800 && up > 500);
    out[c] = b === Biome.Eis ? Coast.Eis
      : mouth[c] === 1 ? Coast.Delta
      // Fjorde haben Gletscher der Eiszeit in Gebirge am Meer geschliffen
      : lat > 42 && mean < 9 && high > 750 && up > 200 ? Coast.Fjord
      : steep ? Coast.Steil
      : mean < -4 ? Coast.Frost
      : mouth[c] === 2 ? Coast.Trichter
      // Mangroven vertragen keinen Frost und brauchen Schlamm, den Flüsse und Regen bringen
      : cold > 15 && k.rain[c] > 1100 && up < 400 ? Coast.Mangroven
      : coral >= 1 && mean > 20 ? Coast.Riff
      // Ohne Ebbe fällt nichts trocken, dann bleibt es beim Strand
      : wide > 0.6 && flood > 1.1 && up < 330 && k.rain[c] > 400 && mean > 1 && lat > 25 ? Coast.Watt
      : Coast.Strand;
  }
  return out;
}
const kept = new WeakMap<Nature, { tide: Float32Array; kind: Uint8Array }>();
export function coastsOf(S: Sphere, w: World, N: Nature): Uint8Array { const tide = tidesOf(S, w, N); let a = kept.get(N); if (a?.tide !== tide) kept.set(N, (a = { tide, kind: buildCoasts(S, w, N) })); return a!.kind; }
/** Anteil jeder Art an der ganzen Küste, größte zuerst */
export function coastShares(kind: Uint8Array): [number, number][] {
  const n = new Array<number>(COAST_NAMES.length).fill(0); let all = 0;
  for (const k of kind) if (k) { n[k]++; all++; }
  return n.map((v, i): [number, number] => [i, v / Math.max(1, all)]).filter(([i, v]) => i && v > 0).sort((a, b) => b[1] - a[1]);
}
