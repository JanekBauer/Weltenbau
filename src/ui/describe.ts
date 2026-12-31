import { velocityAt } from '../core/tectonics';
import { LAPSE, Zone, type Climate } from '../core/climate';
import { RICH, Reef } from '../core/fish';
import { BIOME_NAMES, Biome, ORE_NAMES } from '../core/land';
import type { Nature } from '../core/nature';
import { RIVER, downstream } from '../core/rivers';
import { R2D, toLonLat, type Vec3 } from '../core/vec';
import { Volcano } from '../core/volcanoes';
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
    if (k === Cause.Riss) return 'Grabenbruch';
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
    case Cause.Riss:
      return `Hier ${ago < 30 ? 'wird' : 'wurde'} der Kontinent auseinandergezogen, bis der Boden zwischen zwei Rändern einsank. Aus so einem Graben kann ein neues Meer werden, oder er schläft ein und verlandet. ${since}`;
    case Cause.Hand:
      return `Das hast du von Hand geformt, bei einem Weltalter von ${age(f.causeT[c])}n.`;
  }
  if (!f.crust[c]) {
    const a = f.age[c];
    if (a < 12) return 'Hier reißen zwei Platten auseinander. Magma steigt auf und wird zu neuem Meeresboden. Er ist noch heiß und liegt deshalb höher als der Rest.';
    return `Dieser Meeresboden ist etwa ${age(a)} alt. Beim Abkühlen wird er schwerer und sinkt, deshalb ist altes Meer tiefer als junges.`;
  }
  if (land && f.height[c] - w.sea > 800) return 'Hier stand vor sehr langer Zeit ein hohes Gebirge. Kein Plattenrand hebt es mehr an, und Regen, Frost und Flüsse haben es bis auf diesen Rest abgetragen.';
  return land
    ? 'Das ist alter Kontinent aus leichtem Gestein, das nicht im Erdmantel versinkt. In letzter Zeit war hier kein Plattenrand, deshalb ist das Land flach.'
    : 'Hier ist der Rand eines Kontinents überflutet. Sinkt der Meeresspiegel, wird er zu Land.';
}

/** Namen in der Reihenfolge von `Zone` */
export const ZONE_NAMES = ['Meer', 'Tropischer Regenwald', 'Savanne', 'Wüste', 'Steppe', 'Mittelmeerklima', 'Feucht und warm', 'Mild und feucht', 'Kalte Winter', 'Nördlicher Nadelwald', 'Tundra', 'Ewiges Eis'];

const deg = (t: number) => `${nf.format(Math.round(t)).replace('-', '−')} °C`;
export function climateFacts(w: World, k: Climate, c: number): string {
  const t = k.sea[c] - LAPSE * Math.max(0, w.f.height[c] - w.sea), r = Math.round(k.rain[c] / 10) * 10;
  const season = k.zone[c] === Zone.Meer || r < 60 ? '' : k.summer[c] > 0.68 ? ', meist im Sommer' : k.summer[c] < 0.34 ? ', meist im Winter' : '';
  return `Im Jahresmittel ${deg(t)}, vom kältesten Monat mit ${deg(t - k.swing[c])} bis zum wärmsten mit ${deg(t + k.swing[c])}. Es fallen ${nf.format(r)} mm Regen im Jahr${season}.`;
}
/** Erklärt, warum es an diesem Ort so warm und so nass ist. */
export function climateWhy(w: World, k: Climate, lat: number, c: number): string {
  const a = Math.abs(lat), h = w.f.height[c] - w.sea, r = k.rain[c], out: string[] = [];
  out.push(a < 15 ? 'Hier steht die Sonne das ganze Jahr hoch.' : a < 38 ? 'Die Sonne steht im Sommer hoch und im Winter mittelhoch.' : a < 62 ? 'Sommer und Winter unterscheiden sich hier deutlich.' : 'Die Sonne steht hier immer flach, im Winter bleibt es lange dunkel.');
  if (h > 1200) out.push(`In dieser Höhe ist es etwa ${Math.round(LAPSE * h)} °C kälter als am Meer.`);
  if (h > 0) {
    if (k.uplift[c] > 0.3 && r > 500) out.push('Der Wind drückt feuchte Luft den Hang hinauf, dabei kühlt sie ab und regnet aus.');
    else if (r < 450 && k.shadow[c] > 0.42) out.push('Gebirge in Windrichtung fangen den Regen vorher ab, der Ort liegt im Regenschatten.');
    else if (r < 450 && a > 14 && a < 38) out.push('Hier sinkt trockene Luft ab, Wolken lösen sich auf.');
    else if (r < 450 && k.ocean[c] < 0.35) out.push('Bis hierher hat die Luft ihr Wasser vom Meer schon verloren.');
    else if (r < 450) out.push(a > 60 ? 'Kalte Luft trägt nur wenig Wasser.' : 'Der Wind bringt hier wenig feuchte Luft.');
    else if (a < 14) out.push('Warme, feuchte Luft steigt auf und regnet fast täglich ab.');
    else if (a < 38 && k.summer[c] > 0.65) out.push('Im Sommer zieht das heiße Land feuchte Meeresluft an.');
    else if (a < 45 && k.summer[c] < 0.36) out.push('Im Sommer liegt der Ort unter trockener, absinkender Luft, im Winter ziehen Regengebiete durch.');
    else if (a < 68) out.push('Westwinde bringen das ganze Jahr Regengebiete vom Meer.');
    if (a > 35 && k.ocean[c] > 0.65) out.push('Das nahe Meer macht die Winter mild und die Sommer kühl.');
    else if (a > 35 && k.ocean[c] < 0.25) out.push('Weit weg vom Meer werden Sommer heiß und Winter hart.');
  }
  return out.join(' ');
}

/** Was hier wächst, fließt und im Boden liegt. */
export function natureText(w: World, N: Nature, c: number, name: (d: number) => string): string {
  const L = N.land, R = N.rivers, out: string[] = [];
  if (L.biome[c] <= Biome.Meer) return [N.reef[c] === Reef.Atoll ? 'Ein Atoll: Die Vulkaninsel ist längst versunken, nur der Kranz aus Korallen wächst weiter bis ans Licht.' : N.reef[c] ? 'Korallenriffe säumen die Küste. Das Wasser ist auch im kältesten Monat warm, klar und flach.' : '', N.fish[c] < RICH ? '' : N.climate.current[c] < -2 ? 'Reiche Fischgründe: Kaltes Wasser steigt aus der Tiefe auf und bringt Nährstoffe ans Licht.' : 'Reiche Fischgründe: Flaches, gut durchmischtes Wasser ernährt große Schwärme.'].filter(Boolean).join(' ');
  const f = L.fertile[c];
  out.push(`${w.f.biome[c] ? 'Von dir gemalt' : 'Hier wächst'}: ${BIOME_NAMES[L.biome[c]]}. Der Boden ist ${f > 0.7 ? 'sehr fruchtbar' : f > 0.45 ? 'fruchtbar' : f > 0.2 ? 'mäßig fruchtbar' : 'karg'}.`);
  if (R.flow[c] >= RIVER) {
    const path = downstream(R, c), end = path[path.length - 1], q = R.flow[c], through = path.some((x) => R.lake[x] === 1), km = Math.round((path.length * w.cells ** -0.5 * 22585) / 50) * 50;
    out.push(`Ein ${q > 12000 ? 'gewaltiger Strom' : q > 2500 ? 'großer Fluss' : 'Fluss'} führt hier ${nf.format(+q.toPrecision(2))} m³ Wasser je Sekunde${through ? ', durchquert einen See' : ''} und ${R.lake[end] === 3 ? (end === c ? 'endet hier: In der trockenen Luft verdunstet alles' : `endet nach ${nf.format(km)} km in einer Salzpfanne, wo alles verdunstet`) : `mündet nach ${nf.format(km)} km ${R.lake[end] === 2 ? 'in einen See ohne Abfluss' : name(end)}`}.`);
  }
  if (R.lake[c] === 3 && R.flow[c] < RIVER) out.push('In dieser Senke sammelt sich nach seltenem Regen Wasser und verdunstet wieder. Zurück bleibt Salz.');
  if (L.volcano[c]) out.push(`Hier steht ein ${L.volcano[c] === Volcano.Aktiv ? 'aktiver Vulkan, der jederzeit ausbrechen kann' : 'erloschener Vulkan'}.${f > 0.2 ? ' Seine verwitterte Asche macht den Boden ringsum fruchtbar.' : ''}`);
  if (L.ore[c]) out.push(`Im Boden ${w.f.ore[c] ? 'hast du' : 'liegt'} ${ORE_NAMES[L.ore[c]]}${w.f.ore[c] ? ' versteckt' : ''}. ${ORE_WHY[L.ore[c]]}`);
  return out.join(' ');
}
export const ORE_WHY = ['', '', 'Eisen lagert vor allem in sehr alten Kontinenten.', 'Kupfer steigt mit heißem Wasser unter Vulkanketten auf.', 'Silber setzt sich bei Vulkanen und in Rissen von Gebirgen ab.', 'Gold findet sich bei Vulkanen und in alten Gebirgen, die das Wetter tief abgetragen hat.', 'Kohle ist aus Sumpfwäldern entstanden, die vor langer Zeit am Fuß von Gebirgen wuchsen.', 'Salz bleibt zurück, wo Meerwasser verdunstet ist.', 'Edelsteine wachsen unter hohem Druck, tief in Gebirgen und unter den ältesten Kernen der Kontinente.', 'Sternerz kommt aus heißen Stellen tief im Erdmantel.'];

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
