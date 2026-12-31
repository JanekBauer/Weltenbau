/** Vergleicht zwei Verläufe in Worten und schlägt vor, was man anders machen könnte. */
import { STEP, alive, type Age, type Story } from '../core/history/types';
import { nf } from './dom';
import { line } from './storytext';

const lastOf = (s: Story) => { const f = s.frames.at(-1); return f && f.year > s.now.year ? f : s.now; };
const at = (s: Story, keys: string[], i: number) => keys.reduce((a, k) => a + line(s.series, k, i, i)[0], 0);
const realmAt = (s: Story, i: number) => lastOf(s).realms.map((r) => ({ r, v: at(s, [`r${r.id}.leute`], i) })).sort((a, b) => b.v - a.v)[0];

/** `b` gegen `a` im Jahr `to * STEP`: erst Menschen, dann Reiche, dann Kriege */
export function compare(a: Story, b: Story, names: [string, string], to: number, split: number): string[] {
  const out: string[] = [], pa = at(a, ['landvolk', 'stadtvolk'], to), pb = at(b, ['landvolk', 'stadtvolk'], to), f = pa > 0 ? pb / pa : 1, pct = Math.round(Math.abs(f - 1) * 100);
  out.push(pct < 3 ? `In „${names[1]}“ leben fast genauso viele Menschen wie in „${names[0]}“.` : f >= 2 ? `In „${names[1]}“ leben ${nf.format(+f.toPrecision(2))}-mal so viele Menschen wie in „${names[0]}“.` : `In „${names[1]}“ leben ${pct} Prozent ${f > 1 ? 'mehr' : 'weniger'} Menschen als in „${names[0]}“.`);
  const A = realmAt(a, to), B = realmAt(b, to);
  if (A?.v && B?.v) {
    if (A.r.name === B.r.name) { const g = B.v / A.v; out.push(`Das größte Reich ist in beiden ${A.r.name}${g > 1.15 ? `, in „${names[1]}“ ist es noch mächtiger` : g < 0.87 ? `, in „${names[1]}“ ist es schwächer` : ''}.`); }
    else out.push(`Dort ist ${B.r.name} das größte Reich, hier ${A.r.name}.`);
  }
  // Reiche, die es bei der Trennung gab, sind in beiden Verläufen dieselben und haben dieselbe Nummer
  const until = to * STEP, LA = lastOf(a), LB = lastOf(b), dead = (S: Age, id: number) => { const g = S.realms[id]?.gone; return g !== undefined && g <= until; };
  const both = LA.realms.filter((r) => r.founded <= split && !(r.gone !== undefined && r.gone <= split) && LB.realms[r.id]?.name === r.name), saved = both.filter((r) => dead(LA, r.id) && !dead(LB, r.id)), lost = both.filter((r) => !dead(LA, r.id) && dead(LB, r.id));
  const list = (l: { name: string }[]) => (l.length > 3 ? `${l.slice(0, 3).map((r) => r.name).join(', ')} und ${l.length - 3} weitere` : l.map((r) => r.name).join(', ').replace(/, ([^,]*)$/, ' und $1'));
  if (saved.length) out.push(`Nur in „${names[1]}“ überlebt: ${list(saved)}.`);
  if (lost.length) out.push(`Nur in „${names[0]}“ überlebt: ${list(lost)}.`);
  const ta = at(a, ['tote'], to), tb = at(b, ['tote'], to);
  if (Math.max(ta, tb) > 0 && Math.abs(ta - tb) > Math.max(ta, tb) * 0.05) out.push(`Mehr Blut fließt in „${names[ta > tb ? 0 : 1]}“: ${nf.format(+Math.abs(ta - tb).toPrecision(2))} Kriegstote mehr.`);
  return out;
}

/** Wendepunkte im gezeigten Jahr. Platzhalter wie im Logbuch, damit man die Seiten gleich öffnen kann. */
export function turningPoints(A: Age): string[] {
  const out: string[] = [], realms = A.realms.filter(alive).sort((a, b) => b.pop - a.pop), war = A.wars.filter((w) => w.end === undefined).sort((a, b) => b.dead - a.dead)[0], weak = realms.filter((r) => r.army > 0).sort((a, b) => a.pop - b.pop)[0], town = A.cities.filter(alive).sort((a, b) => b.pop - a.pop)[0];
  if (war) out.push(`Noch nicht entschieden: ${war.name}. Lass die andere Seite siegen.`);
  if (realms[0]) out.push(`{r:${realms[0].id}} ist das mächtigste Reich. Was geschieht, wenn sein Herrscher jetzt stirbt?`);
  if (town) out.push(`{c:${town.id}} ist die größte Stadt. Schick ihr unter „Schicksal“ eine Seuche oder ein Erdbeben.`);
  if (weak && weak !== realms[0]) out.push(`{r:${weak.id}} ist das kleinste Reich. Schenk ihm Land und sieh zu, ob es sich hält.`);
  return out.slice(0, 3);
}
