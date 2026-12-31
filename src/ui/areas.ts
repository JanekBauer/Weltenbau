/**
 * Die Bereiche der linken Leiste. Ein Bereich bündelt, was zu einem Thema gehört: seine Ansichten der Karte
 * und seine Werkzeuge. Beim Öffnen zeigt er nur, geändert wird erst, wenn ein Werkzeug eingeschaltet ist.
 *
 * Neues Werkzeug: Eintrag in `TOOLS` und sein Kürzel in `tools` des Bereichs. Neue Ansicht: Eintrag in `layers.ts`
 * und ihr Schlüssel in `views`. Jede Ansicht gehört je Zeitalter zu genau einem Bereich.
 */
import type { Icon } from './dom';
import type { Layer } from './layers';

/** Zwei Zeitalter der Bedienung: die Erde in Millionen Jahren, die Völker in Jahren */
export type Era = 'erde' | 'voelker';
/** `icon`, Beschriftung, Taste und was auf der Karte zu tun ist */
interface ToolInfo { icon: Icon; name: string; key: string; hint?: string }
export const TOOLS = {
  land: { icon: 'land', name: 'Land', key: 'A', hint: 'Malt neuen Kontinent. Er ist aus leichtem Gestein, taucht nie ab und wandert mit seiner Platte.' },
  meer: { icon: 'meer', name: 'Ozean', key: 'O', hint: 'Macht aus Land tiefen Meeresboden. So trennst du Kontinente oder öffnest eine Meerenge.' },
  heben: { icon: 'heben', name: 'Heben', key: 'H', hint: 'Mehrmals darüber malen macht Gebirge. Regen fällt dann auf der Seite, von der der Wind kommt, dahinter wird es trocken.' },
  senken: { icon: 'senken', name: 'Senken', key: 'S', hint: 'Für Täler, Becken und Buchten. Unter dem Meeresspiegel läuft das Land voll.' },
  glaetten: { icon: 'glaetten', name: 'Glätten', key: 'X', hint: 'Gleicht Höhen an, so wie es Wind und Wasser in vielen Millionen Jahren tun.' },
  natur: { icon: 'stift', name: 'Landschaft malen', key: 'J', hint: 'Gilt vor dem Klima. Mit „Automatisch“ malst du deine Landschaft wieder weg.' },
  schatz: { icon: 'stift', name: 'Bodenschatz setzen', key: 'U', hint: 'Tippe auf die Stelle an Land.' },
  reich: { icon: 'stift', name: 'Reich malen', key: 'A' },
  provinz: { icon: 'stift', name: 'Provinz malen', key: 'P' },
  siedeln: { icon: 'volk', name: 'Volk setzen', key: 'H', hint: 'Jeder Tipp auf Land setzt das gewählte Volk dorthin.' },
  volk: { icon: 'stift', name: 'Volk malen', key: 'J' },
  stadt: { icon: 'stift', name: 'Stadt gründen', key: 'G', hint: 'Tippe auf Land, um eine Stadt zu gründen. Ziehe eine Stadt, um sie zu versetzen.' },
  schicksal: { icon: 'schicksal', name: 'Ereignis auslösen', key: 'U' },
  reise: { icon: 'reise', name: 'Reise planen', key: 'Y', hint: 'Tippe auf den Start und dann auf das Ziel.' },
} satisfies Record<string, ToolInfo>;
/** 'ansehen': nichts wird geändert. 'platten': Platten antippen und lenken. */
export type Tool = keyof typeof TOOLS | 'ansehen' | 'platten';
export const toolInfo = (t: Tool): ToolInfo | undefined => (TOOLS as Record<string, ToolInfo>)[t];

export interface Area {
  id: string; era: Era; icon: Icon; name: string; key: string;
  /** Ansichten der Karte, die erste gilt beim Öffnen */
  views: Layer[];
  /** Schlichte Karte für Bereiche ohne eigene Ansichten, damit nichts vom vorigen Bereich stehen bleibt */
  base?: Layer;
  tools: Tool[];
  /** Gilt gleich beim Öffnen. Nur für Bereiche, in denen ein Tippen nichts verändert. */
  rest?: Tool;
  /** Ein Satz, wenn der Bereich sich nicht von selbst erklärt */
  about?: string;
}
export const AREAS: Area[] = [
  { id: 'gelaende', era: 'erde', icon: 'relief', name: 'Gelände', key: 'G', views: ['gelaende', 'flussgebiete', 'kuesten', 'meeresalter', 'beben'], tools: ['land', 'meer', 'heben', 'senken', 'glaetten'] },
  { id: 'natur', era: 'erde', icon: 'natur', name: 'Natur', key: 'N', views: ['landschaft', 'tierwelt', 'vielfalt', 'wanderungen', 'wunder'], tools: ['natur'] },
  { id: 'schaetze', era: 'erde', icon: 'schatz', name: 'Schätze', key: 'B', views: ['boden', 'bodenart', 'gestein', 'lagen'], tools: ['schatz'] },
  { id: 'klima', era: 'erde', icon: 'klima', name: 'Klima', key: 'T', views: ['klima', 'temperatur', 'regen', 'regenzeit', 'stroemung', 'gezeiten', 'stuerme'], tools: [] },
  { id: 'platten', era: 'erde', icon: 'platten', name: 'Platten', key: 'P', views: [], base: 'gelaende', tools: [], rest: 'platten', about: 'Tippe eine Platte an, um sie zu lenken, oder leg eine eigene an.' },
  { id: 'reiche', era: 'voelker', icon: 'reich', name: 'Reiche', key: 'R', views: ['reiche', 'provinzen', 'haeuser'], tools: ['reich', 'provinz'] },
  { id: 'voelker', era: 'voelker', icon: 'volk', name: 'Völker', key: 'B', views: ['voelker', 'rassen', 'glaube', 'wissen', 'menschen'], tools: ['siedeln', 'volk'] },
  { id: 'staedte', era: 'voelker', icon: 'stadt', name: 'Städte', key: 'T', views: ['handel', 'preise', 'lagen'], tools: ['stadt'] },
  { id: 'land', era: 'voelker', icon: 'natur', name: 'Land', key: 'N', views: ['landschaft', 'tierwelt', 'vielfalt', 'wanderungen', 'wunder', 'gelaende', 'flussgebiete', 'kuesten', 'meeresalter', 'beben', 'boden', 'bodenart', 'gestein', 'klima', 'temperatur', 'regen', 'regenzeit', 'stroemung', 'gezeiten', 'stuerme'], tools: [] },
  { id: 'schicksal', era: 'voelker', icon: 'schicksal', name: 'Schicksal', key: 'S', views: [], base: 'reiche', tools: ['schicksal'], about: 'Lass ein Glück oder ein Unglück geschehen und sieh zu, was daraus wird.' },
  { id: 'reise', era: 'voelker', icon: 'reise', name: 'Reise', key: 'I', views: [], base: 'reiche', tools: ['reise'], rest: 'reise', about: 'Wie lange dauert der Weg von einem Ort zum anderen?' },
];
export const HOME: Record<Era, string> = { erde: 'natur', voelker: 'reiche' };
export const areaOf = (id: string) => AREAS.find((a) => a.id === id)!;
/** Bereich, zu dem ein Werkzeug oder eine Ansicht im Zeitalter gehört */
export const areaWithTool = (era: Era, t: Tool) => AREAS.find((a) => a.era === era && (a.tools.includes(t) || a.rest === t));
export const areaWithView = (era: Era, l: Layer) => AREAS.find((a) => a.era === era && a.views.includes(l));
