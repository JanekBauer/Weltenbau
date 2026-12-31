/** Welchen Kalendern der Erde der eigene ähnelt */
import { yearDays, type Calendar } from '../core/calendar';
export function calendarLike(c: Calendar): string {
  const n = c.months.length, days = yearDays(c), first = c.months[0].days, same = c.months.every((m) => m.days === first), out: string[] = [];
  if (n === 18 && first === 20 || n === 19 && first === 20) out.push('Monate mit 20 Tagen hatten die Maya: 18 davon und 5 Tage, die als Unglück galten.');
  else if (n === 13 && same && first === 28) out.push('13 Monate zu 28 Tagen gab es als Vorschlag auch auf der Erde. Die Firma Kodak rechnete von 1928 bis 1989 so.');
  else if (same && first === 30 && n === 12) out.push('Zwölf Monate zu 30 Tagen hatte auch das alte Ägypten. Dort hängte man fünf Festtage an, damit das Jahr zur Sonne passte.');
  else if (days === 354 || days === 355) out.push('354 oder 355 Tage hat das Jahr im islamischen Kalender, der dem Mond folgt. Die Monate wandern dort durch die Jahreszeiten.');
  else if (days === 365 || days === 366) out.push('So lang ist auch das Jahr der Erde: 365 Tage, 5 Stunden und 49 Minuten.');
  else out.push(days > 366 ? 'Dein Jahr ist länger als das der Erde mit rund 365 Tagen.' : 'Dein Jahr ist kürzer als das der Erde mit rund 365 Tagen.');
  const w = c.week.length;
  if (w === 10) out.push('Zehn Tage hatte die Woche in Frankreich nach der Revolution. Beliebt war das nicht, denn es gab seltener frei.');
  else if (w === 8) out.push('Im alten Rom kam alle acht Tage ein Markttag.');
  else if (w === 5) out.push('Auf Java richten sich viele Märkte bis heute nach einer Woche mit fünf Tagen.');
  else if (w === 7) out.push('Sieben Tage hat die Woche auch bei uns, eine Zählung aus dem alten Orient.');
  return out.join(' ');
}
