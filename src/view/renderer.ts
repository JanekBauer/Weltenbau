import * as THREE from 'three';
import { mulberry32 } from '../core/random';
import type { Sphere } from '../core/sphere';
import { zonalTemp } from '../core/climate';
import type { Nature } from '../core/nature';
import { R2D } from '../core/vec';
import type { World } from '../core/world';
import type { Camera } from './camera';
import { RAIN_TINTS, TEMP_TINTS, TINTS, ZONE_COLORS, cubeVert, heightFrag, plateFrag, screenFrag, screenVert } from './shaders';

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
    const shared = { uPos: { value: null }, uData: { value: null }, uFace: { value: 0 } };
    this.heightMat = raw(cubeVert, heightFrag, shared);
    this.plateMat = raw(cubeVert, plateFrag, shared);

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
    const rgb = (hex: string) => new THREE.Vector3(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
    this.screen = raw(screenVert, screenFrag, {
      uCenter: { value: new THREE.Vector2() }, uScale: { value: 1 }, uLon: { value: 0 }, uLat: { value: 0 }, uKx: { value: 1 }, uGlobe: { value: 1 },
      uSea: { value: 0 }, uDetail: { value: 1 }, uCell: { value: 0.014 }, uPlateMix: { value: 0 }, uSel: { value: -1 }, uSpace: { value: rgb(SPACE) },
      uHeight: { value: this.heightCube.texture }, uPlate: { value: this.plateCube.texture }, uNoise: { value: noise }, uPlateCol: { value: colors },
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

  /** Nach jeder Änderung an Höhen, Platten oder Natur aufrufen. Solange das Klima noch rechnet, gilt der Breitengrad. */
  upload(W: World, N?: Nature) {
    const f = W.f, S = this.sphere!, k = N?.climate;
    for (let c = 0; c < f.height.length; c++) {
      const lat = k ? 0 : Math.asin(S.pos[c * 3 + 1]) * R2D;
      this.data[c * 4] = f.height[c];
      this.data[c * 4 + 1] = f.plate[c] + (k ? k.zone[c] * 256 + Math.min(63, Math.round(k.swing[c])) * 4096 : Math.round(Math.abs(lat) * 0.15) * 4096);
      this.data[c * 4 + 2] = k ? k.sea[c] : zonalTemp(lat) + W.climate.warm;
      this.data[c * 4 + 3] = k ? k.rain[c] : 0;
    }
    this.dataTex.needsUpdate = true;
    this.screen.uniforms.uSea.value = W.sea;
    this.paintCube(this.heightCube, this.heightMat);
    this.platesFresh = false;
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
