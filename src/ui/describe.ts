import { velocityAt } from '../core/tectonics';
import { R2D, toLonLat, type Vec3 } from '../core/vec';
import { Cause, NO_PLATE, type GeoEvent, type World } from '../core/world';
import { heading } from '../view/camera';
import { age, nf } from './dom';

export const plateName = (w: World, id: number) => w.plates.find((p) => p.id === id)?.name ?? 'eine verschwundene Platte';

const WINDS = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
export const wind = (deg: number) => WINDS[Math.round(deg / 45) % 8];

export function coords(d: Vec3): string {
  const [lon, lat] = toLonLat(d), a = Math.round(lat * R2D), o = Math.round(lon * R2D);
  return `${Math.abs(a)}° ${a < 0 ? 'Süd' : 'Nord'}, ${Math.abs(o)}° ${o < 0 ? 'West' : 'Ost'}`;
}

export function terrain(w: World, c: number): string {
  const h = w.f.height[c] - w.sea, k = w.f.cause[c];
  if (h > 0) {
    if (k === Cause.Hotspot && !w.f.crust[c]) return 'Vulkaninsel';
    if (k === Cause.Inselbogen && !w.f.crust[c]) return 'Inselbogen';
    return h > 3000 ? 'Hochgebirge' : h > 1300 ? 'Gebirge' : h > 500 ? 'Bergland' : h > 200 ? 'Hügelland' : 'Tiefland';
  }
  if (k === Cause.Senke) return 'Binnenmeer';
  if (h > -250) return 'Flachmeer';
  if (k === Cause.Graben && h < -5500) return 'Tiefseegraben';
  if (k === Cause.Ruecken && h > -3600) return 'Mittelozeanischer Rücken';
  if (k === Cause.Hotspot && h > -3000) return 'Unterseeischer Vulkan';
  return h > -2000 ? 'Kontinentalhang' : 'Tiefsee';
}

/** Erklärt in ganzen Sätzen, wodurch der Ort entstanden ist. */
export function why(w: World, c: number): string {
  const f = w.f, ago = w.t - f.causeT[c], land = f.height[c] > w.sea;
  const own = plateName(w, f.plate[c]), other = f.causeBy[c] === NO_PLATE || f.causeBy[c] === f.plate[c] ? null : plateName(w, f.causeBy[c]);
  const since = ago < 10 ? 'Das geschieht gerade jetzt.' : `Zuletzt wirkte das vor ${age(ago)}n.`;
  const worn = ago > 120 && land ? ' Seitdem trägt die Verwitterung das Gebirge ab.' : '';
  switch (f.cause[c]) {
    case Cause.Kollision:
      return `Hier ${ago < 10 ? 'drücken' : 'drückten'} zwei Kontinente gegeneinander${other ? `: die Platten ${own} und ${other}` : ''}. Keiner kann abtauchen, also faltet sich das Land auf. ${since}${worn}`;
    case Cause.Vulkanbogen:
      return `Unter diesen Rand ${ago < 10 ? 'schiebt' : 'schob'} sich ${other ? `die Platte ${other}` : 'der Meeresboden'}. In der Tiefe schmilzt Gestein und steigt als Vulkankette auf. ${since}${worn}`;
    case Cause.Inselbogen:
      return `Meeresboden ${ago < 10 ? 'taucht' : 'tauchte'} hier unter anderen Meeresboden${other ? ` der Platte ${other}` : ''}. Darüber wachsen Vulkane aus dem Wasser. ${since}`;
    case Cause.Graben:
      return `Hier taucht die Platte ${own} ${other ? `unter die Platte ${other}` : 'in den Erdmantel'} ab und zieht den Meeresboden mit nach unten. ${since}`;
    case Cause.Hotspot:
      return `Unter der Kruste liegt eine heiße Stelle im Erdmantel. Die Platte wandert darüber hinweg, und so entsteht eine Kette von Vulkanen. ${since}`;
    case Cause.Senke:
      return `Mitten im Kontinent ist die Kruste gedehnt worden und eingesunken. Im Becken sammelt sich Wasser, bis Flüsse es mit Schutt aufgefüllt haben. ${ago < 10 ? 'Das Becken ist gerade erst entstanden.' : `Es ist vor ${age(ago)}n entstanden.`}`;
    case Cause.Hand:
      return `Das hast du von Hand geformt, bei einem Weltalter von ${age(f.causeT[c])}n.`;
  }
  if (!f.crust[c]) {
    const a = f.age[c];
    if (a < 12) return 'Hier reißen zwei Platten auseinander. Magma steigt auf und wird zu neuem Meeresboden. Er ist noch heiß und liegt deshalb höher als der Rest.';
    return `Dieser Meeresboden ist etwa ${age(a)} alt. Beim Abkühlen wird er schwerer und sinkt, deshalb ist altes Meer tiefer als junges.`;
  }
  return land
    ? 'Das ist alter Kontinent aus leichtem Gestein, das nicht im Erdmantel versinkt. In letzter Zeit war hier kein Plattenrand, deshalb ist das Land flach.'
    : 'Hier ist der Rand eines Kontinents überflutet. Sinkt der Meeresspiegel, wird er zu Land.';
}

export function motion(w: World, plate: number, d: Vec3): { deg: number; speed: number } {
  const p = w.plates.find((q) => q.id === plate);
  return p ? heading(d, velocityAt(p.w, d)) : { deg: 0, speed: 0 };
}
export const motionText = ({ deg, speed }: { deg: number; speed: number }) =>
  speed < 0.15 ? 'steht hier still' : `wandert ${nf.format(Math.round(speed * 10) / 10)} cm im Jahr nach ${wind(deg)}`;

export function eventText(w: World, e: GeoEvent): string {
  const a = plateName(w, e.a), b = plateName(w, e.b);
  switch (e.kind) {
    case 'kollision': return `Kontinente von ${a} und ${b} stoßen zusammen`;
    case 'verschmelzung': return `${b} wächst mit ${a} zusammen`;
    case 'bruch': return `Von ${a} bricht ${b} ab`;
    case 'abgetaucht': return `${a} ist ganz abgetaucht`;
  }
}
