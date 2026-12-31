/** Rechnet Welten im Hintergrund, damit Karte und Bedienung flüssig bleiben. */
import { Gate } from './gate';
import { buildSphere, type Sphere } from './sphere';
import { STEP_MYR, createWorld, driftStep } from './tectonics';
import type { Template } from './template';
import type { Params, World } from './world';

export type SimRequest =
  | { cmd: 'create'; cells: number; name: string; seed: string; params: Params; template?: Template }
  | { cmd: 'drift'; world: World; steps: number; /** Schritte je Bild */ pace: number }
  | { cmd: 'pace'; pace: number }
  | { cmd: 'stop' }
  /** Die Anzeige hat einen Schritt übernommen */
  | { cmd: 'seen' };
export type SimReply =
  | { type: 'step'; world: World; done: boolean; progress: number }
  | { type: 'error'; message: string };

const post = (m: SimReply) => (self as unknown as Worker).postMessage(m);
let sphere: Sphere | undefined;
let stop = false, pace = 1;
const gate = new Gate();
const pause = () => new Promise((r) => setTimeout(r, 0));

async function run(world: World, steps: number) {
  stop = false; gate.reset();
  for (let i = 0, shown = 0; i < steps; i++) {
    if (!shown) await gate.room();
    driftStep(sphere!, world, STEP_MYR);
    await pause(); // lässt eine Stopp-Nachricht durch
    if (++shown < pace && !stop && i < steps - 1) continue;
    shown = 0;
    post({ type: 'step', world, done: stop || i === steps - 1, progress: (i + 1) / steps });
    gate.sent();
    if (stop) return;
  }
}

self.onmessage = async (e: MessageEvent<SimRequest>) => {
  const m = e.data;
  if (m.cmd === 'stop') { stop = true; gate.free(); return; }
  if (m.cmd === 'seen') { gate.seen(); return; }
  if (m.cmd === 'pace') { pace = m.pace; return; }
  pace = m.cmd === 'drift' ? m.pace : 1;
  try {
    const cells = m.cmd === 'create' ? m.cells : m.world.cells;
    if (sphere?.n !== cells) sphere = buildSphere(cells);
    if (m.cmd === 'create') {
      const world = createWorld(sphere, m.name, m.seed, m.params, m.template), steps = Math.round(m.params.prehistory / STEP_MYR);
      post({ type: 'step', world, done: steps === 0, progress: 0 });
      await run(world, steps);
    } else await run(m.world, m.steps);
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
