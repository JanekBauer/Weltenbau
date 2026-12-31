/** Schicksalsschläge und Glücksfälle, die von Hand ausgelöst werden. */
import { clamp } from '../vec';
import { km, type Ground } from './ground';
import { checkRealm, citiesOf, cityOf, revolt } from './politics';
import { crownKin, view } from './dynasty';
import { KAMPF, KLUG, nameRef } from './persons';
import { outbreak } from './seasons';
import { addNest, shore } from './shadow';
import { spread } from './settle';
import { Teller } from './teller';
import { NO_FOLK, NO_REALM, alive, type Age, type City, type Happening } from './types';

export type Fate = 'vulkan' | 'beben' | 'duerre' | 'seuche' | 'aufstand' | 'ernte' | 'eroberer' | 'weise' | 'erfindung' | 'piraten';
export const FATES: { id: Fate; name: string; hint: string; good: boolean }[] = [
  { id: 'vulkan', name: 'Vulkanausbruch', hint: 'Zerstört, was nahe liegt. Asche verdirbt die Ernte ringsum.', good: false },
  { id: 'beben', name: 'Erdbeben', hint: 'Mauern stürzen ein, Städte im Umkreis verlieren Einwohner.', good: false },
  { id: 'duerre', name: 'Große Dürre', hint: 'Hunger in weitem Umkreis, das Volk wird unruhig.', good: false },
  { id: 'seuche', name: 'Seuche', hint: 'Bricht in der nächsten Stadt aus und folgt den Handelswegen.', good: false },
  { id: 'aufstand', name: 'Aufstand', hint: 'Die nächste Stadt sagt sich von ihrem Reich los.', good: false },
  { id: 'piraten', name: 'Piraten', hint: 'An der nächsten Küste entsteht ein Piratennest und lauert den Handelsschiffen auf.', good: false },
  { id: 'ernte', name: 'Reiche Jahre', hint: 'Volle Speicher, mehr Menschen und Ruhe im Land.', good: true },
  { id: 'eroberer', name: 'Großer Eroberer', hint: 'Das Reich an dieser Stelle bekommt einen kriegerischen Herrscher und ein großes Heer.', good: true },
  { id: 'weise', name: 'Weiser Herrscher', hint: 'Das Reich an dieser Stelle wird klug regiert, und die Unruhe legt sich.', good: true },
  { id: 'erfindung', name: 'Große Erfindung', hint: 'Das Volk der nächsten Stadt macht einen Sprung im Wissen.', good: true },
];
const NEAR = 700;
/** Reichweite in km, Anteil der Opfer auf dem Land und in den Städten, jeweils in der Mitte */
export const REACH: Partial<Record<Fate, [number, number, number]>> = { vulkan: [480, 0.5, 0.55], beben: [520, 0.08, 0.38], duerre: [1100, 0.32, 0.22], ernte: [1100, 0, 0] };

function nextCity(A: Age, G: Ground, cell: number, fit: (c: City) => boolean = () => true, most = NEAR): City | undefined {
  let best: City | undefined, d = most;
  for (const c of A.cities) if (alive(c) && fit(c)) { const e = km(G.S, c.cell, cell); if (e < d) { d = e; best = c; } }
  return best;
}
const realmAt = (A: Age, G: Ground, cell: number) => (A.owner[cell] !== NO_REALM && alive(A.realms[A.owner[cell]]) ? A.realms[A.owner[cell]] : A.realms[nextCity(A, G, cell)?.realm ?? -1]);
/** Eine Stadt kann nur abfallen, wenn ihr Reich danach noch eine hat */
const canLeave = (A: Age) => (c: City) => { const r = A.realms[c.realm]; return r.capital !== c.id && citiesOf(A, r.id).length > 1; };

/** Warum das hier nicht geht, oder nichts */
export function whyNot(A: Age, G: Ground, what: Fate, cell: number): string | undefined {
  if (G.wet[cell]) return 'Tippe auf Land.';
  if (what === 'piraten') { const at = shore(G, cell); if (at < 0) return 'Piraten brauchen eine Küste in der Nähe.'; if (A.nests?.some((n) => n.gone === undefined && n.cell === at)) return 'Hier hausen schon Piraten.'; }
  if (what === 'seuche' || what === 'erfindung') { if (!nextCity(A, G, cell)) return 'In der Nähe liegt keine Stadt.'; }
  if (what === 'seuche' && A.plagues.some((p) => p.now.includes(nextCity(A, G, cell)!.id))) return 'Hier wütet schon eine Seuche.';
  if (what === 'aufstand' && !nextCity(A, G, cell, canLeave(A))) return 'Hier gibt es keine Stadt, die abfallen kann. Hauptstädte bleiben ihrem Reich treu.';
  if ((what === 'eroberer' || what === 'weise') && !realmAt(A, G, cell)) return 'Dieses Land gehört zu keinem Reich.';
}

const thousands = (n: number) => (n > 2e6 ? `${Math.round(n / 1e6)} Millionen` : n > 2000 ? `${Math.round(n / 1000)} Tausend` : 'einige Hundert');

/** Was hier geschähe, mit Platzhaltern wie im Logbuch. Würfelt nicht und ändert nichts. */
export function foresee(A: Age, G: Ground, what: Fate, cell: number): string {
  const no = whyNot(A, G, what, cell);
  if (no) return no;
  const reach = REACH[what], city = nextCity(A, G, cell);
  if (reach) {
    let lost = 0, folk = 0, towns = 0;
    const [radius, land, town] = reach, count = (n: number, at: number, part: number) => { const near = 1 - km(G.S, at, cell) / radius; if (near <= 0) return false; folk += n; lost += n * part * Math.sqrt(near); return true; };
    for (const c of G.land) if (A.pop[c]) count(A.pop[c], c, land);
    for (const c of A.cities) if (alive(c) && count(c.pop, c.cell, town)) { towns++; if (what === 'vulkan' && km(G.S, c.cell, cell) < Math.max(70, G.S.spacingKm * 0.6)) lost += c.pop - c.pop * town; }
    if (folk < 100) return 'Hier lebt kaum jemand.';
    return `Im Umkreis leben ${thousands(folk)} Menschen${towns ? `, dazu gehören ${towns === 1 ? 'eine Stadt' : `${towns} Städte`}` : ''}.${what === 'ernte' ? '' : ` Davon würden ${thousands(lost)} sterben.`}`;
  }
  if (what === 'piraten') return 'Das Nest entstünde an der nächsten Küste.';
  if (what === 'seuche') return `Sie bräche in {c:${city!.id}} aus.`;
  if (what === 'erfindung') return `Sie gelänge in {c:${city!.id}}, dem Volk der {k:${city!.culture}}.`;
  if (what === 'aufstand') { const c = nextCity(A, G, cell, canLeave(A))!; return `{c:${c.id}} würde sich von {r:${c.realm}} lossagen.`; }
  return `Es träfe {r:${realmAt(A, G, cell)!.id}}.`;
}

/** Lässt es geschehen. Vorher mit `whyNot` prüfen. */
export function fate(A: Age, G: Ground, what: Fate, cell: number): Happening[] {
  const T = new Teller(A), city = nextCity(A, G, cell), here = A.owner[cell] === NO_REALM ? [] : [A.owner[cell]];
  // Wirkt auf alles im Umkreis, in der Mitte am stärksten. Liefert die Zahl der Opfer.
  const around = (radius: number, onLand: number, onCity: number, each?: (c: City, near: number) => void) => {
    let lost = 0;
    for (const c of G.land) if (A.pop[c]) { const near = 1 - km(G.S, c, cell) / radius; if (near > 0) { const gone = A.pop[c] * onLand * Math.sqrt(near); A.pop[c] -= gone; lost += gone; } }
    for (const c of A.cities) if (alive(c)) { const near = 1 - km(G.S, c.cell, cell) / radius; if (near > 0) { const gone = c.pop * onCity * Math.sqrt(near); c.pop -= gone; lost += gone; each?.(c, near); } }
    return lost;
  };
  const dead = (n: number) => (n > 500 ? ` Etwa ${thousands(n)} Menschen sterben.` : '');
  const by = city ? ` bei {c:${city.id}}` : A.folk[cell] !== NO_FOLK ? ` im Land der {k:${A.folk[cell]}}` : '';
  if (what === 'vulkan') {
    const buried: City[] = [];
    let under = 0;
    const n = around(...REACH.vulkan!, (c, near) => {
      c.wealth *= 1 - 0.6 * near; c.unrest += 0.3 * near;
      if (km(G.S, c.cell, cell) < Math.max(70, G.S.spacingKm * 0.6)) { c.gone = A.year; c.end = `Im Jahr ${A.year} unter Asche begraben.`; A.dirty = true; under += c.pop; buried.push(c); }
    }) + under;
    T.tell('not', cell, 3, `${buried.length ? `Ein Vulkan bricht aus und begräbt {c:${buried[0].id}} unter Asche.` : `Ein Vulkan bricht aus${by}. Asche verdunkelt den Himmel.`}${dead(n)}`, [...new Set([...here, ...buried.map((c) => c.realm)])]);
  } else if (what === 'beben') {
    let walls = 0;
    const n = around(...REACH.beben!, (c, near) => { c.wealth *= 1 - 0.4 * near; c.unrest += 0.15 * near; if (near > 0.45 && c.walls !== undefined) { c.walls = undefined; walls++; } });
    T.tell('not', cell, n > 50000 ? 3 : 2, `Die Erde bebt${by}.${walls ? ` ${walls === 1 ? 'Eine Stadtmauer stürzt' : `In ${walls} Städten stürzen die Mauern`} ein.` : ''}${dead(n)}`, here);
  } else if (what === 'duerre') {
    const n = around(...REACH.duerre!, (c, near) => { c.unrest += 0.45 * near; c.has[0] *= 1 - near; });
    T.tell('not', cell, 3, `Eine große Dürre trifft das Land${by.replace(' im Land der', ' der')}. Die Ernte verdorrt auf den Feldern.${dead(n)}`, here);
  } else if (what === 'ernte') {
    for (const c of G.land) if (A.pop[c]) { const near = 1 - km(G.S, c, cell) / 1100; if (near > 0) A.pop[c] *= 1 + 0.22 * Math.sqrt(near); }
    for (const c of A.cities) if (alive(c)) { const near = 1 - km(G.S, c.cell, cell) / 1100; if (near > 0) { c.pop *= 1 + 0.18 * near; c.wealth *= 1 + 0.3 * near; c.unrest = Math.max(0, c.unrest - 0.6 * near); } }
    T.tell('not', cell, 2, `Reiche Jahre${by}: Die Speicher sind voll, und die Menschen feiern.`, here);
  } else if (what === 'piraten') {
    const n = addNest(A, T, shore(G, cell), 14);
    T.tell('pirat', n.cell, 3, `${n.captain} sammelt Gesetzlose um sich. Von „${n.name}“ aus lauern sie den Handelsschiffen auf.`, here);
  } else if (what === 'seuche') {
    outbreak(A, T, city!.id, 0.3 + 0.2 * T.r());
  } else if (what === 'erfindung') {
    const c = city!, k = A.cultures[c.culture];
    k.tech = clamp(k.tech + 0.08, 0, 1.1);
    c.wealth *= 1.4;
    T.tell('wissen', c.cell, 3, `In {c:${c.id}} macht ein kluger Kopf eine große Erfindung. Die {k:${k.id}} eilen ihren Nachbarn voraus.`, [c.realm]);
  } else if (what === 'aufstand') {
    const c = nextCity(A, G, cell, canLeave(A))!;
    revolt(A, G, T, c);
    spread(A, G);
  } else {
    const r = realmAt(A, G, cell)!, war = what === 'eroberer', p = crownKin(A, T, r);
    p.stats[KAMPF] = war ? 1 : 0.1; p.stats[KLUG] = war ? 0.75 : 1; view(A, r);
    r.tired = 0;
    if (war) { r.army = r.army * 1.8 + r.pop * 0.006; r.gold = Math.max(r.gold, 0) + r.pop * 0.02; } else r.gold = Math.max(r.gold, 0) + r.pop * 0.01;
    for (const c of citiesOf(A, r.id)) c.unrest = Math.max(0, c.unrest - (war ? 0.3 : 0.9));
    T.tell('herrscher', cityOf(A, r).cell, 3, war ? `${nameRef(p)} aus dem Haus {h:${p.house}} besteigt den Thron von {r:${r.id}} und sammelt ein gewaltiges Heer.` : `${nameRef(p)} aus dem Haus {h:${p.house}} regiert {r:${r.id}} mit Weisheit. Das Land kommt zur Ruhe.`, [r.id]);
  }
  if (what === 'vulkan' && A.dirty) { for (const r of A.realms) if (alive(r)) checkRealm(A, T, r.id); spread(A, G); }
  return T.log;
}
