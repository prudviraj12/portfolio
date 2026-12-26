import {
  AddEquation,
  CustomBlending,
  DoubleSide,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector4,
} from 'three';

/** What a bead looks like. Each kind has its own form, so colour is never the only difference. */
export const BEAD = { porcelain: 0, stop: 1, clear: 2, unclear: 3 } as const;

const VERTEX = /* glsl */ `
uniform vec4 uBox;
uniform vec2 uWindow;
uniform float uUnit;
varying vec2 vAt;
void main() {
  vAt = uBox.xy + (position.xy + 0.5) * uBox.zw;
  gl_Position = projectionMatrix * viewMatrix * vec4((vAt.x - uWindow.x * 0.5) * uUnit, (uWindow.y * 0.5 - vAt.y) * uUnit, 0.0, 1.0);
}
`;

const fragment = (count: number) => /* glsl */ `
uniform vec4 uBead[${count}];
uniform vec2 uLook[${count}];
varying vec2 vAt;
const vec3 BLUE = vec3(0.110, 0.350, 0.985);
void main() {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < ${count}; i++) {
    vec4 bead = uBead[i];
    float gain = uLook[i].y;
    vec2 d = vAt - bead.xy;
    float r = bead.z;
    float far = length(d);
    if (gain < 0.003 || far > r * 2.6 + 2.0) continue;
    /* Light comes from the upper left, so the soft shadow lies to the lower right. */
    vec2 s = (d - vec2(r * 0.22, r * 0.5)) / r;
    float shadow = 0.30 * exp(-dot(s, s) * 1.25) * gain;
    sum = vec4(vec3(0.05, 0.12, 0.27) * shadow, shadow) + sum * (1.0 - shadow);
    float body = 1.0 - smoothstep(r - 0.6, r + 0.6, far);
    vec2 n = vec2(d.x, -d.y) / r;
    float z = sqrt(max(1.0 - dot(n, n), 0.0));
    float light = clamp(dot(vec3(n, z), normalize(vec3(-0.45, 0.72, 0.62))), 0.0, 1.0);
    float shine = pow(clamp(dot(vec3(n, z), normalize(vec3(-0.30, 0.52, 0.86))), 0.0, 1.0), 46.0);
    float rim = 1.0 - z;
    vec3 white = mix(vec3(0.70, 0.78, 0.90), vec3(1.0), 0.25 + 0.75 * light) + shine * 0.2;
    float kind = uLook[i].x;
    float ring = 1.0 - smoothstep(1.0, 1.9, abs(far - r + 1.3));
    vec3 col = mix(white, BLUE, ring);
    if (kind > 0.5) col = mix(white, vec3(0.055, 0.095, 0.180), ring);
    if (kind > 1.5) col = BLUE * (0.55 + 0.55 * light) + vec3(0.75) * shine + vec3(0.10, 0.16, 0.24) * rim;
    if (kind > 2.5) col = mix(white, vec3(0.055, 0.095, 0.180), 1.0 - smoothstep(1.6, 2.6, abs(far - r + 1.7)));
    sum = mix(sum, vec4(col, 1.0), body * gain);
  }
  gl_FragColor = sum;
}
`;

/** Glazed beads on a line, all in one drawing. Places are CSS pixels in the window. */
export class Beads {
  readonly uniforms;
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor(name: string, order: number, count: number) {
    this.uniforms = {
      uBox: { value: new Vector4() },
      uWindow: { value: new Vector2(1, 1) },
      uUnit: { value: 1 },
      /** x, y, radius. */
      uBead: { value: Array.from({ length: count }, () => new Vector4()) },
      /** Kind and opacity. */
      uLook: { value: Array.from({ length: count }, () => new Vector2()) },
    };
    this.mesh = new Mesh(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({
        name: `beads:${name}`,
        vertexShader: VERTEX,
        fragmentShader: fragment(count),
        uniforms: this.uniforms,
        side: DoubleSide,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  set(i: number, x: number, y: number, radius: number, kind: number, opacity: number): void {
    this.uniforms.uBead.value[i]!.set(x, y, radius, 0);
    this.uniforms.uLook.value[i]!.set(kind, opacity);
  }

  /** Draw only where beads are. */
  frame(): void {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    this.uniforms.uBead.value.forEach(({ x, y, z }, i) => {
      if (this.uniforms.uLook.value[i]!.y < 0.003) return;
      left = Math.min(left, x - z * 2.6);
      right = Math.max(right, x + z * 2.6);
      top = Math.min(top, y - z * 2.6);
      bottom = Math.max(bottom, y + z * 2.6);
    });
    this.mesh.visible = right > left && bottom > 0 && top < this.uniforms.uWindow.value.y;
    this.uniforms.uBox.value.set(left, top, right - left, bottom - top);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
