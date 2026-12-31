/** Zeitalter der Erde zum Lesen */
import type { Session } from '../app/session';
import { eons, spread, type Eon, type EonKind, type Spread } from '../core/eons';
import { unpackFields, type Snapshot } from '../core/pack';
import { age, h, nf } from './dom';

const NAMES: Record<EonKind, [one: string, more: string]> = { urkontinent: ['Urkontinent', 'er Urkontinent'], trennung: ['Zeit der Trennung', 'e Zeit der Trennung'], vielfalt: ['Zeit der vielen Kontinente', 'e Zeit der vielen Kontinente'], annaeherung: ['Zeit der Annäherung', 'e Zeit der Annäherung'] };
const NTH = ['Erst', 'Zweit', 'Dritt', 'Viert', 'Fünft', 'Sechst', 'Siebt', 'Acht', 'Neunt', 'Zehnt'];
export const eonName = (e: Eon) => (e.of > 1 && NTH[e.nth - 1] ? NTH[e.nth - 1] + NAMES[e.kind][1] : NAMES[e.kind][0]);
/** Was die Lage der Kontinente für Klima und Leben bedeutet */
const LIFE: Record<EonKind, string> = {
  urkontinent: 'Regenwolken erreichen das Innere kaum, dort liegt eine riesige Wüste. Tiere können fast überallhin laufen, deshalb leben weit voneinander entfernt ähnliche Arten. Es gibt wenig Küste und damit wenig flaches, reiches Meer.',
  trennung: 'Wo das Land reißt, entstehen erst Gräben mit langen Seen, dann schmale Meere. Feuchte Luft kommt nun tiefer ins Land. Tiere, die auf verschiedenen Seiten bleiben, entwickeln sich getrennt weiter.',
  vielfalt: 'Lange Küsten und flache Meere geben vielen Arten Platz. Auf jedem Kontinent gehen Pflanzen und Tiere eigene Wege, und Meeresströmungen verteilen Wärme zwischen Äquator und Polen.',
  annaeherung: 'Meere werden schmal und verschwinden, an den Nähten falten sich Gebirge auf. Über neue Landbrücken wandern Tiere in fremde Gebiete, manche verdrängen dort die alten Bewohner.' };
const EARTH: Record<EonKind, string> = {
  urkontinent: 'Auf der Erde hieß der letzte Urkontinent Pangäa. In seiner Zeit, vor rund 250 Mio. Jahren, starben nach gewaltigen Vulkanausbrüchen in Sibirien bis zu 96 % der Arten im Meer aus.',
  trennung: 'So zerbrach Pangäa ab der Zeit der Dinosaurier, und der Atlantik öffnete sich. Heute reißt Ostafrika auf diese Weise auf.',
  vielfalt: 'So sieht die Erde heute aus. Australien war so lange allein, dass sich dort Beuteltiere wie das Känguru durchsetzten.',
  annaeherung: 'So stieß Indien gegen Asien und hob den Himalaya. Als Nord- und Südamerika sich in Panama verbanden, zogen Gürteltiere nach Norden, Pumas und Lamas nach Süden.' };

const times = (n: number) => ['', 'einmal', 'zweimal', 'dreimal', 'viermal', 'fünfmal', 'sechsmal'][n] ?? `${nf.format(n)}-mal`;
const share = (v: number) => `${Math.round(v * 100)} %`;
const count = (n: number) => (n === 1 ? 'einen Kontinent' : `${nf.format(n)} Kontinente`);
export function eonText(e: Eon): string {
  const a = e.start, b = e.end, n = (k: string) => e.events.filter((x) => x.kind === k).length, hit = n('kollision'), torn = n('bruch');
  const land = e.kind === 'urkontinent' ? `Eine einzige Landmasse trägt ${share(e.peak)} des Lands.`
    : e.kind === 'annaeherung' && e.back ? `Eine Zeit lang hängen bis zu ${share(e.peak)} des Lands zusammen, dann bricht die Landmasse wieder auf.`
    : e.kind === 'trennung' && e.back ? 'Das Land beginnt zu zerbrechen, findet aber wieder zusammen.'
    : a.count === b.count ? `Es gibt ${count(b.count)}, der größte trägt am Ende ${share(b.top)} des Lands.` : `Aus ${a.count === 1 ? 'einem Kontinent' : `${nf.format(a.count)} Kontinenten`} ${b.count === 1 ? 'wird einer' : `werden ${nf.format(b.count)}`}, der größte trägt am Ende ${share(b.top)} des Lands.`;
  const what = [hit && (hit === 1 ? 'Einmal stoßen Kontinente zusammen' : `${times(hit)} stoßen Kontinente zusammen`), torn && (torn === 1 ? 'einmal zerbricht eine Platte' : `${times(torn)} zerbricht eine Platte`)].filter(Boolean).join(', ');
  const high = b.high - a.high > 0.02 ? 'Die Gebirge wachsen.' : a.high - b.high > 0.02 ? 'Wind und Wasser tragen die Gebirge ab.' : '';
  return [land, what && `${what[0].toUpperCase()}${what.slice(1)}.`, high].filter(Boolean).join(' ');
}
/** Stände werden nie verändert, deshalb genügt es, jeden einmal auszuwerten. */
const known = new WeakMap<Snapshot, Spread>();
let kept: { frames: Snapshot[]; list: Eon[] } | undefined;
export function eonsOf(s: Session): Eon[] {
  if (kept?.frames === s.frames) return kept.list;
  const rows = s.frames.map((f) => { let k = known.get(f); if (!k) known.set(f, (k = spread(s.sphere, unpackFields(f.data, s.world.cells).height, f.sea, f.t))); return k; });
  kept = { frames: s.frames, list: eons(rows, s.events) };
  return kept.list;
}
/** Abschnitt in „Diese Welt“: aufgeklappt steht, was ein Zeitalter ausmacht */
let open = -1;
export function eonSection(s: Session, list: Eon[], now: Eon | undefined, go: (t: number) => void): HTMLElement[] {
  if (list.length < 2) return [];
  return [h('h2', {}, 'Zeitalter der Erde'), h('div', { class: 'epochs' }, ...list.map((e) => h('details', { class: e === now ? 'now' : '', open: open === e.from, ontoggle: (x: Event) => { if ((x.target as HTMLDetailsElement).open) open = e.from; else if (open === e.from) open = -1; } },
    h('summary', { 'aria-current': e === now ? 'true' : false }, h('i', { class: e.kind }), h('span', {}, eonName(e)), h('small', {}, `${nf.format(e.from)} bis ${nf.format(e.to)}`)),
    h('p', {}, eonText(e)), h('p', {}, LIFE[e.kind]), h('p', { class: 'hint' }, EARTH[e.kind]),
    h('button', { type: 'button', class: 'toggle', disabled: s.busy !== 'nein', onclick: () => go(e.from) }, `Zu ${age(e.from)}n`))))];
}
