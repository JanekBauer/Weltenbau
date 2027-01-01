import { describe, expect, it } from 'vitest';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep, landShare, oceanDepth, plateCenters, velocityAt, withVelocity } from '../src/core/tectonics';
import { spread as eonSpread } from '../src/core/eons';
import { len, norm, sub, type Vec3 } from '../src/core/vec';
import { Cause, NO_PLATE, type Layout, type Params } from '../src/core/world';

const S = buildSphere(12000);
const params = (layout: Layout = 'erde'): Params => ({ layout, land: 0.35, plates: 12, mountains: 1, prehistory: 0 });
const run = (seed: string, steps: number, p = params()) => {
  const w = createWorld(S, 'Test', seed, p);
  for (let i = 0; i < steps; i++) driftStep(S, w);
  return w;
};

describe('Kugelnetz', () => {
  it('ist geschlossen: jede Nachbarschaft gilt in beide Richtungen, im Mittel knapp sechs Nachbarn', () => {
    expect(S.tri.length / 3).toBe(2 * S.n - 4);
    for (let c = 0; c < S.n; c++) for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const m = S.nb[q];
      expect(S.nb.subarray(S.off[m], S.off[m + 1]).includes(c)).toBe(true);
    }
  });
  it('findet die nächste Zelle auch an den Polen und an der Datumsgrenze', () => {
    const dirs: Vec3[] = [[0, 1, 0], [0, -1, 0], [0, 0, -1], [1e-6, 0, -1], norm([0.3, -0.95, 0.1]), norm([-1, 1, 1])];
    for (const d of dirs) {
      let best = 0, bd = 9;
      for (let c = 0; c < S.n; c++) { const e = len(sub(S.at(c), d)); if (e < bd) { bd = e; best = c; } }
      expect(S.locate(...d)).toBe(best);
    }
  });
});

describe('Plattentektonik', () => {
  it('gleicher Startwert ergibt dieselbe Welt, anderer eine andere', () => {
    const a = run('alpha', 6), b = run('alpha', 6), c = run('beta', 6);
    expect(a.f.height).toEqual(b.f.height);
    expect(a.events).toEqual(b.events);
    expect(a.f.height).not.toEqual(c.f.height);
  });
  // Auf diesem groben Testnetz liegen von einer Inselwelt mehr Küstenzellen unter Wasser als in der App.
  it.each([['erde', 0.15], ['pangaea', 0.15], ['inseln', 0.05]] as [Layout, number][])('bleibt über 400 Mio. Jahre glaubwürdig: %s', (layout, minLand) => {
    const w = run('lang' + layout, 80, params(layout));
    let min = 0, max = 0;
    for (const h of w.f.height) { expect(Number.isFinite(h)).toBe(true); min = Math.min(min, h); max = Math.max(max, h); }
    expect(max).toBeGreaterThan(2500);
    expect(max).toBeLessThan(9500);
    expect(min).toBeLessThan(-5500);
    expect(min).toBeGreaterThan(-12000);
    expect(landShare(w)).toBeGreaterThan(minLand);
    expect(landShare(w)).toBeLessThan(0.5);
    const c = plateCenters(S, w.f.plate);
    expect(c.size).toBeGreaterThanOrEqual(4);
    for (const id of c.keys()) expect(w.plates[id].alive).toBe(true);
    for (const p of w.plates) if (p.alive) expect(c.has(p.id)).toBe(true);
  });
  // Vergleichswerte der Erde auf demselben Netz: Die fünf größten Landmassen tragen 93 % des Landes, 17 % der Landzellen liegen an der Küste.
  it.each(['erde1', 'erde2', 'erde3'])('das Land hängt in wenigen großen Kontinenten zusammen: %s', (seed) => {
    const w = run(seed, 40), seen = new Uint8Array(S.n), sizes: number[] = [];
    for (let c = 0; c < S.n; c++) {
      if (seen[c] || w.f.height[c] <= 0) continue;
      const list = [c];
      seen[c] = 1;
      for (let i = 0; i < list.length; i++) for (let q = S.off[list[i]]; q < S.off[list[i] + 1]; q++) {
        const m = S.nb[q];
        if (!seen[m] && w.f.height[m] > 0) { seen[m] = 1; list.push(m); }
      }
      sizes.push(list.length);
    }
    const all = sizes.reduce((a, b) => a + b, 0), top = sizes.sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0);
    expect(top / all).toBeGreaterThan(0.85);
    expect(sizes[1] / all).toBeGreaterThan(0); // nicht alles in einem Stück
  });
  it('der Urkontinent beginnt in einem Stück und reißt nacheinander in mehrere Kontinente auf', () => {
    const big = (w: ReturnType<typeof run>) => {
      const seen = new Uint8Array(S.n), sizes: number[] = [];
      for (let c = 0; c < S.n; c++) {
        if (seen[c] || !w.f.crust[c]) continue;
        const list = [c];
        seen[c] = 1;
        for (let i = 0; i < list.length; i++) for (let q = S.off[list[i]]; q < S.off[list[i] + 1]; q++) {
          const m = S.nb[q];
          if (!seen[m] && w.f.crust[m] && w.f.plate[m] === w.f.plate[c]) { seen[m] = 1; list.push(m); }
        }
        if (list.length > S.n * 0.015) sizes.push(list.length);
      }
      return sizes.length;
    };
    for (const seed of ['pan1', 'pan2']) {
      expect(big(run(seed, 0, params('pangaea')))).toBe(1);
      const later = run(seed, 26, params('pangaea'));
      expect(big(later)).toBeGreaterThanOrEqual(4);
      const cuts = later.events.filter((e) => e.kind === 'bruch').map((e) => e.t);
      expect(new Set(cuts).size).toBeGreaterThanOrEqual(3);
    }
  });
  it('auch ein später entstandener Urkontinent zerbricht wieder in getrennte Kontinente', () => {
    // Anteil der Zeit, in der über 70 % des Landes in einem Stück liegen. Ohne `disperse` ist es gut ein Drittel.
    const small = buildSphere(6000);
    let joined = 0, steps = 0;
    for (const seed of ['z1', 'z2', 'z3', 'z4', 'z5', 'z6']) {
      const w = createWorld(small, 'x', seed, { ...params(), land: 0.32, plates: 14 });
      for (let i = 0; i < 240; i++) { driftStep(small, w); if (i >= 60) { steps++; if (eonSpread(small, w.f.height, 0, w.t).top > 0.7) joined++; } }
    }
    expect(joined / steps).toBeLessThan(0.25);
  }, 90000);
  // Früher wuchsen die Kontinente immer weiter zu: aus 30 % wurden auf feinem Netz bis zu 45, aus 50 % fast 100.
  it.each([['pangaea', 0.3], ['erde', 0.5], ['inseln', 0.3], ['pangaea', 0.7]] as [Layout, number][])('der Anteil des Landes bleibt bei der Einstellung, höchstens 5 Prozentpunkte daneben: %s %f', (layout, land) => {
    // Inseln sind fast nur Küste, da zählt die Feinheit: 40.000 Zellen sind die gröbste Welt in der App
    const net = buildSphere(layout === 'inseln' ? 40000 : 16000), w = createWorld(net, 'x', 'anteil', { ...params(layout), land, plates: 14 });
    let low = landShare(w), high = low;
    for (let i = 0; i < 300; i++) { driftStep(net, w); const s = landShare(w); low = Math.min(low, s); high = Math.max(high, s); }
    expect(low).toBeGreaterThan(land - 0.05); expect(high).toBeLessThan(land + 0.05);
  }, 90000);
  it('eine Welt mit zu viel Land findet zu ihrer Einstellung zurück', () => {
    const w = run('rueck', 20, { ...params(), land: 0.48 });
    w.params = { ...w.params, land: 0.3 };
    for (let i = 0; i < 160; i++) driftStep(S, w);
    expect(landShare(w)).toBeGreaterThan(0.25); expect(landShare(w)).toBeLessThan(0.35);
  });
  it('verteilt Höhen und Tiefen wie auf der Erde: Schelf, Kontinentalhang, Tiefland und Hochland', () => {
    // Eine einzelne Welt kann viel Hochland haben, gemeint ist der Durchschnitt
    const all = ['hoch', 'hoch1', 'hoch2', 'hoch3', 'hoch4', 'hoch5'].map((s) => run(s, 30, params('pangaea')).f.height), share = (a: number, b: number) => all.reduce((n, H) => n + H.filter((h) => h >= a && h < b).length, 0) / S.n / all.length;
    expect(share(-200, 0)).toBeGreaterThan(0.015); // Erde 0,04
    expect(share(-3000, -200)).toBeGreaterThan(0.06); // Erde 0,13
    expect(share(500, 2000)).toBeGreaterThan(0.05); // Erde 0,10
    expect(share(0, 500)).toBeGreaterThan(share(1000, 9000)); // Tiefland bleibt der größte Teil
  });
  it('hat nicht mehr Hochgebirge als die Erde: gut ein Prozent der Kugel liegt über 3000 m', () => {
    let high = 0, land = 0, sum = 0;
    const seeds = ['hoch1', 'hoch2', 'hoch3', 'hoch4'];
    for (const seed of seeds) { const w = run(seed, 40, { ...params('pangaea'), land: 0.32, plates: 14 }); for (const h of w.f.height) { if (h - w.sea > 3000) high++; if (h > 0) { land++; sum += h; } } }
    const share = high / S.n / seeds.length;
    expect(share).toBeGreaterThan(0.005); expect(share).toBeLessThan(0.016);
    // Die Erde liegt ohne Antarktis im Mittel 670 m hoch
    expect(sum / land).toBeGreaterThan(550); expect(sum / land).toBeLessThan(850);
  });
  it('hat hohe Gipfel und Hügel weit weg vom Meer', () => {
    let land = 0, peaks = 0;
    const inner: number[] = [];
    for (const seed of ['innen1', 'innen2', 'innen3', 'innen4']) {
      const H = run(seed, 40, { ...params('pangaea'), land: 0.32, plates: 14 }).f.height, steps = new Int32Array(S.n).fill(-1), queue: number[] = [];
      for (let c = 0; c < S.n; c++) if (H[c] <= 0) { steps[c] = 0; queue.push(c); } else { land++; if (H[c] > 4000) peaks++; }
      for (const c of queue) for (let q = S.off[c]; q < S.off[c + 1]; q++) if (steps[S.nb[q]] < 0) { steps[S.nb[q]] = steps[c] + 1; queue.push(S.nb[q]); }
      for (let c = 0; c < S.n; c++) if (steps[c] * S.spacingKm > 1000) inner.push(H[c]);
    }
    // Erde ohne Antarktis: 1,7 % über 4000 m, im Inneren in der Mitte rund 600 m hoch
    expect(peaks / land).toBeGreaterThan(0.005); expect(peaks / land).toBeLessThan(0.035);
    expect(inner.sort((a, b) => a - b)[inner.length >> 1]).toBeGreaterThan(450);
  });
  it('hat im Schnitt 20 bis 25 Binnenmeere', () => {
    let sum = 0;
    const seeds = ['see1', 'see2', 'see3', 'see4'];
    for (const seed of seeds) {
      const w = run(seed, 30, params('pangaea')), seen = new Uint8Array(S.n);
      for (let c = 0; c < S.n; c++) {
        if (seen[c] || w.f.height[c] > 0) continue;
        const list = [c];
        seen[c] = 1;
        for (let i = 0; i < list.length; i++) for (let q = S.off[list[i]]; q < S.off[list[i] + 1]; q++) {
          const m = S.nb[q];
          if (!seen[m] && w.f.height[m] <= 0) { seen[m] = 1; list.push(m); }
        }
        sum++;
      }
    }
    expect(sum / seeds.length - 1).toBeGreaterThan(16);
    expect(sum / seeds.length - 1).toBeLessThan(32);
  });
  it('das Landesinnere bleibt hügelig wie auf der Erde, auch wenn die Platten lange wandern', () => {
    const fine = buildSphere(20000), rel: number[] = [];
    for (const seed of ['relief1', 'relief2']) {
      const w = createWorld(fine, 'x', seed, params('pangaea')), km = new Float32Array(fine.n).fill(-1), queue: number[] = [];
      for (let i = 0; i < 40; i++) driftStep(fine, w);
      const H = w.f.height;
      for (let c = 0; c < fine.n; c++) if (H[c] <= 0) { km[c] = 0; queue.push(c); }
      for (const c of queue) for (let q = fine.off[c]; q < fine.off[c + 1]; q++) if (km[fine.nb[q]] < 0) { km[fine.nb[q]] = km[c] + fine.spacingKm; queue.push(fine.nb[q]); }
      for (let c = 0; c < fine.n; c++) if (km[c] >= 500) { const h = [...fine.nb.slice(fine.off[c], fine.off[c + 1])].map((m) => H[m]); rel.push(Math.max(...h) - Math.min(...h)); }
    }
    // Höhenunterschied im Umkreis einer Zelle: Auf der Erde sind es im Mittel rund 300 m, ohne den Ausgleich in `carryRock` blieben 100 m
    const mid = rel.sort((a, b) => a - b)[rel.length >> 1];
    expect(mid).toBeGreaterThan(190); expect(mid).toBeLessThan(480);
  }, 60000);
  it('behält auf Dauer so viel Land wie die Erde', () => {
    const land: number[] = [];
    for (const seed of ['lang1', 'lang2', 'lang3', 'lang4']) {
      const w = run(seed, 160, params('pangaea'));
      land.push(w.f.height.reduce((s, h) => s + +(h > 0), 0) / S.n);
    }
    // Vor dem Ausgleich waren es nach 800 Mio. Jahren nur noch rund 23 %
    const mean = land.reduce((a, b) => a + b, 0) / land.length;
    expect(mean).toBeGreaterThan(0.27);
    expect(mean).toBeLessThan(0.37);
    // Einzelne Welten streuen: In 28 Welten lagen nach 800 Mio. Jahren alle zwischen 0,29 und 0,45
    for (const x of land) expect(x).toBeLessThan(0.46);
  }, 120000);
  it('Grabenbrüche liegen tief zwischen hohen Rändern im Inneren der Kontinente', () => {
    let seen = 0;
    for (const seed of ['graben1', 'graben2', 'graben3']) {
      const w = createWorld(S, 'Test', seed, params('pangaea'));
      for (let i = 0; i < 24; i++) driftStep(S, w);
      const h = w.f.height, floor: number[] = [], rim: number[] = [];
      for (let c = 0; c < S.n; c++) {
        if (w.f.cause[c] !== Cause.Riss || w.t - w.f.causeT[c] < 10 || w.t - w.f.causeT[c] > 25) continue;
        floor.push(h[c]);
        for (let q = S.off[c]; q < S.off[c + 1]; q++) if (w.f.cause[S.nb[q]] !== Cause.Riss && h[S.nb[q]] > 0) rim.push(h[S.nb[q]]);
      }
      if (floor.length < 4) continue;
      const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
      seen++; expect(mean(rim)).toBeGreaterThan(mean(floor) + 500);
    }
    expect(seen).toBeGreaterThan(0);
  });
  it('lässt von alten Zusammenstößen Mittelgebirge stehen', () => {
    const old: number[] = [], flat: number[] = [];
    for (const seed of ['ural1', 'ural2', 'ural3']) {
      const w = run(seed, 70, { ...params('pangaea'), land: 0.32, plates: 14 }), { height, cause, causeT, crust } = w.f;
      for (let c = 0; c < S.n; c++) if (crust[c] && height[c] > 0) {
        const years = w.t - causeT[c];
        if (cause[c] === Cause.Kollision && years > 150 && years < 300) old.push(height[c]); else if (cause[c] === Cause.Kern) flat.push(height[c]);
      }
    }
    const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
    expect(old.length).toBeGreaterThan(100); expect(mean(old) - mean(flat)).toBeGreaterThan(190);
  });
  it('hohe Berge haben eine Ursache', () => {
    const w = run('warum', 40);
    let high = 0, explained = 0;
    for (let c = 0; c < S.n; c++) if (w.f.height[c] > 2500) { high++; if (w.f.cause[c] !== Cause.Kern && w.f.cause[c] !== Cause.Ruecken) explained++; }
    expect(high).toBeGreaterThan(10);
    expect(explained / high).toBeGreaterThan(0.95);
  });
  it('Richtung und Tempo einer Platte lassen sich setzen und wieder ablesen', () => {
    const c = norm([1, 0.4, -0.2]), v = sub([0, 5, 0], [0, 0, 0]), t = sub(v, [c[0] * 5 * c[1], c[1] * 5 * c[1], c[2] * 5 * c[1]]);
    const got = velocityAt(withVelocity([0.001, 0.002, 0], c, t), c);
    for (let i = 0; i < 3; i++) expect(got[i]).toBeCloseTo(t[i], 6);
  });
  it('junger Ozeanboden liegt höher als alter', () => {
    expect(oceanDepth(0)).toBe(-2600);
    expect(oceanDepth(100)).toBeLessThan(oceanDepth(10));
  });
  it('zerlegt die Rücken der Ozeane durch tiefe Querstörungen in Abschnitte', () => {
    let fresh = 0, faults = 0, crest = 0, deep = 0;
    for (const seed of ['naht1', 'naht2', 'naht3']) {
      const w = run(seed, 20), { age, cause, causeT, height, crust } = w.f;
      for (let c = 0; c < S.n; c++) if (!crust[c] && cause[c] === Cause.Ruecken && causeT[c] === w.t) {
        fresh++;
        if (age[c] > 20) { faults++; deep += height[c]; } else crest += height[c];
      }
    }
    expect(faults / fresh).toBeGreaterThan(0.08); expect(faults / fresh).toBeLessThan(0.5);
    // Die Furchen liegen im Schnitt gut tausend Meter unter dem Kamm
    expect(crest / (fresh - faults) - deep / faults).toBeGreaterThan(700);
  });
  it('öffnet einen zerbrechenden Kontinent stückweise: erst Graben, dann Ozean', () => {
    let land = 0, wet = 0, ocean = 0;
    for (const seed of ['bruch1', 'bruch2', 'bruch3', 'bruch4']) {
      const w = createWorld(S, 'x', seed, { ...params('pangaea'), land: 0.32, plates: 14 });
      for (let i = 0; i < 24; i++) {
        driftStep(S, w);
        const fresh = w.events.some((e) => e.kind === 'bruch' && w.t - e.t <= 15), { cause, causeT, causeBy, height, crust } = w.f;
        if (fresh) for (let c = 0; c < S.n; c++) if (causeT[c] === w.t) {
          if (cause[c] === Cause.Riss && causeBy[c] !== NO_PLATE) { expect(crust[c]).toBe(1); if (height[c] > 0) land++; else wet++; } else if (cause[c] === Cause.Ruecken) ocean++;
        }
      }
    }
    expect(land).toBeGreaterThan(20); expect(wet).toBeGreaterThan(5); expect(ocean).toBeGreaterThan(land);
  });
  it('gibt auch einem Binnenmeer im Urkontinent eine Platte', () => {
    const S = buildSphere(5000);
    for (const seed of ['leck8', 'leck11', 'leck99']) {
      const w = createWorld(S, 'x', seed, { layout: 'pangaea', land: 0.29, plates: 14, mountains: 1, prehistory: 0 });
      expect(w.f.plate.some((p) => !w.plates[p]?.alive)).toBe(false);
      for (let i = 0; i < 4; i++) driftStep(S, w);
    }
  });
});
