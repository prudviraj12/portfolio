import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';

const VERTEX = /* glsl */ `
attribute vec2 aSide;
attribute float aWhen;
uniform vec2 uFrom;
uniform vec2 uWindow;
uniform float uUnit;
uniform float uWidth;
varying float vAcross;
varying float vWhen;
varying float vY;
void main() {
  float reach = uWidth * 0.5 + 9.0;
  vec2 at = uFrom + position.xy + aSide * reach;
  vAcross = position.z * reach;
  vWhen = aWhen;
  vY = at.y;
  vec2 world = vec2(at.x - uWindow.x * 0.5, uWindow.y * 0.5 - at.y) * uUnit;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uWidth;
uniform float uHead;
uniform float uFade;
uniform float uFaint;
uniform float uGain;
uniform vec3 uInk;
uniform vec3 uGlow;
uniform vec2 uDusk;
varying float vAcross;
varying float vWhen;
varying float vY;
void main() {
  float behind = uHead - vWhen;
  float written = smoothstep(0.0, uFade, behind);
  float fresh = written * exp(-max(behind, 0.0) / (uFade * 34.0));
  float half_ = uWidth * 0.5 * (1.0 + 0.55 * fresh);
  float d = abs(vAcross);
  float core = 1.0 - smoothstep(half_ - 0.5, half_ + 0.7, d);
  /* Ink by day, light by night. */
  float night = smoothstep(uDusk.x - 0.5, uDusk.x + 0.5, vY) + 1.0 - smoothstep(uDusk.y - 0.5, uDusk.y + 0.5, vY);
  float a = core * mix(uFaint, 1.0, written) * uGain;
  float halo = exp(-d * d * 0.05) * (0.26 + 0.5 * fresh) * written * uGain;
  vec3 light = mix(uGlow, vec3(1.0), 0.35 + 0.4 * fresh);
  vec3 day = mix(uInk, uInk + 0.12, fresh) * a + uInk * halo * 0.30 * fresh;
  gl_FragColor = mix(vec4(day, a + halo * 0.30 * fresh), vec4(light * a + uGlow * halo, a), clamp(night, 0.0, 1.0));
}
`;

/**
 * A drawn line with an even width, wherever it goes. Its points stay where the page put them: scrolling only moves one
 * number, and so does writing it.
 */
export class Line {
  readonly uniforms = {
    uFrom: { value: new Vector2() },
    uWindow: { value: new Vector2(1, 1) },
    uUnit: { value: 1 },
    uWidth: { value: 2 },
    uHead: { value: 0 },
    /** Length of the soft end, in the units of `when`. */
    uFade: { value: 3 },
    uFaint: { value: 0 },
    uGain: { value: 1 },
    uInk: { value: new Vector3() },
    uGlow: { value: new Vector3() },
    /** Night begins below the first height and above the second, in CSS pixels. */
    uDusk: { value: new Vector2(1e5, -1e5) },
  };
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private built: readonly number[] | null = null;

  constructor(name: string, order: number, ink: [number, number, number], glow: [number, number, number]) {
    this.uniforms.uInk.value.set(...ink);
    this.uniforms.uGlow.value.set(...glow);
    const material = new ShaderMaterial({
      name: `line:${name}`,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: this.uniforms,
      side: DoubleSide,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
    this.mesh = new Mesh(new BufferGeometry(), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.build([0, 0, 1, 0], [0, 1]);
  }

  build(points: readonly number[], when: readonly number[]): void {
    if (points === this.built) return;
    this.built = points;
    const count = points.length / 2;
    const { geometry } = this.mesh;
    const kept = geometry.getAttribute('position') as BufferAttribute | undefined;
    if (!kept || kept.count < count * 2) {
      /* A little spare room, so that a desk that grows by a few rows does not need new buffers. */
      const room = Math.ceil(count * 1.25) * 2;
      geometry.dispose();
      const make = (size: number): BufferAttribute =>
        new BufferAttribute(new Float32Array(room * size), size).setUsage(DynamicDrawUsage);
      geometry.setAttribute('position', make(3));
      geometry.setAttribute('aSide', make(2));
      geometry.setAttribute('aWhen', make(1));
      const index = new Uint32Array((room / 2 - 1) * 6);
      for (let i = 0; i < room / 2 - 1; i++)
        index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
      geometry.setIndex(new BufferAttribute(index, 1));
    }
    const position = geometry.getAttribute('position') as BufferAttribute;
    const side = geometry.getAttribute('aSide') as BufferAttribute;
    const written = geometry.getAttribute('aWhen') as BufferAttribute;
    for (let i = 0; i < count; i++) {
      const a = Math.max(i - 1, 0) * 2;
      const b = Math.min(i + 1, count - 1) * 2;
      const dx = points[b]! - points[a]!;
      const dy = points[b + 1]! - points[a + 1]!;
      const length = Math.hypot(dx, dy) || 1;
      for (const [k, sign] of [
        [0, 1],
        [1, -1],
      ] as const) {
        position.setXYZ(i * 2 + k, points[i * 2]!, points[i * 2 + 1]!, sign);
        side.setXY(i * 2 + k, (-dy / length) * sign, (dx / length) * sign);
        written.setX(i * 2 + k, when[i]!);
      }
    }
    position.needsUpdate = side.needsUpdate = written.needsUpdate = true;
    geometry.setDrawRange(0, (count - 1) * 6);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    /* React mounts a scene twice in development. The second time it starts over. */
    this.built = null;
  }
}
