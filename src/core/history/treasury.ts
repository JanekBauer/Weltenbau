/** Staatskassen: Frieden füllt sie, Krieg und Pracht leeren sie. Wer zu lange auf Pump lebt, geht bankrott. */
import { clamp } from '../vec';
import type { Teller } from './teller';
import { pay } from './troops';
import { alive, tieKey, type Age, type City, type Realm } from './types';

/** So viel nimmt ein Reich ungefähr im Jahr ein */
export const incomeOf = (r: Realm) => r.pop * 0.0038 + 20;
/** Ab so vielen Jahreseinnahmen Schulden gibt niemand mehr Kredit */
const LIMIT = 3;
/** So lange leihen Geldgeber nach einem Bankrott nichts mehr */
const BURNT = 25;

/** Ein Jahr Haushalt eines Reichs, das niemand spielt. `income`: Steuern und Zölle, `wars`: Zahl der laufenden Kriege */
export function treasuryYear(A: Age, T: Teller, r: Realm, own: City[], income: number, wars: number) {
  // Ein Feldzug kostet je Kopf doppelt so viel wie Garnisonen. Viele Adlige, wenig Klugheit: ein teurer Hof
  const army = r.army * 0.2 * pay(A, r) * (wars ? 2 : 1), court = income * clamp(0.22 + 5 * r.strata[0] + 0.14 * (1 - r.ruler.wise), 0.2, 0.55), debt = Math.max(0, -r.gold);
  r.gold += income - army - court - own.length * 8 - debt * 0.07 - Math.max(0, r.gold) * 0.05;
  const burnt = r.broke !== undefined && A.year - r.broke < BURNT;
  if (r.gold >= 0) return;
  // Sondersteuern
  for (const c of own) c.unrest += 0.008;
  if (burnt) { r.gold = Math.max(r.gold, -income * 0.4); return; }
  if (-r.gold > LIMIT * income) bankrupt(A, T, r, own, income);
}

function bankrupt(A: Age, T: Teller, r: Realm, own: City[], income: number) {
  const debt = -r.gold, lenders = A.realms.filter((x) => x !== r && alive(x) && x.gold > income * 0.5 && A.ties[tieKey(x.id, r.id)]?.touch >= A.year - 1 && !A.wars.some((w) => w.end === undefined && w.sides.flat().includes(r.id) && w.sides.flat().includes(x.id))).sort((a, b) => b.gold - a.gold), bank = lenders[0];
  r.gold = 0; r.broke = A.year; r.army *= 0.6; r.tired = Math.min(1.4, r.tired + 0.35);
  for (const c of own) { c.unrest += c.id === r.capital ? 0.05 : 0.14; c.wealth *= 0.88; }
  if (bank) {
    // Wie die Bankhäuser von Florenz, als England 1345 nicht zahlte
    bank.gold -= Math.min(bank.gold * 0.4, debt * 0.4); A.ties[tieKey(bank.id, r.id)].mood -= 18; const c = A.cities[bank.capital]; c.wealth *= 0.85;
  }
  T.tell('not', A.cities[r.capital].cell, r.cities > 14 ? 3 : r.cities > 4 ? 2 : 1, `{r:${r.id}} kann seine Schulden nicht mehr bezahlen. Söldner ziehen ohne Sold ab${bank ? `, und in {c:${bank.capital}} verlieren die Geldgeber ihr Vermögen` : ''}.`, bank ? [r.id, bank.id] : [r.id]);
}
