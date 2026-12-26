import {
  AdditiveBlending,
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  type Texture,
} from 'three';
import { linear } from '@/stage/metal/studioUniforms';

/** Colour of the page inside the phone. Must equal the background in Roll.module.css. */
export const SCREEN = '#efeafb';

const ROUNDED = /* glsl */ `
float rounded(vec2 p, vec2 size, float r) {
  vec2 q = abs(p) - size * 0.5 + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
`;

const PRINT_VERTEX = /* glsl */ `
uniform vec2 uSize;
uniform float uCurl;
varying vec2 vP;
varying vec3 vNormalW;
varying vec3 vWorld;
void main() {
  vec3 p = vec3(position.xy * uSize, 0.0);
  /* A photo print bends around its long side. */
  float x = position.x * 2.0;
  p.z = uCurl * uSize.x * (x * x - 0.4);
  vec3 n = normalize(vec3(-4.0 * uCurl * x, 0.0, 1.0));
  vP = position.xy * uSize;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const PRINT_FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uSize;
uniform float uAspect;
uniform float uRadius;
uniform float uBorder;
uniform float uLoose;
uniform float uBlur;
varying vec2 vP;
varying vec3 vNormalW;
varying vec3 vWorld;
${ROUNDED}
void main() {
  float d = rounded(vP, uSize, uRadius);
  float soft = fwidth(d) + uBlur * 0.006;
  float alpha = 1.0 - smoothstep(-soft, 0.0, d);
  if (alpha < 0.004) discard;

  /* The picture fills its frame, cropped like "object-fit: cover". */
  vec2 inner = uSize - 2.0 * uBorder;
  float frame = inner.x / inner.y;
  vec2 crop = frame > uAspect ? vec2(1.0, uAspect / frame) : vec2(frame / uAspect, 1.0);
  vec3 picture = texture2D(uMap, clamp(vP / inner, -0.5, 0.5) * crop + 0.5, uBlur).rgb;
  float e = rounded(vP, inner, max(uRadius - uBorder, 0.0));
  float paper = uBorder > 0.0 ? smoothstep(-fwidth(e), 0.0, e) : 0.0;
  vec3 color = mix(picture, vec3(0.90, 0.88, 0.94), paper);

  /* Loose prints are lit by the room, pictures on the screen light themselves. */
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 v = normalize(cameraPosition - vWorld);
  float key = clamp(dot(n, normalize(vec3(-0.55, 0.62, 0.62))), 0.0, 1.0);
  float gloss = pow(clamp(dot(reflect(-v, n), normalize(vec3(-0.35, 0.62, 0.7))), 0.0, 1.0), 26.0);
  vec3 lit = color * (0.20 + 0.88 * key) + vec3(0.80, 0.74, 1.0) * gloss * 0.34;
  lit = gl_FrontFacing ? lit : vec3(0.52, 0.49, 0.58) * (0.25 + 0.8 * key);
  gl_FragColor = vec4(mix(color, lit, uLoose), alpha);
  #include <colorspace_fragment>
}
`;

export function createPrintMaterial(aspect: number): ShaderMaterial {
  return new ShaderMaterial({
    name: 'print',
    vertexShader: PRINT_VERTEX,
    fragmentShader: PRINT_FRAGMENT,
    transparent: true,
    side: 2,
    toneMapped: false,
    uniforms: {
      uMap: { value: null as Texture | null },
      uSize: { value: new Vector2(1, 1) },
      uAspect: { value: aspect },
      uRadius: { value: 0.03 },
      uBorder: { value: 0 },
      uCurl: { value: 0 },
      uLoose: { value: 1 },
      uBlur: { value: 0 },
    },
  });
}

const GLASS_FRAGMENT = /* glsl */ `
uniform vec2 uSize;
uniform vec2 uScreen;
uniform vec3 uGround;
uniform sampler2D uBar;
uniform float uBarShown;
uniform float uOn;
uniform float uInside;
varying vec2 vP;
varying vec3 vNormalW;
varying vec3 vWorld;
${ROUNDED}
void main() {
  float d = rounded(vP, uSize, 0.118);
  float w = fwidth(d);
  float alpha = 1.0 - smoothstep(-w, 0.0, d);
  if (alpha < 0.004) discard;

  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 r = reflect(-v, n);
  /* One tall soft window of light, seen in the glass while the phone is held at an angle. */
  float band = smoothstep(0.34, 0.10, abs(r.x * 0.9 + r.y * 0.42 + 0.46)) * smoothstep(-0.5, 0.5, r.y + 0.35);
  float fres = 0.05 + 0.95 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  vec3 glare = vec3(0.86, 0.80, 1.0) * (band * 0.16 + fres * 0.35) * (1.0 - uInside);

  float e = rounded(vP, uScreen, 0.098);
  float inside = 1.0 - smoothstep(-fwidth(e), 0.0, e);
  vec2 uv = vP / uScreen + 0.5;
  vec3 ink = vec3(0.0108, 0.0070, 0.0296);
  float bar = texture2D(uBar, uv).a * uBarShown;
  vec3 screen = mix(uGround, ink, bar) * uOn;
  /* The camera sits in the screen. */
  float hole = length(vP - vec2(0.0, uScreen.y * 0.5 - 0.045));
  screen = mix(vec3(0.004), screen, mix(smoothstep(0.015, 0.018, hole), 1.0, uInside));
  vec3 color = mix(vec3(0.006, 0.005, 0.010), screen, inside) + glare;
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}
`;

const GLASS_VERTEX = /* glsl */ `
uniform vec2 uSize;
varying vec2 vP;
varying vec3 vNormalW;
varying vec3 vWorld;
void main() {
  vP = position.xy * uSize;
  vec4 w = modelMatrix * vec4(vP, 0.0, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export function createGlassMaterial(size: Vector2, screen: Vector2): ShaderMaterial {
  return new ShaderMaterial({
    name: 'phone-glass',
    vertexShader: GLASS_VERTEX,
    fragmentShader: GLASS_FRAGMENT,
    transparent: true,
    toneMapped: false,
    uniforms: {
      uSize: { value: size },
      uScreen: { value: screen },
      uGround: { value: linear(SCREEN) },
      uBar: { value: null as Texture | null },
      uBarShown: { value: 1 },
      uOn: { value: 1 },
      uInside: { value: 0 },
    },
  });
}

/** What the lit screen does to the air around the phone. */
export function createHaloMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'phone-halo',
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uAmount;
      uniform vec3 uColor;
      float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 q = max(abs(vUv) - vec2(0.24, 0.42), 0.0);
        float d = clamp(1.0 - length(q / vec2(0.76, 0.58)), 0.0, 1.0);
        gl_FragColor = vec4(uColor * d * d * d * uAmount, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (grain(gl_FragCoord.xy) - 0.5) / 255.0 * step(0.001, d);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
    uniforms: { uAmount: { value: 0 }, uColor: { value: linear('#5b46a8') } },
  });
}

/** The gallery's own title bar, drawn with the site's typeface. */
export function drawBar(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1096;
  const g = canvas.getContext('2d')!;
  const family = getComputedStyle(document.body).fontFamily;
  g.fillStyle = '#000';
  g.font = `600 27px ${family}`;
  g.fillText('9:41', 46, 58);
  g.fillRect(430, 40, 34, 17);
  g.clearRect(433, 43, 9, 11);
  g.font = `600 62px ${family}`;
  g.letterSpacing = '-2px';
  g.fillText('Gallery', 34, 172);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  return texture;
}
