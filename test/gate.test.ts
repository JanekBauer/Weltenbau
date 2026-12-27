import { expect, test } from 'vitest';
import { Gate } from '../src/core/gate';

const breath = () => new Promise((ok) => setTimeout(ok, 0));

test('Eine langsame Anzeige bremst die Rechnung, statt dass sich Schritte stauen', async () => {
  const gate = new Gate(2);
  let made = 0, stop = false;
  const run = (async () => { for (;;) { await gate.room(); if (stop) return; made++; gate.sent(); } })();
  await breath();
  expect(made).toBe(2);
  gate.seen(); await breath();
  expect(made).toBe(3);
  // Anhalten weckt auch dann, wenn die Anzeige noch nicht nachgekommen ist
  stop = true; gate.free();
  await run;
  expect(made).toBe(3);
});

test('Ein neuer Lauf beginnt mit freier Bahn', async () => {
  const gate = new Gate(1);
  gate.sent(); gate.reset();
  let through = false;
  void gate.room().then(() => { through = true; });
  await breath();
  expect(through).toBe(true);
});
