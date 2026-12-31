/** Texte zu Platten, Gelände und neuen Welten: was an den Rändern geschieht und womit es sich auf der Erde vergleichen lässt. */
import type { Sphere } from '../core/sphere';
import { velocityAt } from '../core/tectonics';
import { add, dot, norm, scale, sub, type Vec3 } from '../core/vec';
import type { ClimateParams, Params, World } from '../core/world';
import { heading } from '../view/camera';
import { nf } from './dom';

export type Meeting = 'zusammen' | 'auseinander' | 'vorbei' | 'gemischt' | 'ruhig';
export interface Border { other: number; km: number; how: Meeting; /** cm im Jahr */ speed: number; /** Anteil Kontinent auf der eigenen und der anderen Seite */ own: number; far: number; /** Mitte des Rands */ at: Vec3 }

/** Ränder einer Platte, der längste zuerst. Zählt nur die eigenen Zellen und ist deshalb schnell genug für jeden Klick am Regler. */
export function borders(S: Sphere, w: World, id: number): Border[] {
  const { plate, crust } = w.f, turn = new Map(w.plates.map((p) => [p.id, p.w])), mine = turn.get(id), all = new Map<number, { n: number; open: number; shut: number; rel: number; own: number; far: number; at: Vec3 }>();
  if (!mine) return [];
  let total = 0;
  for (let c = 0; c < S.n; c++) if (plate[c] === id) {
    // Eine Zelle kann mehrere andere Platten berühren. Die Richtung des Rands ist das Mittel über ihre Kanten, sonst zählte jede Zacke.
    const near = new Map<number, { n: number; dir: Vec3; far: number }>();
    for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const m = S.nb[q], o = plate[m];
      if (o === id || !turn.has(o)) continue;
      const e = near.get(o) ?? { n: 0, dir: [0, 0, 0] as Vec3, far: 0 };
      e.n++; e.dir = add(e.dir, norm(sub(S.at(m), S.at(c)))); e.far += crust[m];
      near.set(o, e);
    }
    for (const [o, e] of near) {
      const a = S.at(c), v = velocityAt(sub(turn.get(o)!, mine), a), fast = Math.hypot(...v), part = dot(v, norm(e.dir)) / Math.max(1e-9, fast);
      let b = all.get(o);
      if (!b) all.set(o, (b = { n: 0, open: 0, shut: 0, rel: 0, own: 0, far: 0, at: [0, 0, 0] }));
      b.n += e.n; total += e.n; b.rel += fast * e.n; b.own += crust[c] * e.n; b.far += e.far; b.at = add(b.at, scale(a, e.n));
      if (part > 0.55) b.open += e.n; else if (part < -0.55) b.shut += e.n;
    }
  }
  // Der Rand läuft in Zacken um die Zellen, eine glatte Linie ist rund ein Fünftel kürzer
  const edge = (S.spacingKm / Math.sqrt(3)) * 0.8;
  return [...all].filter(([, b]) => b.n > total * 0.02).map(([other, b]): Border => {
    const speed = b.rel / b.n, open = b.open / b.n, shut = b.shut / b.n;
    return { other, km: b.n * edge, speed, how: speed < 0.3 ? 'ruhig' : open > 0.2 && shut > 0.2 ? 'gemischt' : open > 0.45 ? 'auseinander' : shut > 0.45 ? 'zusammen' : 'vorbei', own: b.own / b.n, far: b.far / b.n, at: norm(b.at) };
  }).sort((a, b) => b.km - a.km);
}
/** Himmelsrichtung des Rands, von der Mitte der Platte aus */
export const side = (mid: Vec3, at: Vec3) => heading(mid, sub(at, scale(mid, dot(mid, at)))).deg;

/** Zweiter Teil: was dabei geschieht. Er hängt nur von der Art des Rands und vom Gestein ab. */
export function borderWhy(b: Border): string {
  const land = (b.own > 0.5 ? 1 : 0) + (b.far > 0.5 ? 1 : 0);
  if (b.how === 'vorbei') return 'Das Gestein verhakt sich und reißt ruckartig los, wie am San-Andreas-Graben in Kalifornien.';
  if (b.how === 'gemischt') return 'So wechseln sich Gebirge oder Tiefseegräben mit jungem Meeresboden ab.';
  if (b.how === 'auseinander') return land === 2 ? 'Der Kontinent wird gedehnt und kann zerreißen, wie in Ostafrika.' : 'Dazwischen entsteht neuer Meeresboden, wie mitten im Atlantik.';
  if (b.how === 'zusammen') return land === 2 ? 'Zwei Kontinente falten sich auf, so entstand der Himalaja.' : land ? 'Meeresboden taucht unter den Kontinent, darüber wachsen Berge und Vulkane, wie in den Anden.' : 'Meeresboden taucht unter Meeresboden, darüber wachsen Inselbögen, wie bei den Marianen.';
  return '';
}
export function borderText(b: Border): string {
  const v = `mit ${nf.format(Math.round(b.speed * 10) / 10)} cm im Jahr`;
  return { ruhig: 'Beide bewegen sich fast gleich, hier ist es ruhig.', vorbei: `Sie gleiten ${v} aneinander vorbei.`, gemischt: `Sie drehen sich ${v} gegeneinander: An einem Teil stoßen sie zusammen, an einem anderen gehen sie auseinander.`, auseinander: `Sie entfernen sich ${v}.`, zusammen: `Sie bewegen sich ${v} aufeinander zu.` }[b.how];
}

/** Platten der Erde mit ihrer Fläche in Mio. km² */
const PLATES: [string, number][] = [['Pazifische Platte', 103], ['Nordamerikanische Platte', 76], ['Afrikanische Platte', 61], ['Australische Platte', 47], ['Somalische Platte', 17], ['Indische Platte', 12], ['Arabische Platte', 5], ['Karibische Platte', 3.3], ['Scotia-Platte vor der Antarktis', 1.6]];
const nearest = <T>(list: [T, number][], v: number) => list.reduce((a, b) => (Math.abs(Math.log(b[1] / v)) < Math.abs(Math.log(a[1] / v)) ? b : a));
/** `share` ist der Anteil an der Oberfläche der Welt */
export function sizeLike(share: number): string {
  const km = share * 510, [name, size] = nearest(PLATES, Math.max(0.01, km)), f = km / size;
  return f > 1.35 ? 'Sie ist größer als jede Platte der Erde.' : f < 0.7 ? 'Auf der Erde hieße sie Mikroplatte.' : `Sie ist etwa so groß wie die ${name} auf der Erde.`;
}
export function speedLike(cm: number): string {
  if (cm < 0.15) return '';
  const far = Math.round((cm * 500) / 50) * 50;
  return `${cm < 1 ? 'Das ist sehr langsam.' : cm < 2.2 ? 'Auf der Erde wären das langsame Platten wie am Rand der Arktis.' : cm < 5 ? 'Etwa so schnell wachsen Fingernägel.' : cm <= 15 ? 'Das gehört zum Schnellsten, was es auf der Erde gibt.' : 'So schnell ist heute keine Platte der Erde.'}${far ? ` In 50 Mio. Jahren wären das rund ${nf.format(far)} km.` : ''}`;
}

/** Mittlere Höhen auf der Erde. Eine Zelle ist größer als mancher Landkreis, einzelne Gipfel wären deshalb der falsche Vergleich. */
const HEIGHTS: [string, number][] = [['Dänemark', 34], ['Polen', 173], ['Deutschland', 263], ['Spanien', 660], ['Österreich', 910], ['der Iran', 1305], ['die Mongolei', 1580], ['Afghanistan', 1884], ['Kirgisistan', 2988], ['das Hochland von Tibet', 4600]];
export function heightLike(m: number): string {
  if (m < 15) return '';
  const [name, h] = nearest(HEIGHTS, m);
  return m > h * 1.25 && h === 4600 ? 'So hoch liegt auf der Erde keine ganze Gegend.' : `Im Mittel liegt ${name} etwa so hoch.`;
}

/** Wie der Ort im Vergleich mit allem Land dieser Welt liegt */
export function heightRank(w: { f: { height: ArrayLike<number> }; sea: number }, c: number): string {
  const H = w.f.height, here = H[c]; let land = 0, under = 0;
  if (here <= w.sea) return '';
  for (let i = 0; i < H.length; i++) if (H[i] > w.sea) { land++; if (H[i] < here) under++; }
  const p = Math.round((100 * under) / land);
  return p >= 99 ? 'Höher liegt in dieser Welt fast nichts.' : p <= 1 ? 'Tiefer liegt in dieser Welt fast kein Land.' : `Damit liegt der Ort höher als ${p} % des Landes dieser Welt.`;
}

export interface Model { id: string; name: string; text: string; params: Omit<Params, 'mountains'> & { mountains?: number }; climate?: ClimateParams; sea?: number }
/** Vorlagen für eine neue Welt. Sie stellen nur die Regler, alles bleibt änderbar. */
export const MODELS: Model[] = [
  { id: 'erde', name: 'Wie die Erde', text: 'Mehrere Kontinente, 15 Platten und ein Klima wie heute. Auf der Erde sind 29 % der Oberfläche Land.', params: { layout: 'erde', land: 0.32, plates: 15, prehistory: 200 } },
  { id: 'urkontinent', name: 'Urkontinent', text: 'So sah die Erde vor rund 250 Mio. Jahren aus: ein einziger Kontinent, Pangäa, und innen trockene Weiten. Er ist hier noch ganz, du siehst ihn selbst zerbrechen.', params: { layout: 'pangaea', land: 0.32, plates: 14, prehistory: 0 }, climate: { warm: 3, wet: 0.9 } },
  { id: 'eiszeit', name: 'Eiszeit', text: 'Wie vor 21.000 Jahren: 6 °C kälter, trockener, und das Meer steht rund 120 m tiefer, weil das Wasser im Eis steckt. Flache Meere fallen trocken.', params: { layout: 'erde', land: 0.32, plates: 15, prehistory: 200 }, climate: { warm: -6, wet: 0.8 }, sea: -120 },
  { id: 'treibhaus', name: 'Treibhaus', text: 'Wie zur Zeit der Dinosaurier: warm bis an die Pole, viel Regen und ein hoher Meeresspiegel, der die Ränder der Kontinente überflutet.', params: { layout: 'erde', land: 0.36, plates: 16, prehistory: 200 }, climate: { warm: 8, wet: 1.3 }, sea: 150 },
  { id: 'kohle', name: 'Steinkohlezeit', text: 'Wie vor rund 310 Mio. Jahren: Am Äquator wuchsen riesige Sumpfwälder, aus denen später Steinkohle wurde. Die Kontinente rückten gerade zu Pangäa zusammen, und im Süden lag Eis.', params: { layout: 'pangaea', land: 0.3, plates: 16, prehistory: 50 }, climate: { warm: -1, wet: 1.6 }, sea: 60 },
  { id: 'zukunft', name: 'Ferne Zukunft', text: 'In etwa 250 Mio. Jahren sollen alle Kontinente wieder zu einem zusammenwachsen, Pangäa Ultima. Forscher rechnen dort im Inneren mit großer Hitze und nur wenig Land, auf dem Säugetiere leben könnten.', params: { layout: 'pangaea', land: 0.32, plates: 12, prehistory: 0 }, climate: { warm: 11, wet: 0.7 } },
  { id: 'wasser', name: 'Wasserwelt', text: 'Vor rund 3 Mrd. Jahren ragte womöglich kaum Land aus dem Meer. Hier bleiben nur Inseln und ein paar kleine Länder.', params: { layout: 'inseln', land: 0.12, plates: 20, prehistory: 150 }, climate: { warm: 3, wet: 1.2 }, sea: 200 },
  { id: 'inseln', name: 'Inselmeer', text: 'Viel Wasser und verstreute Inseln. Seefahrt und Handel bestimmen die Geschichte.', params: { layout: 'inseln', land: 0.16, plates: 22, prehistory: 100 } },
  { id: 'wueste', name: 'Wüstenwelt', text: 'Viel Land, wenig Regen. Das Innere großer Kontinente bleibt trocken, weil die Luft ihr Wasser an der Küste verliert. Gelebt wird an Flüssen.', params: { layout: 'pangaea', land: 0.55, plates: 14, prehistory: 150 }, climate: { warm: 4, wet: 0.6 } },
];
export const LAYOUT_TEXTS: Record<Params['layout'], string> = {
  pangaea: 'Alles Land beginnt als ein Kontinent, wie Pangäa auf der Erde. Mit genug Vorgeschichte ist er schon zerbrochen.',
  erde: 'Mehrere Kontinente liegen von Anfang an verteilt, jeder auf einer eigenen Platte.',
  inseln: 'Viele kleine Landstücke statt großer Kontinente.',
  leer: '', vorlage: '',
};
export const platesText = (n: number) => (n < 9 ? 'Wenige große Platten: lange Ränder, ruhiges Inneres.' : n < 18 ? 'Auf der Erde sind es 7 oder 8 große und etwa 15 mittlere.' : 'Viele kleine Platten: mehr Ränder, mehr Gebirge und Vulkane.');
