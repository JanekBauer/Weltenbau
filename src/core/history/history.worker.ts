/** Lässt die Jahre im Hintergrund vergehen und schickt den Stand in kleinen Schritten zurück. */
import { Gate } from '../gate';
import type { Nature } from '../nature';
import type { Power } from '../powers';
import { buildSphere, type Sphere } from '../sphere';
import type { Fields } from '../world';
import { buildGround } from './ground';
import { waiting } from './me';
import { Historian, begin, record, type Start } from './history';
import { bury } from './dynasty';
import type { Person } from './persons';
import { STEP, type Age, type Happening } from './types';

export type StoryRequest =
  | { cmd: 'run'; cells: number; seed: string; sea: number; f: Pick<Fields, 'height' | 'cause'>; nature: Pick<Nature, 'land' | 'rivers' | 'fish'>; now?: Age; start?: Start; until: number; pace: number; self?: Power[] }
  | { cmd: 'pace'; pace: number }
  | { cmd: 'stop' }
  /** Die Anzeige hat einen Stand übernommen */
  | { cmd: 'seen' };
/** `rows`: Eintrag der Reihen und die Werte dazu, `dead`: wer seit dem letzten Mal gestorben ist */
export type StoryReply = { type: 'age'; now: Age; log: Happening[]; dead: Person[]; rows: [number, Record<string, number>][]; done: boolean } | { type: 'error'; message: string };

let sphere: Sphere | undefined, halt = false, pace = 5;
const gate = new Gate();
const post = (m: StoryReply) => (self as unknown as Worker).postMessage(m);

self.onmessage = async (e: MessageEvent<StoryRequest>) => {
  const m = e.data;
  if (m.cmd === 'stop') { halt = true; gate.free(); return; }
  if (m.cmd === 'seen') { gate.seen(); return; }
  if (m.cmd === 'pace') { pace = m.pace; return; }
  halt = false; pace = m.pace; gate.reset();
  try {
    if (sphere?.n !== m.cells) sphere = buildSphere(m.cells);
    const G = buildGround(sphere, m as never, m.nature);
    let now = m.now, log: Happening[] = [], rows: [number, Record<string, number>][] = [];
    const note = () => { const row: Record<string, number> = {}; record(now!, (k, v) => { row[k] = v; }); rows.push([Math.floor(now!.year / STEP), row]); };
    if (!now) { const b = begin(G, m, m.start!); now = b.now; log = b.log; note(); }
    const H = new Historian(now, G, m.self), playing = !!now.play && !now.play.over;
    // Eine Entscheidung steht an, oder das gespielte Haus ist gerade erloschen
    const rest = () => waiting(now) || (playing && !!now!.play?.over);
    for (;;) {
      const from = performance.now(), done = halt || now.year >= m.until || rest();
      if (!done) for (let i = 0; i < pace && now.year < m.until && (!i || !rest()); i++) { log.push(...H.year()); if (now.year % STEP === 0) note(); }
      const over = halt || now.year >= m.until || rest();
      post({ type: 'age', now, log, dead: bury(now), rows, done: over });
      gate.sent();
      log = []; rows = [];
      if (over) return;
      // Der Anzeige Luft lassen; die Pause lässt auch „Anhalten“ durch
      await new Promise((ok) => setTimeout(ok, Math.max(25, (pace >= 25 ? 110 : 220) - (performance.now() - from))));
      await gate.room();
    }
  } catch (err) { post({ type: 'error', message: `Die Geschichte ist abgebrochen (${err instanceof Error ? err.message : err}). Deine Welt bleibt erhalten.` }); }
};
