/** Küsten zum Lesen: wie jede Art entsteht, wer dort lebt und was sie für Schiffe bedeutet */
import type { Session } from '../app/session';
import { COAST_NAMES, Coast, coastShares, coastsOf } from '../core/coasts';
import { nf } from './dom';

export const COAST_COLORS = ['#dcdcd2', '#7a4a3a', '#3f5f9a', '#edc75f', '#9b8a5c', '#2e7d4f', '#7fbf3f', '#3aa6a0', '#ef7f6b', '#a99bc4', '#ffffff'];
export const COAST_TEXTS = ['',
  'Hartes Gestein reicht bis ans Meer. Die Brandung höhlt den Fuß der Klippe aus, bis der Überhang abbricht, und so wandert die Kante langsam landeinwärts, bei Granit um Millimeter im Jahr, bei weichem Gestein um Meter. Seevögel brüten hier sicher vor Füchsen und Mardern.',
  'In der letzten Eiszeit schoben sich Gletscher durch die Täler und schliffen sie tief und steil aus. Als das Eis schmolz, stieg das Meer und lief hinein. Fjorde sind oft tiefer als das Meer davor, am Ausgang liegt eine flache Schwelle aus Geröll.',
  'Wellen und Strömung schieben Sand an der Küste entlang, der Wind bläst ihn zu Dünen auf. Strandhafer hält sie fest und schützt das Land dahinter vor Sturmfluten. Der Strand ist in Bewegung: Im Winter wird er schmaler, im Sommer wächst er wieder.',
  'Das Meer bleibt weit hinaus flach. Zweimal am Tag fällt der Boden trocken, und die Flut bringt feinen Schlamm mit, aus dem Salzwiesen wachsen. Im Schlick leben Würmer, Muscheln und Krebse in riesiger Zahl, davon leben Millionen Zugvögel.',
  'Mangroven sind Bäume, die im Salzwasser stehen. Ihre Stelzwurzeln halten den Schlamm fest und bremsen Sturmwellen, zwischen ihnen wachsen Fische und Garnelen heran. Sie brauchen Wärme ohne Frost.',
  'Ein großer Strom lädt hier mehr Schlamm ab, als das Meer wegtragen kann. Er teilt sich in viele Arme und baut neues Land ins Meer hinaus. Der Boden ist sehr fruchtbar, aber tief gelegen und bei Hochwasser in Gefahr.',
  'Das Meer dringt mit der Flut weit in die Mündung ein und spült den Schlamm fort, statt dass ein Delta wächst. So entsteht ein breiter Trichter, in dem Schiffe tief ins Land fahren können.',
  'Vor dem Strand liegt ein Korallenriff und bricht die Wellen. Dahinter bleibt eine ruhige, warme Lagune. Der weiße Sand besteht aus zerriebenen Korallen und Muscheln. Für Schiffe sind die Riffe gefährlich, es gibt nur wenige Durchfahrten.',
  'Der Boden ist seit der Eiszeit gefroren. Taut er im Sommer an, spülen die Wellen ihn fort, und die Küste weicht jedes Jahr um einige Meter zurück. Den größten Teil des Jahres schützt Meereis davor.',
  'Gletscher und Inlandeis reichen bis ans Meer. An der Kante brechen Eisberge ab und treiben davon. Neun Zehntel eines Eisbergs liegen unter Wasser. Landen kann hier kaum ein Schiff.'];
const LIKE = ['', 'die Kreidefelsen von Dover oder die Klippen von Moher', 'Norwegen oder der Süden Chiles', 'die Küste Jütlands oder die Goldküste Australiens', 'die Nordsee zwischen Texel und Sylt', 'die Sundarbans im Golf von Bengalen', 'der Nil oder der Mississippi', 'die Themse, die Elbe oder die Gironde', 'das Rote Meer oder der Norden Queenslands', 'der Norden Sibiriens und Alaskas', 'die Antarktis und Teile Grönlands'];
const HARBOUR = ['', 'Häfen gibt es nur in den wenigen Buchten.', 'Im Fjord liegt ein Schiff vor jedem Sturm sicher.', 'Boote zieht man auf den Strand, für große Schiffe braucht es eine Mole.', 'Schiffe warten auf die Flut oder folgen den Prielen.', 'Zwischen den Wurzeln finden nur flache Boote einen Weg.', 'Die Arme versanden, die Fahrrinne ändert sich oft.', 'Es ist einer der besten Plätze für einen Hafen.', 'In der Lagune ankert man ruhig, wenn man die Durchfahrt kennt.', 'Nur im kurzen Sommer kommt ein Schiff durch.', ''];
export const isCoast = (s: Session, c: number) => !!s.nature && coastsOf(s.sphere, s.world, s.nature)[c] > 0;
/** Name und Absätze für eine Küstenzelle, sonst nichts */
export function coastText(s: Session, c: number): { name: string; text: string[] } | null {
  if (!s.nature) return null;
  const all = coastsOf(s.sphere, s.world, s.nature), k = all[c];
  if (!k) return null;
  const share = coastShares(all).find(([i]) => i === k)![1], part = share < 0.01 ? 'Weniger als ein Hundertstel' : `Rund ${nf.format(Math.round(share * 100))} %`;
  return { name: COAST_NAMES[k], text: [COAST_TEXTS[k], [`So sieht es auf der Erde etwa hier aus: ${LIKE[k]}.`, HARBOUR[k], `${part} der Küsten dieser Welt sind von dieser Art.`].filter(Boolean).join(' ')] };
}
export { Coast };
