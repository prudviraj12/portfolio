import { Vector3, Vector4 } from 'three';
import { PROJECT_KEYS } from '@/stage/themes';

const COUNT = PROJECT_KEYS.length;

/** What the room has to know about the things that stand in it. Places are in the space of the backdrop's `p`. */
export interface RoomUniforms extends Record<string, { value: unknown }> {
  /** For every plate: place, half its size, and how much of it has arrived. */
  uPlate: { value: Vector4[] };
  /** For every plate: its light, as a CSS colour, and how far it is lit. */
  uHalo: { value: Vector4[] };
  /** Light of the chosen project. */
  uGlow: { value: Vector3 };
  /** The form of the chosen project: place, size and presence. */
  uForm: { value: Vector4 };
  /** Where the wall meets the floor. */
  uLine: { value: number };
}

export const createRoomUniforms = (): RoomUniforms => ({
  uPlate: { value: Array.from({ length: COUNT }, () => new Vector4(0, 0, 0.2, 0)) },
  uHalo: { value: Array.from({ length: COUNT }, () => new Vector4()) },
  uGlow: { value: new Vector3(0.66, 0.78, 0.98) },
  uForm: { value: new Vector4(0, 0, 0.3, 0) },
  uLine: { value: LINE_AT_REST },
});

const LINE_AT_REST = -0.76;

/** The wall is further away than the plates, so it passes more slowly, and comes to rest while the floor fills the view. */
export const lineAt = (scrolled: number): number =>
  LINE_AT_REST + 1.42 * (1 - Math.exp(-Math.max(scrolled, 0)));

/**
 * The room the cube was opened in: a wall of dark stone panels in front of which the plates float, and a polished floor.
 * Everything in it is lit by the plates themselves. The chosen one gives the room its colour, throws light on the
 * joints next to it, and is mirrored in the floor.
 */
export const ROOM = /* glsl */ `
uniform vec4 uPlate[${COUNT}];
uniform vec4 uHalo[${COUNT}];
uniform vec3 uGlow;
uniform vec4 uForm;
uniform float uLine;

float plateEdge(vec2 q, float h) {
  vec2 d = abs(q) - h * 0.84;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - h * 0.16;
}

vec3 backdrop(vec2 uv, vec2 p) {
  float climb = uLine + ${(-LINE_AT_REST).toFixed(2)};
  float below = uLine - p.y;
  float ground = smoothstep(-1.0, 1.0, below / uPixel);
  /* The floor shows the wall upside down, blurred more the further it is from it. */
  vec2 q = vec2(p.x, below > 0.0 ? uLine + below : p.y);
  float soft = 1.0 + max(below, 0.0) * 5.0;

  /* Panels of stone. The pointer shifts them a little, because the wall is far behind the plates. */
  vec2 w = q + vec2(uPointer.x * 0.028, uPointer.y * 0.020 - climb);
  vec2 size = vec2(0.92, 0.66);
  vec2 at = w / size + vec2(0.36, 0.18);
  vec2 cell = floor(at);
  vec2 inner = (0.5 - abs(at - cell - 0.5)) * size;
  float tone = hash21(cell + 4.0);
  float grain = clouds(w * vec2(2.6, 3.4) + tone * 9.0);
  float joint = smoothstep(0.0055 * soft, 0.0, min(inner.x, inner.y)) / soft;
  float lip = smoothstep(0.012, 0.004, inner.y) * step(0.5, at.y - cell.y) * (1.0 - joint);
  float stone = (0.80 + 0.22 * tone + 0.34 * (grain - 0.5)) * (1.0 - 0.72 * joint);

  /* Daylight that is almost gone, from the upper left, and the light in the visitor's hand. */
  float key = pool(q, vec2(-0.15 * uAspect, 1.25), vec2(1.7, 1.25));
  float hand = pool(p, uPointer, vec2(0.50, 0.50));
  vec3 light = vec3(0.034, 0.035, 0.039) + vec3(0.070, 0.073, 0.082) * key + vec3(0.040, 0.042, 0.048) * hand;

  float covered = 1.0;
  for (int i = int(min(uTime, 0.0)); i < ${COUNT}; i++) {
    vec4 plate = uPlate[i];
    vec4 halo = uHalo[i];
    vec2 d = q - plate.xy;
    float edge = plateEdge(d, plate.z);
    /* The shadow falls to the lower right, and further from a plate that has come forward. */
    float reach = plate.z * mix(0.22, 0.42, halo.a);
    float shadow = plateEdge(d - vec2(0.42, -0.95) * reach, plate.z);
    covered *= 1.0 - plate.w * 0.62 * smoothstep(reach * 1.5 * soft, -reach, shadow);
    /* Light leaves behind the plate on all sides and runs along the wall. */
    float out_ = max(edge, 0.0) / soft;
    light += halo.rgb * plate.w * exp(-out_ * mix(26.0, 9.0, halo.a)) * mix(0.05, 0.56, halo.a);
    light += halo.rgb * plate.w * halo.a * exp(-dot(d, d) * 1.5) * 0.15;
    /* In the floor the plates themselves can be seen as well. */
    light += (vec3(0.10) + halo.rgb * halo.a * 0.55) * plate.w * step(0.0, below)
           * smoothstep(0.03 * soft, -0.03 * soft, edge);
  }
  /* Away from the plates the form carries the light. */
  vec2 toForm = (q - uForm.xy) / max(uForm.z, 0.05);
  light += uGlow * uForm.w * (0.20 * exp(-dot(toForm, toForm) * 0.42) + 0.05 * exp(-dot(toForm, toForm) * 0.10));

  vec3 col = light * covered * stone;
  col += light * lip * covered * 0.35;

  /* Polished floor: it keeps a share of what it mirrors, and its own joints run towards the visitor. */
  float away = 0.30 / (max(below, 0.0) + 0.055);
  vec2 f = vec2((p.x + uPointer.x * 0.03) * away * 0.62, away * 1.5 + climb * 1.8);
  vec2 g = (0.5 - abs(fract(f + vec2(0.5, 0.0)) - 0.5));
  float width = 0.0045 * away + 0.004;
  float seams = max(smoothstep(width, 0.0, g.x), smoothstep(width * 1.8 * away, 0.0, g.y) * 0.7);
  float worn = clouds(f * vec2(2.2, 1.4));
  vec3 mirrored = col * (0.62 * exp(-max(below, 0.0) * 1.05)) * (0.72 + 0.5 * worn);
  vec3 floor_ = vec3(0.016, 0.0165, 0.018) + uGlow * 0.020 * exp(-max(below, 0.0) * 1.3) + mirrored;
  floor_ *= 1.0 - 0.45 * seams;
  col = mix(col, floor_, ground);

  /* A line of light where they meet, strongest under the chosen plate. */
  float near = exp(-pow((p.x - uForm.x) * 0.95, 2.0));
  col += uGlow * (0.05 + 0.30 * near) * uForm.w * exp(-abs(below) * mix(95.0, 34.0, ground)) * (1.0 - 0.6 * joint);

  /* The corners stay dark, so the view ends before the window does. */
  float corner = dot((uv - 0.5) * vec2(1.0, 0.8), (uv - 0.5) * vec2(1.0, 0.8));
  return col * (1.0 - 1.15 * corner);
}
`;
