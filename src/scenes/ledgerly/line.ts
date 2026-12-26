import { AdditiveBlending, Mesh, PlaneGeometry, ShaderMaterial, Vector4 } from 'three';
import { room } from './hall';

/** Most steps a line can have. */
export const STEPS = 16;

const VERTEX = /* glsl */ `
uniform vec2 uWindow;
uniform vec4 uArea;   /* left, top, right, bottom in CSS pixels */
uniform float uDepth;
varying vec2 vPx;
void main() {
  vPx = mix(uArea.xy, uArea.zw, position.xy + 0.5);
  gl_Position = vec4(vPx.x / uWindow.x * 2.0 - 1.0, 1.0 - vPx.y / uWindow.y * 2.0, uDepth, 1.0);
}
`;
const FRAGMENT = /* glsl */ `
uniform vec4 uSteps[${STEPS}];  /* from, to, height, 1 when this step exists */
uniform vec4 uPen;              /* drawn up to here, dashed from here, a spark that runs along, strength */
varying vec2 vPx;
void main() {
  float d = 1e4;
  float before = -1e4;
  for (int i = 0; i < ${STEPS}; i++) {
    vec4 s = uSteps[i];
    if (s.w > 0.5) {
      vec2 flat_ = vec2(max(max(s.x - vPx.x, vPx.x - s.y), 0.0), vPx.y - s.z);
      d = min(d, length(flat_));
      if (before > -1e3) {
        float low = min(before, s.z), high = max(before, s.z);
        vec2 riser = vec2(vPx.x - s.x, max(max(low - vPx.y, vPx.y - high), 0.0));
        d = min(d, length(riser));
      }
      before = s.z;
    }
  }
  float drawn = smoothstep(uPen.x, uPen.x - 26.0, vPx.x);
  float dash = mix(1.0, step(0.42, fract(vPx.x / 17.0)), step(uPen.y, vPx.x));
  float spark = exp(-pow((vPx.x - uPen.z) / 90.0, 2.0));
  float tip = exp(-pow((vPx.x - uPen.x + 18.0) / 26.0, 2.0));
  float core = smoothstep(1.9, 0.7, d) * dash;
  float halo = exp(-d / 9.0) * 0.20 + exp(-d / 34.0) * 0.075;
  vec3 color = vec3(0.30, 0.86, 0.60) * core * (0.62 + 0.55 * spark + 0.5 * tip) + vec3(0.10, 0.52, 0.32) * halo * (0.7 + 1.2 * spark + tip);
  gl_FragColor = vec4(color * drawn * uPen.w, 1.0);
}
`;

/** The stepped line of a chart, drawn across the tops of piles. It grows with scrolling and a spark runs along it. */
export function createLine(name: string, order: number, depth: boolean) {
  const uniforms = {
    uWindow: room.uWindow,
    uArea: { value: new Vector4() },
    uDepth: { value: 0.99 },
    uSteps: { value: Array.from({ length: STEPS }, () => new Vector4()) },
    uPen: { value: new Vector4() },
  };
  const mesh = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      name,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      transparent: true,
      blending: AdditiveBlending,
      depthTest: depth,
      depthWrite: false,
      toneMapped: false,
      side: 2,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return {
    mesh,
    uniforms,
    /** Set all steps at once, in CSS pixels, and fit the canvas of the line around them. */
    draw(steps: readonly (readonly [from: number, to: number, y: number])[]): void {
      let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
      uniforms.uSteps.value.forEach((step, i) => {
        const next = steps[i];
        if (!next) return void step.set(0, 0, 0, 0);
        step.set(next[0], next[1], next[2], 1);
        left = Math.min(left, next[0]);
        right = Math.max(right, next[1]);
        top = Math.min(top, next[2]);
        bottom = Math.max(bottom, next[2]);
      });
      uniforms.uArea.value.set(left - 40, top - 110, right + 40, bottom + 110);
    },
  };
}
