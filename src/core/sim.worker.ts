/** Rechnet Welten im Hintergrund, damit Karte und Bedienung flüssig bleiben. */
import { buildSphere, type Sphere } from './sphere';
import { STEP_MYR, createWorld, driftStep } from './tectonics';
import type { Template } from './template';
import type { Params, World } from './world';

export type SimRequest =
  | { cmd: 'create'; cells: number; name: string; seed: string; params: Params; template?: Template }
  | { cmd: 'drift'; world: World; steps: number }
  | { cmd: 'stop' };
export type SimReply =
  | { type: 'step'; world: World; done: boolean; progress: number }
  | { type: 'error'; message: string };

const post = (m: SimReply) => (self as unknown as Worker).postMessage(m);
let sphere: Sphere | undefined;
let stop = false;
const pause = () => new Promise((r) => setTimeout(r, 0));

async function run(world: World, steps: number) {
  stop = false;
  for (let i = 0; i < steps && !stop; i++) {
    driftStep(sphere!, world, STEP_MYR);
    await pause(); // lässt eine Stopp-Nachricht durch
    post({ type: 'step', world, done: stop || i === steps - 1, progress: (i + 1) / steps });
  }
}

self.onmessage = async (e: MessageEvent<SimRequest>) => {
  const m = e.data;
  if (m.cmd === 'stop') { stop = true; return; }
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
