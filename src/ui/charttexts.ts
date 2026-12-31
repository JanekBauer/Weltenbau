/** Liest ein Diagramm in Worten vor: was am größten ist, was wuchs, was fiel und wann. */
import { short, type Table } from './chart';
import { nf } from './dom';
import { names } from './storytext';

const say = (v: number, unit: string) => (unit ? `${short(v)} ${unit}` : short(v));
export function chartText(t: Table): string[] {
  const out: string[] = [], parts = t.parts.map((p, i) => ({ ...p, line: t.lines?.[i] })).filter((p) => p.value > 0).sort((a, b) => b.value - a.value), when = t.timeText ?? String, all = parts.reduce((a, p) => a + p.value, 0);
  const many = t.parts.length > 1;
  if (many && parts.length > 1 && all > 0) {
    const share = Math.round((parts[0].value / all) * 100);
    if (t.whole === false) out.push(`Ganz vorn: ${parts[0].name} (${say(parts[0].value, t.unit)}), dahinter ${parts[1].name} (${say(parts[1].value, t.unit)}).`);
    else {
      let k = 0, sum = 0;
      while (sum < all / 2) sum += parts[k++].value;
      out.push(`Am größten: ${parts[0].name} (${say(parts[0].value, t.unit)}), das sind ${share < 1 ? 'weniger als 1' : share} Prozent.${k > 1 && parts.length > 4 && k < 8 ? ` ${names(parts.slice(0, k).map((p) => p.name))} machen zusammen mehr als die Hälfte aus.` : ''}`);
    }
  } else if (many && parts.length === 1) out.push(`Heute gibt es hier nur ${parts[0].name}.`);
  const T = t.times;
  if (!T || T.length < 5 || !t.lines) return out;
  // Vergleich mit dem Stand nach einem Fünftel der Zeit, sonst zählte jeder winzige Anfang als riesiges Wachstum
  const from = Math.floor(T.length / 5), moved = t.parts.map((p, i) => ({ name: p.name, a: t.lines![i][from], b: t.lines![i].at(-1)!, peak: t.lines![i].indexOf(Math.max(...t.lines![i])), line: t.lines![i] })), top = Math.max(...moved.map((m) => m.b), 1e-9);
  if (many) {
    const up = moved.filter((m) => m.a > top / 200 && m.b > top / 20 && m.b > m.a * 1.3).sort((x, y) => y.b / y.a - x.b / x.a)[0], down = moved.filter((m) => m.line[m.peak] > top / 20 && m.b < m.line[m.peak] * 0.6).sort((x, y) => y.line[y.peak] - y.b - x.line[x.peak] + x.b)[0], f = up ? up.b / up.a : 0;
    if (up) out.push(`Am stärksten gewachsen ist ${up.name}: seit ${when(T[from])} ${f < 1.95 ? `um ${Math.round((f - 1) * 100)} Prozent` : `auf das ${nf.format(+f.toPrecision(2))}-Fache`}.`);
    if (down) out.push(`${down.name} ${down.b <= 0 ? 'ist verschwunden' : 'hat viel verloren'}. Der Höchststand war ${say(down.line[down.peak], t.unit)}, ${when(T[down.peak])}.`);
  } else {
    const m = moved[0], low = m.line.indexOf(Math.min(...m.line.slice(from)), from);
    out.push(`Der Wert heute ist ${say(m.b, t.unit)}. Am höchsten war der Wert mit ${say(m.line[m.peak], t.unit)}, ${when(T[m.peak])}${low !== m.peak && low > from ? `, am niedrigsten in der späteren Zeit mit ${say(m.line[low], t.unit)}, ${when(T[low])}` : ''}.`);
  }
  return out.map((x) => x.replace(/\.\.(?=\s|$)/g, '.'));
}
/** Alle Werte als Tabelle für andere Programme. Zeilen sind Zeitpunkte oder, ohne Verlauf, die Teile. */
export function chartCsv(t: Table): string {
  const cell = (v: string | number) => (typeof v === 'number' ? String(+v.toFixed(3)).replace('.', ',') : /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v), row = (x: (string | number)[]) => x.map(cell).join(';');
  const list = t.times && t.lines ? [row(['Zeit', ...t.parts.map((p) => p.name)]), ...t.times.map((x, i) => row([(t.timeText ?? String)(x), ...t.lines!.map((l) => l[i])]))] : [row(['Name', t.unit || 'Wert']), ...t.parts.map((p) => row([p.name, p.value]))];
  return '\ufeff' + list.join('\r\n') + '\r\n';
}
