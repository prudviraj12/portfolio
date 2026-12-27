import type { Texture, WebGLRenderer, WebGL3DRenderTarget } from 'three';
import { FIELD_GLSL } from './glsl/metal';
import { SDF_HELPERS } from './glsl/sdf';

/**
 * Writes a half finished morph into a volume of its own, which is what makes interruption seamless.
 *
 * A volume is written slice by slice. Going through three.js that meant one full render per slice, about eighty for
 * every change of mind, and rapid hovering dropped frames. Here one draw call writes up to eight slices at once and
 * talks to WebGL directly, so freezing takes ten small calls.
 */
export class Freezer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly shaders: WebGLShader[];
  private readonly frames = new Map<WebGL3DRenderTarget, WebGLFramebuffer[]>();
  private readonly empty: WebGLVertexArrayObject;
  private readonly slices: number;
  private places: Record<string, WebGLUniformLocation | null> | null = null;
  private disposed = false;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly size: number,
  ) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    this.gl = gl;
    const most = Math.min(
      gl.getParameter(gl.MAX_DRAW_BUFFERS) as number,
      gl.getParameter(gl.MAX_COLOR_ATTACHMENTS) as number,
    );
    this.slices = most >= 8 && size % 8 === 0 ? 8 : 4;
    const outputs = Array.from({ length: this.slices }, (_, i) => i);
    const vertex = `#version 300 es
out vec2 vUv;
void main() {
  vUv = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}`;
    const fragment = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec2 vUv;
uniform float uFirst;
${outputs.map((i) => `layout(location = ${i}) out highp vec4 o${i};`).join('\n')}
${SDF_HELPERS}
${FIELD_GLSL}
vec4 slice(float k) {
  vec3 p = (vec3(vUv, (uFirst + k + 0.5) / ${size.toFixed(1)}) - 0.5) * 2.0 * EXT;
  return vec4(blendField(p, volLinear(uVolA, p), volLinear(uVolB, p)), 0.0, 0.0, 1.0);
}
void main() {
${outputs.map((i) => `  o${i} = slice(${i}.0);`).join('\n')}
}`;
    this.program = gl.createProgram();
    this.shaders = (
      [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
      ] as const
    ).map(([type, source]) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.program, shader);
      return shader;
    });
    /* The driver links in the background. Nobody asks for the result before the first interruption. */
    gl.linkProgram(this.program);
    this.empty = gl.createVertexArray();
  }

  private uniforms(): Record<string, WebGLUniformLocation | null> {
    if (this.places) return this.places;
    const { gl, program } = this;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(`Freezing is not possible: ${gl.getProgramInfoLog(program) ?? 'unknown reason'}`);
    const names = ['uVolA', 'uVolB', 'uMix', 'uMorphDir', 'uBridge', 'uFirst'];
    this.places = Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)]));
    return this.places;
  }

  private handle(texture: Texture): WebGLTexture {
    const found = (this.renderer.properties.get(texture) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!found) throw new Error('The volume is not on the graphics card');
    return found;
  }

  private framesOf(target: WebGL3DRenderTarget): WebGLFramebuffer[] {
    const known = this.frames.get(target);
    if (known) return known;
    const { gl, slices } = this;
    this.renderer.initRenderTarget(target);
    const texture = this.handle(target.texture);
    const made: WebGLFramebuffer[] = [];
    for (let z = 0; z < this.size; z += slices) {
      const frame = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      const buffers: number[] = [];
      for (let k = 0; k < slices; k++) {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + k, texture, 0, z + k);
        buffers.push(gl.COLOR_ATTACHMENT0 + k);
      }
      gl.drawBuffers(buffers);
      made.push(frame);
    }
    this.frames.set(target, made);
    return made;
  }

  /** Create what is needed ahead of time, so that the first interruption is as quick as every other one. */
  prepare(targets: readonly WebGL3DRenderTarget[]): void {
    for (const target of targets) this.framesOf(target);
    this.renderer.resetState();
  }

  /**
   * The driver finishes a program only when something is drawn with it, which takes more than a tenth of a second.
   * So one pixel is drawn while the page is still loading and the other programs are being compiled.
   */
  async rehearse(target: WebGL3DRenderTarget, source: Texture): Promise<void> {
    const { gl, program } = this;
    const status = gl.getExtension('KHR_parallel_shader_compile')?.COMPLETION_STATUS_KHR as
      number | undefined;
    const linked = (): boolean => status === undefined || Boolean(gl.getProgramParameter(program, status));
    for (let i = 0; i < 300 && !this.disposed && !linked(); i++)
      await new Promise((resolve) => setTimeout(resolve, 16));
    if (this.disposed || gl.isContextLost()) return;
    this.run(target, source, source, 0, { x: 0, y: 1, z: 0 }, 0, 1);
  }

  run(
    target: WebGL3DRenderTarget,
    a: Texture,
    b: Texture,
    mix: number,
    direction: { x: number; y: number; z: number },
    bridge: number,
    size = this.size,
  ): void {
    const { gl } = this;
    const places = this.uniforms();
    const frames = this.framesOf(target);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.empty);
    for (const flag of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST])
      gl.disable(flag);
    gl.colorMask(true, true, true, true);
    gl.viewport(0, 0, size, size);
    for (const [unit, texture, place] of [
      [0, a, places.uVolA],
      [1, b, places.uVolB],
    ] as const) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindSampler(unit, null);
      gl.bindTexture(gl.TEXTURE_3D, this.handle(texture));
      gl.uniform1i(place!, unit);
    }
    gl.uniform1f(places.uMix!, mix);
    gl.uniform3f(places.uMorphDir!, direction.x, direction.y, direction.z);
    gl.uniform1f(places.uBridge!, bridge);
    frames.forEach((frame, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.uniform1f(places.uFirst!, i * this.slices);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    /* three.js keeps its own notes about the state of WebGL. They are wrong now. */
    this.renderer.resetState();
  }

  dispose(): void {
    this.disposed = true;
    const { gl } = this;
    for (const frames of this.frames.values()) for (const frame of frames) gl.deleteFramebuffer(frame);
    this.frames.clear();
    for (const shader of this.shaders) gl.deleteShader(shader);
    gl.deleteProgram(this.program);
    gl.deleteVertexArray(this.empty);
  }
}
