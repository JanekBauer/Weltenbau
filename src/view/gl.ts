/**
 * Das Wenige an WebGL 2, das die Karte braucht: Programme, Texturen, Zeichenziele und Netze.
 * Eine große 3D-Bibliothek wäre ein Vielfaches des übrigen Codes und müsste bei jedem Start mitgeladen werden.
 */
export type Value = number | ArrayLike<number> | Texture;
export type Uniforms = Record<string, Value>;

export interface Texture { tex: WebGLTexture; kind: number }
/** Texel als Bytes oder Gleitkommazahlen, je vier Werte */
type Texels = Uint8Array | Float32Array;
export interface CubeTarget extends Texture { size: number; faces: WebGLFramebuffer[]; depth?: WebGLRenderbuffer }
export interface FlatTarget extends Texture { w: number; h: number; frame: WebGLFramebuffer; /** geglättete Kanten: erst hierhin zeichnen, dann `resolve` */ multi?: { frame: WebGLFramebuffer; color: WebGLRenderbuffer; depth: WebGLRenderbuffer; samples: number } }
export interface Mesh { vao: WebGLVertexArrayObject; count: number; indexed: boolean; buffers: WebGLBuffer[] }

interface Slot { at: WebGLUniformLocation; set: (at: WebGLUniformLocation, v: never) => void; unit: number; kind: number }

export class Program {
  private slots?: Map<string, Slot>;
  private prog: WebGLProgram;

  /** Übersetzt nur. Auf das Ergebnis wartet erst das erste Zeichnen, so übersetzen Grafiktreiber mehrere Programme nebeneinander. */
  constructor(private gl: WebGL2RenderingContext, vert: string, frag: string, /** Ergebnisse je Ecke, die `Kit.lift` aufheben soll */ keep?: string[]) {
    const prog = (this.prog = gl.createProgram()!);
    for (const [kind, code] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, `#version 300 es\n${code}`);
      gl.compileShader(s);
      gl.attachShader(prog, s);
      gl.deleteShader(s);
    }
    gl.bindAttribLocation(prog, 0, 'position');
    gl.bindAttribLocation(prog, 1, 'side');
    if (keep) gl.transformFeedbackVaryings(prog, keep, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(prog);
  }

  use(values: Uniforms) {
    const { gl } = this;
    gl.useProgram(this.prog);
    for (const [name, slot] of (this.slots ??= this.find())) {
      const v = values[name];
      if (v === undefined) throw new Error(`Dem Zeichner fehlt ${name}.`);
      if (slot.unit >= 0) { gl.activeTexture(gl.TEXTURE0 + slot.unit); gl.bindTexture(slot.kind, (v as Texture).tex); }
      else slot.set(slot.at, v as never);
    }
  }

  private find(): Map<string, Slot> {
    const { gl, prog } = this, out = new Map<string, Slot>();
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) {
      const notes = (gl.getAttachedShaders(prog) ?? []).map((s) => gl.getShaderInfoLog(s)).join('\n');
      throw new Error(`Der Zeichner ließ sich nicht übersetzen: ${gl.getProgramInfoLog(prog)}\n${notes}`);
    }
    let unit = 0;
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number; i < n; i++) {
      const u = gl.getActiveUniform(prog, i)!, at = gl.getUniformLocation(prog, u.name)!, name = u.name.replace('[0]', '');
      const kind = { [gl.SAMPLER_2D]: gl.TEXTURE_2D, [gl.SAMPLER_3D]: gl.TEXTURE_3D, [gl.SAMPLER_CUBE]: gl.TEXTURE_CUBE_MAP }[u.type] as number | undefined;
      if (kind !== undefined) { gl.uniform1i(at, unit); out.set(name, { at, set: () => {}, unit: unit++, kind }); continue; }
      const set = {
        [gl.INT]: (l: WebGLUniformLocation, v: number) => gl.uniform1i(l, v),
        [gl.FLOAT]: (l: WebGLUniformLocation, v: number | number[]) => (typeof v === 'number' ? gl.uniform1f(l, v) : gl.uniform1fv(l, v)),
        [gl.FLOAT_VEC2]: (l: WebGLUniformLocation, v: number[]) => gl.uniform2fv(l, v),
        [gl.FLOAT_VEC4]: (l: WebGLUniformLocation, v: number[]) => gl.uniform4fv(l, v),
        [gl.FLOAT_VEC3]: (l: WebGLUniformLocation, v: number[]) => gl.uniform3fv(l, v),
      }[u.type];
      if (!set) throw new Error(`Für ${name} fehlt die Übergabe.`);
      out.set(name, { at, set: set as Slot['set'], unit: -1, kind: 0 });
    }
    return out;
  }
}

export class Kit {
  readonly gl: WebGL2RenderingContext;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 fehlt.');
    this.gl = gl;
    // Nur wer den Verlust abfängt, bekommt die Grafikkarte später wieder
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    for (const x of ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear']) gl.getExtension(x);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.clearColor(0, 0, 0, 0);
  }

  private texture(kind: number, linear: boolean, wrap: number): Texture {
    const { gl } = this, tex = gl.createTexture()!, f = linear ? gl.LINEAR : gl.NEAREST;
    gl.bindTexture(kind, tex);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(kind, gl.TEXTURE_WRAP_T, wrap);
    if (kind === gl.TEXTURE_3D) gl.texParameteri(kind, gl.TEXTURE_WRAP_R, wrap);
    return { tex, kind };
  }
  /** Tabelle für `texelFetch` */
  table(w: number, h: number, data: Texels): Texture {
    const { gl } = this, t = this.texture(gl.TEXTURE_2D, false, gl.CLAMP_TO_EDGE), float = data instanceof Float32Array;
    gl.texStorage2D(gl.TEXTURE_2D, 1, float ? gl.RGBA32F : gl.RGBA8, w, h);
    this.fill(t, w, h, data);
    return t;
  }
  fill(t: Texture, w: number, h: number, data: Texels) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, data instanceof Float32Array ? gl.FLOAT : gl.UNSIGNED_BYTE, data);
  }
  /** Bild mit verkleinerten Fassungen, damit es auch winzig sauber aussieht */
  picture(from: HTMLCanvasElement): Texture {
    const { gl } = this, t = this.texture(gl.TEXTURE_2D, true, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, from);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  /** Würfel aus Zufallswerten, der sich in alle Richtungen wiederholt */
  block(size: number, data: Uint8Array): Texture {
    const { gl } = this, t = this.texture(gl.TEXTURE_3D, true, gl.REPEAT);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, size, size, size);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, size, size, size, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return t;
  }
  /** Mit `deep` bekommen die Seiten eine gemeinsame Tiefe, dann gewinnt beim Zeichnen das Vorderste. */
  cube(size: number, linear: boolean, half = false, deep = false): CubeTarget {
    const { gl } = this, t = this.texture(gl.TEXTURE_CUBE_MAP, linear, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, half ? gl.RGBA16F : gl.RGBA8, size, size);
    const depth = deep ? gl.createRenderbuffer()! : undefined;
    if (depth) { gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size, size); }
    const faces = [0, 1, 2, 3, 4, 5].map((i) => this.frame(() => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, t.tex, 0);
      if (depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    }));
    return { ...t, size, faces, depth };
  }
  /** Bild zum Weiterverwenden. Mit `samples` bekommt es Tiefe und geglättete Kanten. */
  flat(w: number, h: number, samples = 0): FlatTarget {
    const { gl } = this, t = this.texture(gl.TEXTURE_2D, true, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    const frame = this.frame(() => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0));
    if (!samples) return { ...t, w, h, frame };
    const n = Math.min(samples, gl.getParameter(gl.MAX_SAMPLES) as number), color = gl.createRenderbuffer()!, depth = gl.createRenderbuffer()!;
    for (const [b, format] of [[color, gl.RGBA8], [depth, gl.DEPTH_COMPONENT24]] as const) { gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, format, w, h); }
    const multi = this.frame(() => {
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    });
    return { ...t, w, h, frame, multi: { frame: multi, color, depth, samples: n } };
  }
  private frame(attach: () => void): WebGLFramebuffer {
    const { gl } = this, f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    attach();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return f;
  }
  /** Überträgt das geglättete Bild in die Textur, die man lesen kann. */
  resolve(t: FlatTarget) {
    if (!t.multi) return;
    const { gl } = this;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.multi.frame); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.frame);
    gl.blitFramebuffer(0, 0, t.w, t.h, 0, 0, t.w, t.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    // Handys müssen den Zwischenstand dann nicht mehr aus dem schnellen Speicher retten
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  }

  /** `size` Zahlen je Ecke. Mit `side` kommt ein zweites Attribut mit vier Zahlen dazu. */
  mesh(position: Float32Array, size: number, side?: Float32Array, index?: Uint32Array): Mesh {
    const { gl } = this, vao = gl.createVertexArray()!, buffers: WebGLBuffer[] = [];
    gl.bindVertexArray(vao);
    for (const [at, data, k] of [[0, position, size], [1, side, 4]] as const) if (data) {
      const b = gl.createBuffer()!;
      buffers.push(b);
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, k, gl.FLOAT, false, 0, 0);
    }
    if (index) { const b = gl.createBuffer()!; buffers.push(b); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
    gl.bindVertexArray(null);
    return { vao, count: index ? index.length : position.length / size, indexed: !!index, buffers };
  }
  /** Netz mit denselben Dreiecken wie `m`, dessen Ecken `lift` füllt: je Ecke `position` mit drei und `side` mit vier Zahlen */
  shadow(m: Mesh, corners: number): Mesh {
    const { gl } = this, vao = gl.createVertexArray()!, b = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, corners * 28, gl.DYNAMIC_COPY);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.buffers[m.buffers.length - 1]);
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return { vao, count: m.count, indexed: true, buffers: [b] };
  }
  /** Rechnet jede Ecke von `m` genau einmal mit dem gerade benutzten Programm und legt sie in `into` ab. */
  lift(m: Mesh, into: Mesh, corners: number) {
    const { gl } = this;
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.bindVertexArray(m.vao);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, into.buffers[0]);
    gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, corners); gl.endTransformFeedback();
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    gl.bindVertexArray(null);
    gl.disable(gl.RASTERIZER_DISCARD);
  }
  target(frame: WebGLFramebuffer | null, w: number, h: number) { this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, frame); this.gl.viewport(0, 0, w, h); }
  draw(m: Mesh) {
    const { gl } = this;
    gl.bindVertexArray(m.vao);
    if (m.indexed) gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); else gl.drawArrays(gl.TRIANGLES, 0, m.count);
    gl.bindVertexArray(null);
  }

  /** Zeichnet dasselbe Netz `n`-mal, der Shader unterscheidet die Stücke an ihrer Nummer. */
  repeat(m: Mesh, n: number) { const { gl } = this; gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, n); gl.bindVertexArray(null); }

  drop(...list: (Texture | CubeTarget | FlatTarget | Mesh | undefined)[]) {
    const { gl } = this;
    for (const x of list) {
      if (!x) continue;
      if ('vao' in x) { gl.deleteVertexArray(x.vao); x.buffers.forEach((b) => gl.deleteBuffer(b)); continue; }
      gl.deleteTexture(x.tex);
      if ('faces' in x) { x.faces.forEach((f) => gl.deleteFramebuffer(f)); if (x.depth) gl.deleteRenderbuffer(x.depth); }
      if ('frame' in x) { gl.deleteFramebuffer(x.frame); if (x.multi) { gl.deleteFramebuffer(x.multi.frame); gl.deleteRenderbuffer(x.multi.color); gl.deleteRenderbuffer(x.multi.depth); } }
    }
  }
  /** Gibt den ganzen Zeichner frei, nicht nur einzelne Teile. */
  close() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
