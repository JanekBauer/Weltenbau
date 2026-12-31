/** Erdbeben und Alter des Meeresbodens zum Lesen, dazu ihre Farben */
import type { Session } from '../app/session';
import { Rim, quakesOf, strongest } from '../core/quakes';
import { dot } from '../core/vec';
import { Volcano } from '../core/volcanoes';
import { plateName } from './describe';
import { nf } from './dom';

export const mixStops = (stops: [number, string][], v: number) => {
  const i = Math.max(1, stops.findIndex(([a]) => a >= v)), last = stops[stops.length - 1];
  if (v >= last[0]) return parseInt(last[1].slice(1), 16);
  const [a, ca] = stops[i - 1], [b, cb] = stops[i], t = Math.max(0, (v - a) / (b - a)), p = (c: string, k: number) => parseInt(c.slice(1 + k * 2, 3 + k * 2), 16);
  return [0, 1, 2].reduce((o, k) => o * 256 + Math.round(p(ca, k) + (p(cb, k) - p(ca, k)) * t), 0);
};
/** Alter in Mio. Jahren, Farben wie auf den Karten der Geologen: junges Rot bis altes Violett */
export const AGE_STOPS: [number, string][] = [[0, '#b3202c'], [10, '#e2532f'], [30, '#f2a13c'], [55, '#f3e06a'], [80, '#8ccb6a'], [110, '#3fa79b'], [145, '#3a6fb5'], [180, '#5b3f96']];
export const RISK_STOPS: [number, string][] = [[0, '#dfe5dd'], [0.12, '#dde3c4'], [0.3, '#f0d77e'], [0.5, '#ee9f4a'], [0.72, '#d6502f'], [1, '#8d1530']];
export const LAND_GREY = '#d3d0c7';
export const ageColor = (age: number) => mixStops(AGE_STOPS, age);
export const riskColor = (risk: number) => mixStops(RISK_STOPS, risk);

const KINDS = ['', 'taucht Meeresboden in die Tiefe', 'schieben sich zwei Kontinente ineinander', 'gleiten zwei Platten aneinander vorbei', 'reißen zwei Platten auseinander'];
const LIKE = ['', 'So entstehen die stärksten Beben überhaupt, wie 1960 in Chile mit Stärke 9,5.', 'Die Beben verteilen sich über ein breites Gebiet, wie im Himalaja.', 'Die Ränder verhaken sich jahrzehntelang und reißen dann ruckartig los, wie in Kalifornien und im Norden der Türkei.', 'Hier bebt es oft, aber meist nur schwach, weil die junge Kruste dünn und warm ist, wie auf Island.'];
/** Gefahr an einem Ort: Woher sie kommt, wie stark es werden kann und ob eine Flutwelle droht */
export function quakeText(s: Session, c: number): string {
  const Q = quakesOf(s.sphere, s.world), S = s.sphere, w = s.world, N = s.nature, r = Q.risk[c], land = w.f.height[c] > w.sea, out: string[] = [];
  const km = (a: number, b: number) => Math.acos(Math.min(1, dot(S.at(a), S.at(b)))) * 6371;
  if (r < 0.06) out.push('Der nächste unruhige Plattenrand liegt weit weg. Die Erde bebt hier selten und meist nur leicht, ganz ausgeschlossen ist ein starkes Beben aber nirgends.');
  else {
    const at = Q.from[c], far = Math.round(km(at, c) / 50) * 50, top = strongest(Q, at);
    out.push(`${far < S.spacingKm ? 'Gleich hier' : `Etwa ${nf.format(far)} km entfernt`} ${KINDS[Q.kind[c]]}, ${plateName(w, w.f.plate[at])} und ${plateName(w, Q.other[c])} bewegen sich dort mit ${nf.format(Math.round(Q.speed[c] * 10) / 10)} cm im Jahr gegeneinander.${r > 0.3 ? ` ${LIKE[Q.kind[c]]}` : ''}`);
    out.push(`${r > 0.6 ? 'Beben sind häufig und können Städte zerstören' : r > 0.3 ? 'Starke Beben kommen vor' : 'Beben sind zu spüren, richten hier aber selten große Schäden an'}. Am Plattenrand ist höchstens etwa Stärke ${nf.format(top)} zu erwarten. Eine Stufe mehr bedeutet rund 32-mal so viel Energie.`);
    const shore = land && w.f.height[c] - w.sea < 600 && [...S.nb.subarray(S.off[c], S.off[c + 1])].some((m) => w.f.height[m] <= w.sea && !N?.rivers.lake[m]);
    if (shore && Q.kind[c] === Rim.Abtauchen && r > 0.3) out.push('Hebt ein Seebeben den Meeresboden an, läuft eine Flutwelle auf diese Küste zu. Zieht sich das Meer plötzlich weit zurück, bleiben nur Minuten, um auf einen Hügel zu kommen.');
  }
  if (N && land) {
    let best = -1, near = 300;
    for (let m = 0; m < S.n; m++) if (N.land.volcano[m] === Volcano.Aktiv) { const d = km(m, c); if (d < near) { near = d; best = m; } }
    if (best >= 0) out.push(near < S.spacingKm * 0.6 ? 'Der Vulkan an dieser Stelle ist noch aktiv.' : `Der nächste aktive Vulkan steht etwa ${nf.format(Math.max(50, Math.round(near / 50) * 50))} km entfernt. Bei einem großen Ausbruch kann seine Asche bis hierher fallen.`);
  }
  return out.join(' ');
}
