/** Städte vergehen: geschleift im Krieg oder langsam verlassen. Ihre Ruinen bleiben auf der Karte, und manchmal entsteht daneben eine neue Stadt. */
import { km, isOre, type Ground } from './ground';
import { played } from './me';
import { akin } from './split';
import type { Teller } from './teller';
import { alive, type Age, type City, type Realm, type War } from './types';

const holy = (A: Age, c: City) => A.faiths.some((f) => f.holy === c.id && f.gone === undefined);
function end(A: Age, c: City, why: string) { c.gone = A.year; c.end = why; A.dirty = true; delete c.lord; delete c.fades; }
/** Wer fliehen kann, zieht in die nächste Stadt. */
function flee(A: Age, G: Ground, c: City, people: number) {
  let best: City | undefined, d = 2500;
  for (const x of A.cities) if (x !== c && alive(x)) { const e = km(G.S, x.cell, c.cell) * (x.realm === c.realm ? 0.7 : 1); if (e < d) { d = e; best = x; } }
  if (best) best.pop += Math.min(people, best.pop * 0.5);
  return best;
}

/** Selten verliert eine kleinere Stadt, wovon sie lebt. Sie schrumpft über Jahrzehnte und wird schließlich verlassen. */
export function wane(A: Age, G: Ground, T: Teller, c: City, capital: boolean) {
  if (c.fades === undefined) {
    // Ein Würfel für alle Fälle, damit große Städte den Zufall nicht verschieben
    if (T.r() > 0.00012 || capital || c.pop > 60000 || A.year - c.founded < 80 || c.wonder || holy(A, c) || played(A, A.realms[c.realm])) return;
    const dry = [4, 5, 6].includes(G.biome[c.cell]);
    c.fades = A.year;
    T.tell('not', c.cell, 1, `${isOre(G.ore[c.cell]) ? `Die Gruben um {c:${c.id}} sind erschöpft.` : c.port ? `Der Hafen von {c:${c.id}} versandet.` : dry ? `Rund um {c:${c.id}} versiegen die Brunnen.` : G.river[c.cell] ? `Der Fluss verlässt sein altes Bett und fließt nicht mehr an {c:${c.id}} vorbei.` : `Die Handelswege führen nicht mehr über {c:${c.id}}.`} Die ersten Familien ziehen fort.`, [c.realm]);
  } else if (capital || played(A, A.realms[c.realm])) delete c.fades;
  else if (c.pop < Math.max(600, (c.peak ?? 0) * 0.15) && A.year - c.fades > 25) {
    end(A, c, 'Die letzten Bewohner zogen fort.');
    const to = flee(A, G, c, c.pop * 0.8);
    T.tell('not', c.cell, 2, `{c:${c.id}} ist verlassen.${to ? ` Die letzten Bewohner ziehen nach {c:${to.id}}.` : ''} Zurück bleiben Ruinen.`, [c.realm]);
  }
}

/** Nicht jeder Sieger will herrschen: Alter Hass, fremder Glaube und Beutelust enden manchmal damit, dass die Stadt brennt. Die Stadt gehört schon dem Sieger. */
export function razed(A: Age, G: Ground, T: Teller, c: City, by: Realm, foe: Realm, w: War): boolean {
  if (played(A, by) || played(A, foe) || w.goal === c.id || w.reason === 'aufstand' || by.culture === c.culture || holy(A, c)) return false;
  const race = A.races[A.cultures[by.culture].race], hate = (w.reason === 'rache' ? 2 : w.reason === 'glaube' || w.reason === 'beute' ? 1.5 : 0.6) * race.war * (A.cultures[c.culture].race === race.id ? 0.7 : 1.2) * (0.5 + by.ruler.war);
  if (T.r() > 0.011 * hate) return false;
  const last = foe.capital === c.id;
  end(A, c, `Im Jahr ${A.year} von {r:${by.id}} zerstört.`);
  const dead = c.pop * 0.45, to = flee(A, G, c, c.pop * 0.4);
  w.dead += Math.round(dead);
  T.tell('schlacht', c.cell, last || c.pop > 80000 ? 3 : 2, `{r:${by.id}} erobert {c:${c.id}}${last ? `, die Hauptstadt von {r:${foe.id}},` : ''} und lässt die Stadt niederbrennen.${to ? ` Wer entkommt, flieht nach {c:${to.id}}.` : ''}`, [by.id, foe.id]);
  return true;
}

/** Wächst an einer alten Ruine wieder eine Stadt, trägt sie bei verwandten Völkern den alten Namen weiter. */
export function newTownName(A: Age, G: Ground, cell: number, folk: number): string | undefined {
  const old = A.cities.find((c) => c.gone !== undefined && akin(A, c.culture, folk) && km(G.S, c.cell, cell) < Math.max(160, G.S.spacingKm * 1.5));
  if (!old || /^Neu-/.test(old.name)) return;
  const name = `Neu-${old.name}`;
  return A.cities.some((c) => c.name === name) || A.villages?.some((v) => v.name === name) ? undefined : name;
}
