import { SDF_HELPERS } from './sdf';
import { STUDIO_UNIFORMS } from './studio';
import { FIELD_GLSL } from './metal';

/** The pool of light under the subject, with a soft shadow and a blurred reflection of the metal. */
export const GROUND_VERTEX = /* glsl */ `
out vec3 vWorld;
out vec2 vPlane;
void main() {
  vPlane = position.xy;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const GROUND_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec3 vWorld;
in vec2 vPlane;
layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor

uniform mat4 uWorldToMetal;
uniform float uMetalScale;
uniform float uGround;
uniform int uGroundSteps;

${SDF_HELPERS}
${STUDIO_UNIFORMS}
${FIELD_GLSL}

float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float inside(vec3 p) { vec3 a = abs(p); return step(max(a.x, max(a.y, a.z)), EXT); }

void main() {
  float r = length(vPlane * vec2(1.0, 1.18));
  float pool = exp(-r * r * 3.4) * smoothstep(1.0, 0.55, r);
  if (pool < 0.002) discard;

  /* Wide area light overhead: march up and keep the narrowest gap. */
  vec3 up = normalize(vec3(-0.12, 1.0, 0.18));
  float shade = 1.0;
  float t = 0.10 * uMetalScale;
  for (int i = 0; i < 24; i++) {
    if (i >= uGroundSteps) break;
    vec3 q = (uWorldToMetal * vec4(vWorld + up * t, 1.0)).xyz;
    float h = inside(q) > 0.5 ? fieldFast(q) * uMetalScale : 0.35 * uMetalScale;
    shade = min(shade, 0.5 + 0.5 * h / (0.30 * t + 0.02));
    if (shade < 0.0) break;
    t += clamp(h, 0.06 * uMetalScale, 0.30 * uMetalScale);
  }
  shade = sat(shade);
  shade = shade * shade * (3.0 - 2.0 * shade);

  /* Mirror direction, treated as a widening cone so that it reads as a satin floor. */
  vec3 view = normalize(vWorld - cameraPosition);
  vec3 mir = vec3(view.x, -view.y, view.z);
  float gap = 1.0;
  float s = 0.05 * uMetalScale;
  for (int i = 0; i < 24; i++) {
    if (i >= uGroundSteps) break;
    vec3 q = (uWorldToMetal * vec4(vWorld + mir * s, 1.0)).xyz;
    float h = inside(q) > 0.5 ? fieldFast(q) * uMetalScale : 0.30 * uMetalScale;
    gap = min(gap, h / (0.16 * s + 0.01));
    if (gap < -1.0) break;
    s += clamp(h, 0.06 * uMetalScale, 0.30 * uMetalScale);
  }
  float seen = smoothstep(1.0, -0.6, gap) * exp(-s * 0.55 / uMetalScale);

  vec3 light = vec3(0.036, 0.037, 0.040) + uKey * 0.020 * uKeyGain;
  vec3 col = light * pool * mix(0.10, 1.0, shade);
  col += seen * pool * (vec3(0.040) + uKey * 0.028 * uKeyGain);
  gl_FragColor = vec4(col * uGround, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hash12(gl_FragCoord.xy) - 0.5) / 255.0 * step(0.004, pool);
  gl_FragColor = vec4(max(gl_FragColor.rgb, 0.0), 0.0);
}
`;
