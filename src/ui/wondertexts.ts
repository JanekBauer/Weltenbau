/** Naturwunder zum Lesen */
import type { Session } from '../app/session';
import { WonderKind as K, findWonders, type Wonder } from '../core/wonders';
import type { Nature } from '../core/nature';
import { nf } from './dom';
import type { Row } from './layers';

/** Farben nach dem, was das Wunder schuf: Wasser, Feuer, Wind und Trockenheit, Leben, Eis */
export const WONDERS: { name: string; many: string; color: string; how: string; earth: string }[] = [
  { name: 'Wasserfall', many: 'Wasserfälle', color: '#1c6ea4', how: 'Der Fluss läuft über eine harte Schicht und spült die weichere darunter fort. Die Kante bricht nach und nach ab, und der Fall wandert langsam flussaufwärts. Schiffe kommen hier nicht weiter, Waren müssen getragen werden.', earth: 'Der höchste Wasserfall der Erde ist der Salto Ángel in Venezuela mit 979 m. Die Niagarafälle sind keine 60 m hoch, aber zusammen über 1 km breit.' },
  { name: 'Große Schlucht', many: 'Schluchten', color: '#a5462a', how: 'Während sich das Land hob, schnitt sich der Fluss immer tiefer hinein. Sand und Kies im Wasser wirken dabei wie eine Feile. In den Wänden liegen die Schichten offen, unten die ältesten.', earth: 'Der Grand Canyon ist 447 km lang und bis 1,8 km tief. Noch tiefer ist die Schlucht des Yarlung Tsangpo in Tibet, stellenweise über 5.300 m.' },
  { name: 'Tal der Geysire', many: 'Geysire', color: '#d0471f', how: 'Heißes Gestein erhitzt Wasser in engen Spalten weit über 100 °C. Kochen kann es unter dem Druck erst nicht. Steigen die ersten Blasen auf, fällt der Druck, und alles schießt auf einmal heraus. Rundum dampfen bunte Quellen, in denen nur Bakterien leben.', earth: 'Auf der ganzen Erde gibt es weniger als 1.000 Geysire, etwa die Hälfte davon in Yellowstone. Weitere liegen auf Kamtschatka, in Neuseeland und in Chile.' },
  { name: 'Riesenhöhle', many: 'Höhlen', color: '#6a4c93', how: 'Regen nimmt im Boden Kohlensäure auf und löst den Kalkstein entlang feiner Risse. Über Hunderttausende Jahre werden daraus Gänge, Hallen und unterirdische Flüsse. Tropfendes Wasser baut Säulen aus Stein, oft nur einen Zentimeter in hundert Jahren.', earth: 'Die längste bekannte Höhle der Erde ist die Mammoth Cave in Kentucky mit rund 680 km vermessenen Gängen.' },
  { name: 'Tafelberge', many: 'Tafelberge', color: '#8f5a23', how: 'Eine harte Deckschicht schützte den Sandstein darunter, ringsum trugen Regen und Flüsse alles ab. Stehen blieben Berge mit steilen Wänden und flachem Gipfel. Oben leben Pflanzen und Tiere abgeschnitten wie auf einer Insel.', earth: 'So sehen die Tepuis in Venezuela aus. Vom Auyan-Tepui stürzt der höchste Wasserfall der Erde.' },
  { name: 'Salzebene', many: 'Salzebenen', color: '#5d7f8c', how: 'Flüsse enden hier ohne Weg zum Meer. Das Wasser verdunstet, das gelöste Salz bleibt liegen, Schicht um Schicht. Nach seltenem Regen steht das Wasser fingerhoch und spiegelt den ganzen Himmel.', earth: 'Die größte Salzebene der Erde ist der Salar de Uyuni in Bolivien mit rund 10.000 km². Sein Salz wird bis heute abgebaut.' },
  { name: 'Felsbögen', many: 'Felsbögen', color: '#c2622d', how: 'Frost, Salz und seltene Regengüsse brechen Körner aus dem Sandstein, zuerst an weichen Stellen am Fuß. Aus schmalen Rippen werden Fenster, dann freie Bögen, am Ende einzelne Nadeln.', earth: 'Im Nationalpark Arches in Utah stehen mehr als 2.000 solcher Bögen.' },
  { name: 'Sandmeer', many: 'Sandmeere', color: '#c79a2b', how: 'Der Wind treibt Sand zusammen, der einst Flussbett oder Seegrund war. Weht er aus wechselnden Richtungen, wachsen Dünen zu Sternen mit mehreren Armen und bleiben fast am Ort. Manche Hänge brummen, wenn der Sand abrutscht.', earth: 'Die höchsten Dünen der Erde in der Badain Jaran in China sind im Mittel 330 m hoch, einzelne über 460 m. Die Rub al-Chali in Arabien ist das größte zusammenhängende Sandmeer.' },
  { name: 'Wald der Riesenbäume', many: 'Riesenbäume', color: '#1f7a4d', how: 'Milde Winter, viel Regen und Nebel vom Meer lassen Nadelbäume sehr alt und sehr hoch werden. Ihre dicke Rinde hält Feuer aus. In den Kronen wachsen Farne und Moose auf eigenem Boden.', earth: 'Die Küstenmammutbäume in Kalifornien sind die höchsten Bäume der Erde, der höchste misst rund 115 m. Manche sind über 2.000 Jahre alt.' },
  { name: 'Großer Gletscher', many: 'Gletscher', color: '#3a8fb7', how: 'Oben fällt mehr Schnee, als schmilzt. Unter seinem Gewicht wird er zu Eis und fließt wie zäher Honig ins Tal, meist einige Zentimeter bis Meter am Tag. Dabei hobelt er breite Täler aus und schiebt Schutt vor sich her.', earth: 'Der Aletschgletscher in den Alpen ist rund 23 km lang und an der dicksten Stelle über 900 m dick.' },
  { name: 'Basaltsäulen', many: 'Basaltsäulen', color: '#3f4a5c', how: 'Ein dicker Lavastrom kühlte langsam ab und zog sich zusammen. Dabei riss er in regelmäßige Säulen, meist mit sechs Ecken, so wie Schlamm beim Trocknen in Felder springt. Das Meer hat sie freigelegt.', earth: 'Am Giant’s Causeway in Nordirland stehen etwa 40.000 solcher Säulen. Die Sage erzählt, ein Riese habe sie als Weg nach Schottland gebaut.' },
  { name: 'Knochenfeld der Urzeit', many: 'Urzeitknochen', color: '#7d6b52', how: 'Tiere versanken in Flussschlamm, bevor Aasfresser kamen. Minerale ersetzten die Knochen, und Gestein begrub sie. Heute trägt der Regen die Schichten ab, und weil kaum etwas wächst, liegen die Reste frei.', earth: 'Solche Felder gibt es in der Wüste Gobi und in den Badlands Nordamerikas. Funde von Riesenknochen könnten Sagen über Drachen und Greife genährt haben.' },
];
const about = (w: Wonder): string => {
  const n = nf.format(w.size);
  switch (w.kind) {
    case K.Wasserfall: return `Hier stürzen im Mittel ${nf.format(Math.round(w.flow / 10) * 10)} m³ Wasser in der Sekunde rund ${n} m tief. ${w.size > 300 ? 'Ein Teil davon zerstäubt zu Nebel, bevor er unten ankommt.' : w.flow > 1500 ? 'Das Donnern ist kilometerweit zu hören, und über der Gischt steht oft ein Regenbogen.' : 'Am Fuß hat das Wasser ein tiefes Becken ausgekolkt.'}`;
    case K.Schlucht: return `Der Fluss hat sich hier rund ${n} m tief eingegraben.`;
    case K.Geysire: return `Die größte Fontäne steigt bis zu ${n} m hoch.`;
    case K.Hoehle: return `Das Netz der Gänge ist rund ${n} km lang.`;
    case K.Tafelberg: return `Die Wände fallen bis zu ${n} m senkrecht ab.`;
    case K.Salzebene: return `Das Salz bedeckt rund ${n} km².`;
    case K.Felsbogen: return `Der größte Bogen spannt sich über ${n} m.`;
    case K.Sandmeer: return `Die höchsten Dünen ragen ${n} m auf.`;
    case K.Riesenbaeume: return `Die höchsten Bäume sind hier etwa ${n} m hoch.`;
    case K.Gletscher: return `Das Eis ist bis zu ${n} m dick.`;
    case K.Basaltsaeulen: return `Die Säulen sind bis zu ${n} m hoch.`;
    default: return 'Aus dem Fels ragen Wirbel, Rippen und Zähne ausgestorbener Tiere.';
  }
};
export const wonderText = (w: Wonder): string[] => [about(w), WONDERS[w.kind].how, WONDERS[w.kind].earth];
const made = new WeakMap<Nature, { sea: number; list: Wonder[] }>();
export function wondersOf(s: Session): Wonder[] {
  const N = s.nature, w = s.world;
  if (!N || N.climate.rain.length !== w.cells) return [];
  let got = made.get(N);
  if (!got || got.sea !== w.sea) made.set(N, (got = { sea: w.sea, list: findWonders(s.sphere, w, N) }));
  return got.list;
}
/** Wunder an dieser Zelle */
export const wonderAt = (s: Session, c: number): Wonder | null => wondersOf(s).find((w) => w.cell === c) ?? null;
/** Legende: ein Eintrag je Art. Jeder Tipp führt zum nächsten Ort dieser Art. */
const turn = new Map<number, number>();
export function wonderRows(s: Session, look?: (cell: number) => void): Row[] {
  const list = wondersOf(s);
  return WONDERS.flatMap((k, i): Row[] => {
    const all = list.filter((w) => w.kind === i);
    return all.length ? [[k.color, `${k.many} (${all.length})`, () => { const n = (turn.get(i) ?? 0) % all.length; turn.set(i, n + 1); look?.(all[n].cell); }, i]] : [];
  });
}
/** Zeichen in einem Feld von −10 bis 10 */
export const WONDER_SIGNS = [
  'M-8 -6H-3V-4C-3 0 -4 4 -4 7M-1 -6C-1 -1 -1 3 -1.200 7M2 -6C2 -1 2 3 1.800 7M5 -6C5 -1 5 3 5 7M-8 -6V-3M-3 -6H5L8 -7M-7 7.500C-4 5.800 -2 9 1 7.500S5 6 8 7.500',
  'M-9 -6H-5L-4 -2H-3L-1.500 7H1.500L3 -2H4L5 -6H9',
  'M0 7V-1M-2.500 7C-2.500 1 -2.500 -2 -6 -4M2.500 7C2.500 1 2.500 -2 6 -4M0 -1C0 -4 -2 -6 -3.500 -7M0 -1C0 -4 2 -6 3.500 -7M-7 7.500H7',
  'M-8 7V1C-8 -9 8 -9 8 1V7M-4 -5V-1M0 -6.500V1M4 -5V-2M-3 7V4M2 7V3',
  'M-9 7L-6 5L-5 -4H5L6 5L9 7M-1.500 -4L-2 3M2 -4L2.500 1',
  'M-8 -4H8M-8 4H8M-5 -4L-2 0L-5 4M-2 0H3M3 0L5.500 -4M3 0L5.500 4',
  'M-8 7V-1C-8 -7 8 -8 8 0V7H4V1C4 -3 -3 -3 -3.500 1V7Z',
  'M-9 6C-5 5 -3 -4 1 -5C2 -1 5 5 9 6M1 -5C-.500 -1 1 2 -1 6',
  'M0 8V-8M0 -8L-3 -3M0 -8L3 -3M0 -4L-4 1M0 -4L4 1M0 0L-5 5M0 0L5 5',
  'M-8 -6L-3 -7L0 -3L4 -7L8 -5M-5 -5C-5 0 -2 3 -2 7M0 -3C0 1 1 3 1 7M5 -5C5 0 4 3 4 7',
  'M-7 7V0L-5 -1.500L-3 0V7M-3 7V-5L-1 -6.500L1 -5V7M1 0V-1L3 -2.500L5 -1V7M5 7V3L6.500 2L8 3V7',
  'M-7 -4C-9 -6 -6 -8 -5 -6C-3 -7 -3 -4 -4.500 -3.500L3.500 4.500C4 3 7 3 6 5C8 6 6 9 4 7C2 8 1.500 5.500 3 5L-5 -3C-5.500 -1.500 -8 -2 -7 -4Z',
];
