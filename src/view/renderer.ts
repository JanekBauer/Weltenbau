import * as THREE from 'three';
import { mulberry32 } from '../core/random';
import { RADIUS_KM, type Sphere } from '../core/sphere';
import { zonalTemp } from '../core/climate';
import { RIVER } from '../core/rivers';
import type { Nature } from '../core/nature';
import { R2D, add, cross, norm, scale, sub, type Vec3 } from '../core/vec';
import type { World } from '../core/world';
import type { Camera } from './camera';
import { BIOME_COLORS, RAIN_TINTS, SOIL_TINTS, TEMP_TINTS, TINTS, ZONE_COLORS, cubeVert, heightFrag, landFrag, riverFrag, riverVert, plateFrag, screenFrag, screenVert } from './shaders';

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
  /** 0 = nur grobe Zellen (während die Platten wandern), 1 = volles Gelände */
  detail = 1;
  plateMix = 0;
  selected = -1;
  /** Nummer der gezeigten Ebene, 0 = Gelände */
  layer = 0;
  layerMix = 0;
  quality = 1;

  constructor(readonly canvas: HTMLCanvasElement, private cam: Camera, small: boolean) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.gl.autoClear = false;
    const size = small ? 768 : 1024;
    this.heightCube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.plateCube = new THREE.WebGLCubeRenderTarget(size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    const raw = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const rgb = (hex: string) => new THREE.Vector3(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
    const smoothCube = () => new THREE.WebGLCubeRenderTarget(size, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.landCube = smoothCube(); this.riverCube = smoothCube();
    const shared = { uPos: { value: null }, uData: { value: null }, uFace: { value: 0 }, uBiome: { value: BIOME_COLORS.map(rgb) } };
    this.heightMat = raw(cubeVert, heightFrag, shared);
    this.plateMat = raw(cubeVert, plateFrag, shared);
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
      uSea: { value: 0 }, uDetail: { value: 1 }, uCell: { value: 0.014 }, uPlateMix: { value: 0 }, uSel: { value: -1 }, uSpace: { value: rgb(SPACE) },
      uHeight: { value: this.heightCube.texture }, uPlate: { value: this.plateCube.texture }, uLand: { value: this.landCube.texture }, uRiver: { value: this.riverCube.texture }, uRiverKm: { value: 0 }, uSoil: { value: SOIL_TINTS.map(rgb) }, uNoise: { value: noise }, uPlateCol: { value: colors },
      uLayer: { value: 0 }, uLayerMix: { value: 0 }, uZone: { value: ZONE_COLORS.map(rgb) },
      uTemp: { value: TEMP_TINTS.map(([, c]) => rgb(c)) }, uTempStep: { value: TEMP_TINTS.map(([v]) => v) }, uRain: { value: RAIN_TINTS.map(([, c]) => rgb(c)) }, uRainStep: { value: RAIN_TINTS.map(([v]) => v) },
      uTint: { value: TINTS.map(([, c]) => rgb(c)) }, uStep: { value: TINTS.map(([h]) => h) },
    });
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const quad = new THREE.Mesh(tri, this.screen);
    quad.frustumCulled = false;
    this.screenScene.add(quad);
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
    const pos = new Float32Array(DATA_W * rows * 4);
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
    u.uCenter.value.set(c.cx * k, (c.h - c.cy) * k);
    u.uScale.value = c.scale * k; u.uLon.value = c.lon; u.uLat.value = c.lat; u.uKx.value = c.kx;
    u.uGlobe.value = c.mode === 'globus' ? 1 : 0;
    u.uDetail.value = this.detail; u.uPlateMix.value = this.plateMix; u.uSel.value = this.selected;
    u.uLayer.value = this.layer; u.uLayerMix.value = this.layerMix;
    this.gl.render(this.screenScene, this.view);
  }

  /** Aktuelle Ansicht als PNG in doppelter Auflösung */
  async image(): Promise<Blob> {
    this.draw(2);
    return new Promise((ok, no) => this.canvas.toBlob((b) => (b ? ok(b) : no(new Error('Das Bild konnte nicht erzeugt werden.'))), 'image/png'));
  }
}
