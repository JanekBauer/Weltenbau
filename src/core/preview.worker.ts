/** Rechnet eine Welt vorweg, genau so, wie sie später entsteht, und schickt unterwegs kleine Bilder. Ein neuer Wunsch beendet den Worker und startet einen neuen. */
import { buildNature } from './nature';
import { FINE, MINI_W, landMiddle, paintFine, miniGrid, paintMini, previewFacts, type PreviewAsk, type PreviewReply } from './preview';
import { buildSphere } from './sphere';
import { STEP_MYR, createWorld, driftStep } from './tectonics';

const post = (m: PreviewReply) => (self as unknown as Worker).postMessage(m, [m.pixels.buffer]);
self.onmessage = (e: MessageEvent<PreviewAsk>) => {
  const { cells, seed, params, climate, sea } = e.data, S = buildSphere(cells), w = createWorld(S, '', seed, params), mid = landMiddle(S, w.f.crust), grid = miniGrid(S, mid), steps = Math.round(params.prehistory / STEP_MYR);
  for (let i = 0; i < steps; i++) {
    if (i % 2 === 0) post({ pixels: paintMini(grid, w.f.height, w.sea), width: MINI_W, t: w.t });
    driftStep(S, w, STEP_MYR);
  }
  w.sea = sea; w.climate = climate;
  post({ pixels: paintMini(grid, w.f.height, sea), width: MINI_W, t: w.t });
  const N = buildNature(S, { cells, seed, f: w.f, sea, params: climate });
  const facts = previewFacts(S, w, N);
  post({ pixels: paintMini(grid, w.f.height, sea, N), width: MINI_W, t: w.t, facts });
  post({ pixels: paintFine(S, w, N, mid), width: MINI_W * FINE, t: w.t, facts });
};
