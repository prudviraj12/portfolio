import { DoubleSide, FrontSide, ShaderMaterial, Vector2, Vector3, type Texture } from 'three';
import { STUDIO_FUNCTION, STUDIO_UNIFORMS } from '../metal/glsl/studio';
import { linear, studioUniforms } from '../metal/studioUniforms';

export interface ChromeOptions {
  /** Colour of the metal. */
  tint?: string;
  /** 0 is a mirror, 0.3 is satin. */
  rough?: number;
  /** Width of the brushed streak, 0 for polished metal. Brushed along local x. */
  brushed?: number;
  /** Bends the normals of flat faces so they pick up a gradient instead of one flat tone. */
  dome?: number;
  /** Signed distance mask (see textures/signedMask). Inside is etched and takes `glow`. */
  mask?: Texture | null;
  glow?: string;
  doubleSide?: boolean;
  transparent?: boolean;
}

const VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec3 vLocal;
varying vec3 vLocalNormal;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  vLocal = position;
  vLocalNormal = normal;
  vec4 w = modelMatrix * p;
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  vTangentW = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec3 vLocal;
varying vec3 vLocalNormal;
uniform vec3 uTint;
uniform float uRough;
uniform float uBrushed;
uniform float uDome;
uniform float uOpacity;
uniform float uDim;
uniform vec3 uGlow;
uniform float uGlowAmount;
uniform float uMaskAmount;
uniform vec2 uMaskScale;
uniform float uShade;
uniform sampler2D uMask;
float sat(float x) { return clamp(x, 0.0, 1.0); }
${STUDIO_UNIFORMS}
${STUDIO_FUNCTION}

float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 n = normalize(vNormalW);
  vec3 t = normalize(vTangentW);
  float facing = gl_FrontFacing ? 1.0 : -1.0;
  n *= facing;

  /* 1 on the broad faces, 0 on bevels and sides. */
  float flat_ = smoothstep(0.90, 0.985, abs(vLocalNormal.z));
  vec3 b = normalize(cross(n, t));
  n = normalize(n + flat_ * uDome * (t * vLocal.x + b * vLocal.y * sign(vLocalNormal.z)));

  float etched = 0.0;
  if (uMaskAmount > 0.0 && vLocalNormal.z > 0.5) {
    vec2 uv = vLocal.xy * uMaskScale + 0.5;
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
      float d = texture2D(uMask, uv).r;
      float w = max(fwidth(d), 0.012);
      etched = smoothstep(0.5 - w, 0.5 + w, d) * uMaskAmount;
      vec2 g = vec2(dFdx(d), dFdy(d));
      vec2 e = vec2(1.0 / 192.0, 0.0);
      vec2 slope = vec2(texture2D(uMask, uv + e.xy).r - texture2D(uMask, uv - e.xy).r,
                        texture2D(uMask, uv + e.yx).r - texture2D(uMask, uv - e.yx).r);
      float edge = (1.0 - smoothstep(0.02, 0.13, abs(d - 0.52))) * uMaskAmount;
      n = normalize(n + (t * slope.x + b * slope.y) * edge * 7.0);
    }
  }

  vec3 r = reflect(-v, n);
  float nv = sat(dot(n, v));
  float footprint = min(length(fwidth(r)), 1.2);
  float rough = uRough + footprint * 0.11 + pow(1.0 - nv, 4.0) * 0.08;

  /*
   * Brushed faces: fine horizontal grain spreads each reflection sideways into a long soft streak.
   * One loop for both finishes, starting at a zero the compiler cannot see, so the studio is compiled once.
   */
  float brushed = uBrushed * flat_ * (1.0 - etched);
  bool grained = brushed > 0.001;
  float grain = grained ? (hash21(vec2(floor(vLocal.y * 420.0), 3.0)) - 0.5) * 0.030 : 0.0;
  float blur = rough + (grained ? 0.10 : etched * 0.22);
  int taps = grained ? 7 : 1;
  vec3 light = vec3(0.0);
  float total = 0.0;
  for (int i = int(min(uDim, 0.0)); i < taps; i++) {
    float k = grained ? float(i - 3) / 3.0 : 0.0;
    float weight = 1.0 - 0.72 * k * k;
    light += studio(reflect(-v, normalize(n + t * k * brushed + b * grain)), blur) * weight;
    total += weight;
  }
  light /= total;

  float fres = pow(1.0 - nv, 5.0);
  vec3 col = light * mix(uTint, vec3(1.0), fres);
  col += (0.010 + 0.016 * sat(n.y * 0.5 + 0.5)) * uTint;

  /* The etched mark is satin, tinted by the project's own light. */
  vec3 mark = uGlow * (0.055 + uGlowAmount * 0.95) + light * uGlow * 0.9;
  col = mix(col, mark, etched * 0.86);

  /* Contact shade under an object floating just above the face. */
  float shadow = exp(-dot(vLocal.xy, vLocal.xy) * 3.4) * uShade * flat_;
  col *= 1.0 - shadow * 0.72;
  col += uKey * shadow * 0.045;
  col *= uDim;

  gl_FragColor = vec4(col, uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hash21(gl_FragCoord.xy) - 0.5) / 255.0;
}
`;

/** Chrome or brushed metal for ordinary meshes, lit by the same studio as the liquid metal. */
export function createChromeMaterial(options: ChromeOptions = {}): ShaderMaterial {
  return new ShaderMaterial({
    name: 'chrome',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: options.doubleSide ? DoubleSide : FrontSide,
    transparent: options.transparent ?? false,
    uniforms: {
      ...studioUniforms,
      uTint: { value: linear(options.tint ?? '#EDEEF1') },
      uRough: { value: options.rough ?? 0.035 },
      uBrushed: { value: options.brushed ?? 0 },
      uDome: { value: options.dome ?? 0 },
      uOpacity: { value: 1 },
      uDim: { value: 1 },
      uGlow: { value: options.glow ? linear(options.glow) : new Vector3(1, 1, 1) },
      uGlowAmount: { value: 0 },
      uMask: { value: options.mask ?? null },
      uMaskAmount: { value: options.mask ? 1 : 0 },
      uMaskScale: { value: new Vector2(1, 1) },
      uShade: { value: 0 },
    },
  });
}
