import * as THREE from 'three';
import { mulberry32 } from '../core/random';
import { RADIUS_KM, type Sphere } from '../core/sphere';
import { zonalTemp } from '../core/climate';
import { RIVER } from '../core/rivers';
import type { Nature } from '../core/nature';
import { R2D, add, cross, dot, eastNorth, norm, scale, smooth, sub, toLonLat, type Vec3 } from '../core/vec';
import type { World } from '../core/world';
import type { Camera } from './camera';
import { paintFrag, copyFrag, reliefFrag, reliefVert, skyFrag, BIOME_COLORS, RAIN_TINTS, SOIL_TINTS, TEMP_TINTS, TINTS, ZONE_COLORS, cubeVert, heightFrag, landFrag, riverFrag, riverVert, plateFrag, screenFrag, screenVert } from './shaders';

const DATA_W = 512;
export const SPACE = '#153243';

export function plateColor(id: number): [number, number, number] {
  const c = new THREE.Color().setHSL(((id * 137.508 + 20) % 360) / 360, 0.42, 0.55, THREE.LinearSRGBColorSpace);
  return [c.r * 255, c.g * 255, c.b * 255];
}

/**
 * Zeichnet Karte und Globus aus denselben Daten: Das Zellnetz wird auf einen Würfel gemalt,
 * danach berechnet jeder Bildpunkt selbst, auf welche Richtung der Kugel er blickt.
 * So gibt es keine Nahtstelle und keine verzerrten Pole.
 */
export class WorldRenderer {
  private gl: THREE.WebGLRenderer;
  private view = new THREE.Camera();
  private netScene = new THREE.Scene();
  private net?: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
  private heightMat: THREE.RawShaderMaterial;
  private plateMat: THREE.RawShaderMaterial;
  private heightCube: THREE.WebGLCubeRenderTarget;
  private plateCube: THREE.WebGLCubeRenderTarget;
  private landMat: THREE.RawShaderMaterial;
  private riverMat: THREE.RawShaderMaterial;
  private landCube: THREE.WebGLCubeRenderTarget;
  private riverCube: THREE.WebGLCubeRenderTarget;
  private paintMat: THREE.RawShaderMaterial;
  private paintOn: THREE.WebGLCubeRenderTarget;
  private pos = new Float32Array(0);
  /** Flächenfarbe für Reiche, Völker und Ähnliches; `paintEdge` 1 zeichnet Grenzen */
  paintMix = 0;
  paintEdge = 1;
  private riverScene = new THREE.Scene();
  private rivers?: Nature['rivers'];
  private landFresh = false;
  private data = new Float32Array(0);
  private dataTex = new THREE.DataTexture();
  private posTex = new THREE.DataTexture();
  private screenScene = new THREE.Scene();
  private screen: THREE.RawShaderMaterial;
  private platesFresh = false;
  private sphere?: Sphere;
  private skin: THREE.WebGLRenderTarget;
  private stage: THREE.WebGLRenderTarget;
  private skinAt = '';
  private relief: THREE.RawShaderMaterial;
  private reliefScene = new THREE.Scene();
  private sky: THREE.RawShaderMaterial;
  private copy: THREE.RawShaderMaterial;
  private quad: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
  /** 0 = nur grobe Zellen (während die Platten wandern), 1 = volles Gelände */
  detail = 1;
  plateMix = 0;
  selected = -1;
  /** Nummer der gezeigten Ebene, 0 = Gelände */
  layer = 0;
  layerMix = 0;
  quality = 1;

  constructor(readonly canvas: HTMLCanvasElement, private cam: Camera, private small: boolean) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.gl.autoClear = false;
    const size = small ? 768 : 1024;
    this.heightCube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.plateCube = new THREE.WebGLCubeRenderTarget(size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    const raw = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const rgb = (hex: string) => new THREE.Vector3(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
    const smoothCube = () => new THREE.WebGLCubeRenderTarget(size, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.paintOn = new THREE.WebGLCubeRenderTarget(size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    this.landCube = smoothCube(); this.riverCube = smoothCube();
    const shared = { uPos: { value: null }, uData: { value: null }, uFace: { value: 0 }, uBiome: { value: BIOME_COLORS.map(rgb) } };
    this.heightMat = raw(cubeVert, heightFrag, shared);
    this.plateMat = raw(cubeVert, plateFrag, shared);
    this.paintMat = raw(cubeVert, paintFrag, shared);
    this.landMat = raw(cubeVert, landFrag, shared);
    this.riverMat = raw(riverVert, riverFrag, { uFace: { value: 0 } });
    Object.assign(this.riverMat, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });

    const r = mulberry32(4711), cells = new Uint8Array(64 ** 3 * 4);
    for (let i = 0; i < cells.length; i++) cells[i] = r() * 256;
    const noise = new THREE.Data3DTexture(cells, 64, 64, 64);
    noise.minFilter = noise.magFilter = THREE.LinearFilter;
    noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping;
    noise.needsUpdate = true;
    const pc = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) pc.set([...plateColor(i), 255], i * 4);
    const colors = new THREE.DataTexture(pc, 256, 1);
    colors.needsUpdate = true;
    this.screen = raw(screenVert, screenFrag, {
      uCenter: { value: new THREE.Vector2() }, uScale: { value: 1 }, uLon: { value: 0 }, uLat: { value: 0 }, uKx: { value: 1 }, uGlobe: { value: 1 },
      uSea: { value: 0 }, uDetail: { value: 1 }, uCell: { value: 0.014 }, uPlateMix: { value: 0 }, uSel: { value: -1 }, uSpace: { value: rgb(SPACE) }, uFlat: { value: 0 },
      uHeight: { value: this.heightCube.texture }, uPlate: { value: this.plateCube.texture }, uLand: { value: this.landCube.texture }, uRiver: { value: this.riverCube.texture }, uRiverKm: { value: 0 }, uPaint: { value: this.paintOn.texture }, uPaintMix: { value: 0 }, uPaintEdge: { value: 1 }, uSoil: { value: SOIL_TINTS.map(rgb) }, uNoise: { value: noise }, uPlateCol: { value: colors },
      uLayer: { value: 0 }, uLayerMix: { value: 0 }, uZone: { value: ZONE_COLORS.map(rgb) },
      uTemp: { value: TEMP_TINTS.map(([, c]) => rgb(c)) }, uTempStep: { value: TEMP_TINTS.map(([v]) => v) }, uRain: { value: RAIN_TINTS.map(([, c]) => rgb(c)) }, uRainStep: { value: RAIN_TINTS.map(([v]) => v) },
      uTint: { value: TINTS.map(([, c]) => rgb(c)) }, uStep: { value: TINTS.map(([h]) => h) },
    });
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(tri, this.screen);
    this.quad.frustumCulled = false;
    this.screenScene.add(this.quad);

    const wide = small ? 1280 : 2048, u = this.screen.uniforms, v3 = () => ({ value: new THREE.Vector3() }), uSize = { value: new THREE.Vector2() };
    const flat = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.skin = new THREE.WebGLRenderTarget(wide, wide, { ...flat, depthBuffer: false });
    this.stage = new THREE.WebGLRenderTarget(1, 1, { ...flat, depthBuffer: true, samples: small ? 2 : 4 });
    this.sky = raw(screenVert, skyFrag, { uSize });
    this.copy = raw(screenVert, copyFrag, { uSize, uSkin: { value: this.stage.texture } });
    this.relief = raw(reliefVert, reliefFrag, {
      uHeight: u.uHeight, uNoise: u.uNoise, uSea: u.uSea, uCell: u.uCell, uDetail: u.uDetail, uScale: { value: 1 }, uHalf: { value: 1 }, uLift: { value: 0 }, uFocal: { value: 1 }, uNear: { value: 0.01 }, uFar: { value: 3 },
      uC: v3(), uE: v3(), uN: v3(), uEye: v3(), uLook: v3(), uRight: v3(), uUp: v3(), uView: { value: new THREE.Vector2() }, uMid: { value: new THREE.Vector2() }, uAhead: { value: new THREE.Vector2() }, uSize, uSkin: { value: this.skin.texture },
    });
    this.relief.depthTest = this.relief.depthWrite = true;
    const net = small ? 240 : 384, grid = new THREE.PlaneGeometry(2, 2, net, net);
    grid.deleteAttribute('normal'); grid.deleteAttribute('uv');
    this.relief.uniforms.uScale.value = net;
    const land = new THREE.Mesh(grid, this.relief);
    land.frustumCulled = false;
    this.reliefScene.add(land);
  }

  setSphere(S: Sphere) {
    if (this.sphere === S) return;
    this.sphere = S;
    const rows = Math.ceil(S.n / DATA_W), make = (a: Float32Array) => {
      const t = new THREE.DataTexture(a, DATA_W, rows, THREE.RGBAFormat, THREE.FloatType);
      t.minFilter = t.magFilter = THREE.NearestFilter;
      t.needsUpdate = true;
      return t;
    };
    const pos = (this.pos = new Float32Array(DATA_W * rows * 4));
    for (let c = 0; c < S.n; c++) for (let k = 0; k < 3; k++) pos[c * 4 + k] = S.pos[c * 3 + k];
    this.posTex.dispose(); this.dataTex.dispose();
    this.data = new Float32Array(DATA_W * rows * 4);
    this.posTex = make(pos); this.dataTex = make(this.data);
    const ids = new Float32Array(S.tri.length * 3);
    for (let t = 0; t < S.tri.length; t += 3) for (let v = 0; v < 3; v++) ids.set([S.tri[t], S.tri[t + 1], S.tri[t + 2]], (t + v) * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(ids, 3));
    this.net?.geometry.dispose();
    this.netScene.clear();
    this.net = new THREE.Mesh(g, this.heightMat);
    this.net.frustumCulled = false;
    this.netScene.add(this.net);
    this.screen.uniforms.uCell.value = Math.sqrt((4 * Math.PI) / S.n);
    this.heightMat.uniforms.uPos.value = this.plateMat.uniforms.uPos.value = this.posTex;
    this.heightMat.uniforms.uData.value = this.plateMat.uniforms.uData.value = this.dataTex;
  }

  /** Farbe je Zelle als 0xRRGGBB, 0 = keine. Wasser übernimmt die Farbe der Küste, sonst blieben dort Lücken. */
  paint(colors: Uint32Array) {
    const S = this.sphere!, f = this.pos;
    for (let c = 0; c < S.n; c++) {
      let v = colors[c];
      if (!v) for (let q = S.off[c]; q < S.off[c + 1] && !v; q++) if (this.data[c * 4] <= this.screen.uniforms.uSea.value) v = colors[S.nb[q]];
      f[c * 4 + 3] = v;
    }
    this.posTex.needsUpdate = true;
    this.skinAt = '';
    this.paintCube(this.paintOn, this.paintMat);
  }
  /** Nach jeder Änderung an Höhen, Platten oder Natur aufrufen. Solange das Klima noch rechnet, gilt der Breitengrad. `settled` ist false, während Platten wandern: Dann passen die alten Täler nicht mehr. */
  upload(W: World, N?: Nature, settled = true) {
    const f = W.f, S = this.sphere!, k = N?.climate, cut = settled ? N?.rivers.carve : undefined;
    for (let c = 0; c < f.height.length; c++) {
      const lat = k ? 0 : Math.asin(S.pos[c * 3 + 1]) * R2D;
      this.data[c * 4] = f.height[c] + (cut ? cut[c] : 0);
      this.data[c * 4 + 1] = f.plate[c] + (k ? k.zone[c] * 256 + Math.min(63, Math.round(k.swing[c])) * 4096 + N!.land.biome[c] * 262144 + Math.round(N!.land.fertile[c] * 3) * 4194304 : Math.round(Math.abs(lat) * 0.15) * 4096);
      this.data[c * 4 + 2] = k ? k.sea[c] : zonalTemp(lat) + W.climate.warm;
      this.data[c * 4 + 3] = k ? k.rain[c] : 0;
    }
    this.dataTex.needsUpdate = true;
    this.skinAt = '';
    this.screen.uniforms.uSea.value = W.sea;
    this.paintCube(this.heightCube, this.heightMat);
    this.platesFresh = this.landFresh = false;
    if (N?.rivers !== this.rivers) this.drawRivers(N?.rivers);
  }

  /** Malt jeden Fluss als weiches Band. Im Bild wird daraus eine Linie, die in jeder Vergrößerung scharf bleibt. */
  private drawRivers(R?: Nature['rivers']) {
    this.rivers = R;
    const S = this.sphere!, km = S.spacingKm * 0.36, reach = km / RADIUS_KM, pos: number[] = [], side: number[] = [];
    if (R) {
      const mid = (a: Vec3, b: Vec3) => norm(add(a, b));
      const curve = (a: Vec3, b: Vec3, c: Vec3, from: number, to: number) => {
        let last: [Vec3, Vec3, number] | undefined;
        for (let i = 0; i <= 5; i++) {
          const t = i / 5, u = 1 - t;
          const p = norm(add(add(scale(a, u * u), scale(b, 2 * u * t)), scale(c, t * t))), d = add(scale(sub(b, a), u), scale(sub(c, b), t));
          const s = scale(norm(cross(p, d)), reach), big = from + (to - from) * t;
          if (last) {
            const [q, r, w] = last, A = add(q, r), B = sub(q, r), C = add(p, s), D = sub(p, s);
            pos.push(...A, ...B, ...C, ...C, ...B, ...D);
            side.push(1, w, -1, w, 1, big, 1, big, -1, w, -1, big);
          }
          last = [p, s, big];
        }
      };
      const big = (c: number) => Math.min(1, Math.log10(Math.max(1, R.flow[c] / RIVER)) / 3), fed = new Uint8Array(S.n);
      for (const c of R.order) if (R.flow[c] >= RIVER && R.to[c] >= 0) {
        const d = R.to[c], at = S.at(c), next = S.at(d), out = mid(at, next);
        if (!fed[c]) curve(at, mid(at, out), out, 0, big(c));
        fed[d] = 1;
        const e = R.to[d];
        if (e >= 0) curve(out, next, mid(next, S.at(e)), big(c), big(d)); else curve(out, mid(out, next), next, big(c), big(c));
      }
    }
    this.riverScene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.riverScene.clear();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('side', new THREE.BufferAttribute(new Float32Array(side), 2));
    const mesh = new THREE.Mesh(g, this.riverMat);
    mesh.frustumCulled = false;
    if (pos.length) this.riverScene.add(mesh);
    this.gl.setClearColor(0x000000, 0);
    for (let face = 0; face < 6; face++) {
      this.riverMat.uniforms.uFace.value = face;
      this.riverMat.uniformsNeedUpdate = true;
      this.gl.setRenderTarget(this.riverCube, face);
      this.gl.clear(true, false, false);
      this.gl.render(this.riverScene, this.view);
    }
    this.gl.setRenderTarget(null);
    this.screen.uniforms.uRiverKm.value = pos.length ? km : 0;
  }

  private paintCube(target: THREE.WebGLCubeRenderTarget, mat: THREE.RawShaderMaterial) {
    if (!this.net) return;
    this.net.material = mat;
    for (let face = 0; face < 6; face++) {
      mat.uniforms.uFace.value = face;
      mat.uniformsNeedUpdate = true;
      this.gl.setRenderTarget(target, face);
      this.gl.render(this.netScene, this.view);
    }
    this.gl.setRenderTarget(null);
  }

  draw(dpr = Math.min(window.devicePixelRatio || 1, 2) * this.quality) {
    const u = this.screen.uniforms, c = this.cam, k = dpr;
    if ((this.plateMix > 0 || (this.layer === 3 && this.layerMix > 0)) && !this.platesFresh) { this.paintCube(this.plateCube, this.plateMat); this.platesFresh = true; }
    if (this.layer >= 4 && this.layerMix > 0 && !this.landFresh) { this.paintCube(this.landCube, this.landMat); this.landFresh = true; }
    this.gl.setPixelRatio(1);
    const w = Math.max(1, Math.round(c.w * k)), h = Math.max(1, Math.round(c.h * k));
    if (this.canvas.width !== w || this.canvas.height !== h) this.gl.setSize(w, h, false);
    u.uDetail.value = this.detail; u.uPlateMix.value = this.plateMix; u.uSel.value = this.selected;
    u.uLayer.value = this.layer; u.uLayerMix.value = this.layerMix; u.uPaintMix.value = this.paintMix; u.uPaintEdge.value = this.paintEdge;
    if (c.mode === 'relief') { this.drawRelief(w, h); return; }
    u.uFlat.value = 0;
    u.uCenter.value.set(c.cx * k, (c.h - c.cy) * k);
    u.uScale.value = c.scale * k; u.uLon.value = c.lon; u.uLat.value = c.lat; u.uKx.value = c.kx;
    u.uGlobe.value = c.mode === 'globus' ? 1 : 0;
    this.gl.render(this.screenScene, this.view);
  }

  private pass(mat: THREE.RawShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.gl.setRenderTarget(target);
    this.gl.render(this.screenScene, this.view);
    this.quad.material = this.screen;
  }
  /** Erst die Karte des Ausschnitts von oben, dann dieses Bild auf das angehobene Gelände gelegt */
  private drawRelief(w: number, h: number) {
    const c = this.cam, r = c.relief(), low = smooth(0.85, 1.25, c.tilt), u = this.screen.uniforms, m = this.relief.uniforms;
    const half = Math.min(0.68, r.dist * (1.2 + 1.3 * low) * Math.max(1, c.w / c.h / 1.6)), mid = norm(add(r.c, scale(r.ahead, Math.min(0.5, r.dist * (0.28 + 1.1 * low))))), [lon, lat] = toLonLat(mid), [e, n] = eastNorth(mid);
    // Beim Bewegen gröber, damit es flüssig bleibt
    const size = Math.round((this.quality < 1 ? 0.5 : 1) * (this.small ? 1280 : 2048)), key = [lon, lat, half, size, this.layer, this.layerMix, this.plateMix, this.selected, this.detail, this.paintMix, this.paintEdge].join();
    if (this.skinAt !== key) {
      this.skinAt = key;
      if (this.skin.width !== size) this.skin.setSize(size, size);
      u.uFlat.value = 1; u.uGlobe.value = 1; u.uKx.value = 1; u.uLon.value = lon; u.uLat.value = lat;
      u.uCenter.value.set(size / 2, size / 2); u.uScale.value = size / 2 / half;
      this.pass(this.screen, this.skin);
    }
    if (this.stage.width !== w || this.stage.height !== h) this.stage.setSize(w, h);
    m.uSize.value.set(w, h); m.uView.value.set(c.w, c.h); m.uMid.value.set(c.cx, c.cy);
    m.uC.value.set(...mid); m.uE.value.set(...e); m.uN.value.set(...n); m.uEye.value.set(...r.eye); m.uLook.value.set(...r.look); m.uRight.value.set(...r.right); m.uUp.value.set(...r.up);
    m.uAhead.value.set(dot(r.ahead, e), dot(r.ahead, n)).normalize(); m.uHalf.value = half; m.uLift.value = c.exaggeration / (RADIUS_KM * 1000); m.uFocal.value = r.focal; m.uNear.value = r.dist * 0.05; m.uFar.value = r.dist + 2;
    m.uScale.value = (this.small ? 240 : 384) / half;
    this.pass(this.sky, this.stage);
    this.gl.clear(false, true, false);
    this.gl.render(this.reliefScene, this.view);
    this.pass(this.copy, null);
  }

  /** Aktuelle Ansicht als PNG in doppelter Auflösung */
  async image(): Promise<Blob> {
    this.draw(2);
    return new Promise((ok, no) => this.canvas.toBlob((b) => (b ? ok(b) : no(new Error('Das Bild konnte nicht erzeugt werden.'))), 'image/png'));
  }

  /** Gibt die Grafikkarte wieder frei. Browser erlauben nur wenige solcher Zeichner gleichzeitig. */
  dispose() {
    for (const t of [this.heightCube, this.plateCube, this.landCube, this.riverCube, this.paintOn, this.skin, this.stage, this.posTex, this.dataTex]) t.dispose();
    this.net?.geometry.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
}
