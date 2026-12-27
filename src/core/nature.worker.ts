/** Rechnet Klima und Natur getrennt von der Drift, damit beides gleichzeitig laufen kann. */
import { buildNature, type NatureInput } from './nature';
import { buildSphere, type Sphere } from './sphere';

let sphere: Sphere | undefined;
self.onmessage = (e: MessageEvent<NatureInput>) => {
  if (sphere?.n !== e.data.cells) sphere = buildSphere(e.data.cells);
  (self as unknown as Worker).postMessage(buildNature(sphere, e.data));
};
