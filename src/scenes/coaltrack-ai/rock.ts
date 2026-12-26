import { Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, Vector4, type DataTexture } from 'three';
import { DEEPEST, SHAFT, TUNNEL } from '@/features/projects/coaltrack-ai/mine';
import { NOISE, QUIET, QUIETS } from './noise';

export const AREAS = 7;

/**
 * The cross-section, computed for every pixel. Units are metres, y is depth. The rock is lit by one lamp that hangs
 * in front of it, tunnels are cut into it and lie in the shadow of their own edges.
 */
const FRAGMENT = /* glsl */ `
uniform vec2 uWindow;
uniform float uRatio;
uniform vec3 uView;          /* x and y of the middle, pixels per metre */
uniform vec4 uLevel[4];      /* from, to, depth */
uniform vec3 uLamp;          /* place in the window and radius, pixels */
uniform float uPower;
uniform vec4 uBeam;          /* where the helmet's lamp is, its size, and how visible the beam is */
uniform vec4 uZone[${AREAS}];     /* x, depth, heat, selected */
uniform vec3 uTone[${AREAS}];     /* light of the lamps near that sensor */
uniform float uDusty[${AREAS}];
uniform float uTime;
uniform float uCage;
uniform float uFade;
uniform float uWall;         /* 1: only rock, for the opening */
uniform float uFine;
uniform float uSteel;        /* the shaft that passes close to the eye during the ride */
uniform float uInside;       /* 1: the tunnels are open and show what is behind this picture */
${NOISE}
${QUIET}
const mat2 TURN = mat2(1.6, 1.2, -1.2, 1.6);
float fbm3(vec2 p) { float v = 0.5 * noise(p); p = TURN * p; v += 0.25 * noise(p); p = TURN * p; return v + 0.125 * noise(p); }
float box(vec2 p, vec2 h) { vec2 d = abs(p) - h; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float segment(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * sat(dot(q, d) / dot(d, d))); }

/* Everything that has been dug out. Negative inside. */
float tunnel(vec2 m, vec4 l) { return box(m - vec2((l.x + l.y) * 0.5, l.z), vec2((l.y - l.x) * 0.5 - 2.0, ${TUNNEL.toFixed(1)} - 2.0)) - 2.0; }
float dug(vec2 m) {
  float d = min(min(tunnel(m, uLevel[0]), tunnel(m, uLevel[1])), min(tunnel(m, uLevel[2]), tunnel(m, uLevel[3])));
  d = min(d, box(m - vec2(${SHAFT.toFixed(1)}, ${((DEEPEST - 6) / 2).toFixed(1)}), vec2(6.6, ${((DEEPEST + 6) / 2).toFixed(1)})));
  return d + (noise(m * 0.42) - 0.5) * 1.7 + (noise(m * 1.7) - 0.5) * 0.5;
}
/* Beds of rock, folded a little and dipping to the east. */
float bed(vec2 m) { return m.y - m.x * 0.045 + 7.0 * (noise(m * 0.017 + 3.0) - 0.5) + 2.2 * noise(vec2(m.x * 0.06, m.y * 0.02)); }
float relief(vec2 m, float y) {
  float layers = noise(vec2(m.x * 0.05, y * 0.75)) * 0.9 + noise(vec2(m.x * 0.11, y * 2.1)) * 0.5;
  float lumps = fbm3(m * 0.34) * 2.2;
  /* Joints: long, nearly straight, and open only here and there. */
  vec2 j = mat2(0.94, 0.34, -0.34, 0.94) * m;
  float joint = abs(noise(j * vec2(0.035, 0.42) + 9.0) - 0.5);
  float crack = (1.0 - smoothstep(0.0, 0.045, joint)) * smoothstep(0.46, 0.66, noise(m * 0.085 + 21.0));
  return layers + lumps - crack * 0.55 + uFine * noise(m * 3.1) * 0.22;
}
float coalAt(float y) { return smoothstep(0.7, 0.0, abs(y - 78.0) - 2.2) + smoothstep(0.8, 0.0, abs(y - 138.0) - 5.2); }

void main() {
  vec2 px = vec2(gl_FragCoord.x, uWindow.y * uRatio - gl_FragCoord.y) / uRatio;
  vec2 m = (px - uWindow * 0.5) / uView.z + uView.xy;
  float texel = 1.0 / uView.z;

  /* The lamp hangs in front of the drawing. */
  vec2 toLamp = (uLamp.xy - px) * texel;
  float radius = uLamp.z * texel, far = length(toLamp), high = radius * 0.62;
  float q = far / radius;
  float spot = (exp(-q * q * 2.1) + 0.16 * exp(-q * 1.7)) * uPower;
  vec3 L = normalize(vec3(toLamp, high));
  vec3 lampTone = vec3(1.0, 0.71, 0.36);

  float ground = (noise(vec2(m.x * 0.05, 2.0)) - 0.5) * 3.0 + (noise(vec2(m.x * 0.4, 5.0)) - 0.5) * 0.7;
  float below = m.y - ground;
  vec3 color;
  float opened = 0.0;

  if (below < 0.0 && uWall < 0.5) {
    /* Night above ground, and the steel frame over the shaft. */
    color = mix(vec3(0.020, 0.021, 0.028), vec3(0.006, 0.007, 0.011), sat(-m.y / 60.0));
    color += vec3(0.034, 0.020, 0.009) * exp(below * 0.12);
    /* Two ridges, the nearer one with the few lights of a pit village. They move less than the ground in front. */
    float far_ = 13.0 + 9.0 * noise(vec2(m.x * 0.022 + 2.0, 1.0)) + 1.6 * noise(vec2(m.x * 0.2, 4.0));
    float near_ = 3.5 + 8.0 * noise(vec2(m.x * 0.034 + 9.0, 7.0)) + 1.2 * noise(vec2(m.x * 0.31, 2.0));
    color = mix(color, vec3(0.0135, 0.0125, 0.0150), smoothstep(0.35, -0.35, -m.y - far_));
    color = mix(color, vec3(0.0060, 0.0055, 0.0062), smoothstep(0.25, -0.25, -m.y - near_));
    vec2 house = vec2(m.x / 5.5, -m.y - near_ * 0.42);
    float home = floor(house.x);
    vec2 at_ = vec2((fract(house.x) - 0.2 - 0.6 * h21(vec2(home, 3.0))) * 5.5, house.y - 1.3 * h21(vec2(home, 5.0)));
    float lights = step(0.62, h21(vec2(home, 9.0)));
    color += vec3(1.0, 0.56, 0.22) * lights * (0.55 * smoothstep(0.24, 0.10, length(at_)) + 0.030 / (0.35 + dot(at_, at_)));
    vec2 f = m - vec2(${SHAFT.toFixed(1)}, 0.0);
    float side = abs(f.x);
    float lean = 12.0 * sat(-m.y / 36.0);
    float leg = abs(side - (15.0 - lean)) - 0.55;
    float cell = fract(-m.y / 7.2);
    float brace = abs(side - (15.0 - lean) * abs(cell * 2.0 - 1.0)) - 0.24;
    float rung = abs(fract(-m.y / 7.2) - 0.5) * 7.2 - 0.0;
    rung = side < 15.0 - lean ? abs(rung - 3.6) - 0.28 : 9.0;
    float steel = min(leg, min(brace, rung));
    if (m.y < -36.0) steel = 9.0;
    steel = min(steel, box(m - vec2(${SHAFT.toFixed(1)}, -36.6), vec2(4.6, 0.8)));
    float wheel = abs(length(m - vec2(${SHAFT.toFixed(1)}, -40.6)) - 3.1) - 0.32;
    float spoke = max(min(abs(f.x), abs(m.y + 40.6)) - 0.14, length(m - vec2(${SHAFT.toFixed(1)}, -40.6)) - 3.0);
    steel = min(steel, min(wheel, spoke));
    float metal = smoothstep(texel, -texel, steel);
    vec3 paint = vec3(0.30, 0.275, 0.24) * (0.75 + 0.4 * noise(m * 1.4));
    color = mix(color, paint * (0.10 + 1.5 * spot * lampTone), metal);
    float rope = smoothstep(texel, 0.0, abs(f.x) - 0.10) * step(-40.0, m.y);
    color = mix(color, vec3(0.35, 0.33, 0.30) * (0.12 + spot * lampTone), rope * 0.9);
    /* A lamp under the platform, so that the tower can be seen from the village. */
    vec2 top = m - vec2(${SHAFT.toFixed(1)}, -34.6);
    color += vec3(1.0, 0.60, 0.24) * (0.9 * smoothstep(0.55, 0.30, length(top)) + 0.16 / (0.9 + dot(top, top) * 0.55) + metal * 0.9 / (6.0 + dot(top, top)));
  } else {
    float d = uWall > 0.5 ? 9.0 : dug(m);
    float y = bed(m);
    float coal = coalAt(y);

    /* Colours of the beds, from the soil down. */
    vec3 stone = mix(vec3(0.145, 0.088, 0.050), vec3(0.330, 0.235, 0.145), smoothstep(5.0, 12.0, y));
    stone = mix(stone, vec3(0.225, 0.200, 0.180), smoothstep(40.0, 52.0, y));
    stone = mix(stone, vec3(0.260, 0.185, 0.120), smoothstep(88.0, 96.0, y));
    stone = mix(stone, vec3(0.165, 0.158, 0.160), smoothstep(150.0, 164.0, y));
    stone *= 0.70 + 0.62 * noise(vec2(m.x * 0.03, y * 0.62));
    stone *= 0.82 + 0.36 * fbm3(m * 0.9);

    /* Relief is only worth computing where the lamp can show it. That is a small part of the window. */
    float shown = smoothstep(0.016, 0.045, spot);
    vec2 slope = vec2(0.0);
    if (shown > 0.0) {
      float e = 0.42;
      float h0 = relief(m, y);
      slope = shown * vec2(relief(m + vec2(e, 0.0), y) - h0, relief(m + vec2(0.0, e), y + e) - h0) / e;
    }

    if (d > 0.0) {
      /* The cut face. */
      vec3 n = normalize(vec3(-slope * 0.62, 1.0));
      if (coal > 0.01) {
        /* Coal breaks into flat facets, each with its own angle. */
        vec2 facet = h22(floor(m * 1.15 + 1.4 * noise(m * 0.8))) - 0.5;
        n = normalize(mix(n, normalize(vec3(facet * 1.5 - slope * 0.25, 1.0)), coal));
        stone = mix(stone, vec3(0.022, 0.022, 0.025), coal);
      }
      /* The rock is chipped where it was cut. */
      float lip = smoothstep(1.7, 0.0, d);
      if (lip > 0.0 && shown > 0.0) {
        float g = 0.35;
        vec2 away = vec2(dug(m + vec2(g, 0.0)) - d, dug(m + vec2(0.0, g)) - d) / g;
        n = normalize(n - vec3(away * lip * 1.25, 0.0));
      }
      float key = sat(dot(n, L));
      float shine = pow(sat(dot(reflect(vec3(0.0, 0.0, -1.0), n), L)), coal > 0.4 ? 22.0 : 14.0);
      float wet = smoothstep(0.52, 0.72, noise(vec2(m.x * 0.16, m.y * 0.035) + 4.0));
      color = stone * (0.030 + key * spot * 2.5 * lampTone);
      color += lampTone * shine * spot * mix(0.10 + 0.42 * wet, 1.15, coal);
      color += stone * vec3(0.10, 0.12, 0.16) * 0.10 * sat(n.y * -0.6 + 0.5);
    } else {
      /* Inside. The back wall lies deeper, so the edge towards the lamp throws a shadow on it. */
      float deep = 5.5;
      vec2 seen = m + toLamp * deep / (high + deep);
      float open = shown > 0.0 ? smoothstep(0.7, -1.3, dug(seen)) : 1.0;
      vec3 back = stone * 0.62 * (0.7 + 0.5 * fbm3(m * 0.5 + 8.0));
      float hollow = smoothstep(0.0, -4.5, d);
      vec3 light = spot * open * 1.55 * lampTone;
      color = back * (0.016 + light * sat(0.55 + 0.45 * dot(normalize(vec3(-slope * 0.5, 1.0)), L)));
      color *= mix(0.42, 1.0, hollow);

      bool inShaft = abs(m.x - ${SHAFT.toFixed(1)}) < 7.6;
      vec4 l = uLevel[0];
      float best = abs(m.y - l.z);
      for (int i = 1; i < 4; i++) { float a = abs(m.y - uLevel[i].z); if (a < best) { best = a; l = uLevel[i]; } }
      bool inTunnel = best < ${(TUNNEL + 0.6).toFixed(1)} && m.x > l.x - 0.6 && m.x < l.y + 0.6 && !(inShaft && best > 7.0);
      float ly = m.y - l.z;
      vec3 lit = vec3(0.035) + light * 1.15;

      if (inTunnel) {
        /* Timber: a post every eleven metres and a beam across the roof. */
        float at = m.x - l.x - 8.0;
        float post = mod(at + 5.5, 11.0) - 5.5;
        float upright = abs(post) - 0.62;
        float beam_ = abs(ly + 5.35) - 0.62;
        float brace = max(abs(abs(post) - (ly + 5.4) * -1.0 - 3.1) - 0.36, abs(ly + 3.9) - 1.3);
        bool clear_ = abs(m.x - ${SHAFT.toFixed(1)}) > 8.5;
        float wood = clear_ ? min(min(upright, beam_), brace) : 9.0;
        if (wood < 0.0 && ly < 6.0) {
          bool stands = upright < 0.0 && beam_ > 0.0;
          float grain = stands ? noise(vec2(m.x * 9.0, m.y * 0.7)) : noise(vec2(m.x * 0.7, m.y * 9.0));
          float roundness = stands ? post / 0.62 : (ly + 5.35) / 0.62;
          float turned = sat(0.62 + 0.38 * (stands ? roundness * sign(toLamp.x) : roundness * sign(toLamp.y)) * -1.0 * -1.0);
          color = vec3(0.330, 0.200, 0.105) * (0.58 + 0.6 * grain) * lit * turned * 1.15;
        }
        /* Rails on sleepers. */
        float rail = abs(ly - 5.15) - 0.17;
        float sleeper = max(abs(ly - 5.75) - 0.28, abs(mod(m.x, 1.9) - 0.95) - 0.55);
        if (sleeper < 0.0) color = vec3(0.20, 0.13, 0.075) * lit;
        if (rail < 0.0) color = vec3(0.34, 0.32, 0.30) * lit + lampTone * spot * open * 0.55 * smoothstep(0.17, 0.0, abs(ly - 5.05));
        /* A belt that carries coal along the third level. */
        if (l.z > 140.0 && l.z < 160.0 && m.x > ${SHAFT.toFixed(1)} + 14.0) {
          float belt = abs(ly - 2.35) - 0.22;
          float roller = length(vec2(mod(m.x, 4.2) - 2.1, ly - 2.85)) - 0.42;
          float stand = max(abs(mod(m.x, 8.4) - 4.2) - 0.16, abs(ly - 3.9) - 1.1);
          float travel = m.x + uTime * 2.2;
          float heap = ly - 2.15 + 1.15 * noise(vec2(travel * 0.75, 1.0)) * smoothstep(0.2, 0.55, noise(vec2(travel * 0.16, 7.0)));
          if (stand < 0.0) color = vec3(0.16, 0.155, 0.15) * lit;
          if (heap > 0.0 && ly < 2.2) color = vec3(0.030) * lit * 1.4 + lampTone * spot * open * 0.35 * step(0.80, h21(floor(vec2(travel * 2.4, ly * 2.4))));
          if (belt < 0.0) color = vec3(0.070, 0.068, 0.066) * lit * 1.5;
          if (roller < 0.0) color = vec3(0.26, 0.25, 0.24) * lit * (0.6 + 0.6 * smoothstep(0.0, -0.4, roller));
        }
        /* A cable under the roof and small lamps on it, the only light that is always there. */
        float sag = 0.42 * sin(mod(at, 33.0) / 33.0 * 3.14159);
        if (abs(ly + 4.45 - sag) < 0.09) color = vec3(0.03) + lit * 0.05;
        vec2 bulb = vec2(mod(at + 16.5, 33.0) - 16.5, ly + 3.9);
        float reach = dot(bulb, bulb);
        /* It takes the colour of the reading next to it. */
        vec3 tone = vec3(1.0, 0.58, 0.22);
        float haze = 0.0;
        for (int i = 0; i < ${AREAS}; i++) {
          vec2 off = vec2(m.x - bulb.x - uZone[i].x, (l.z - uZone[i].y) * 9.0);
          float mine = exp(-dot(off, off) / 700.0);
          tone = mix(tone, uTone[i], mine);
          vec2 here = vec2(m.x - uZone[i].x, off.y);
          haze += uDusty[i] * exp(-dot(here, here) / 900.0);
        }
        vec3 bright = tone * (0.075 / (reach * 0.42 + 0.55) + 0.9 * smoothstep(0.42, 0.24, sqrt(reach)));
        /* What it lights: posts, roof and rails near it, less and less. */
        bright += tone * (0.10 + color * 3.2) * exp(-reach * 0.020) * 0.62;
        color = color + bright * hollow;
        /* Dust hangs lowest where it is thickest, and glows in the lamp. */
        color = mix(color, tone * (0.055 + 0.22 * exp(-reach * 0.012)), sat(haze) * hollow * (0.30 + 0.35 * noise(vec2(m.x * 0.12 - uTime * 0.25, ly * 0.5))));
      }
      if (inShaft && !(inTunnel && m.x > l.x + 14.0)) {
        float s = m.x - ${SHAFT.toFixed(1)};
        if (abs(abs(s) - 4.7) < 0.17) color = vec3(0.27, 0.25, 0.23) * lit;
        if (abs(s + 5.6) < 0.62 && abs(mod(m.y, 1.3) - 0.65) < 0.10) color = vec3(0.24, 0.22, 0.20) * lit;
        if (abs(s) < 0.12 && m.y < uCage - 4.0) color = vec3(0.30, 0.28, 0.25) * lit;
        /* What drips into the shaft stands at its foot. */
        if (m.y > 207.0) {
          float wave = noise(vec2(m.x * 1.4 + uTime * 0.35, m.y * 4.5 - uTime * 0.2));
          color = vec3(0.010, 0.012, 0.014) + lampTone * (spot * open + 0.05) * smoothstep(0.66, 0.92, wave) * 1.1;
          color += lampTone * smoothstep(0.22, 0.0, abs(m.y - 207.1)) * (0.10 + spot * 0.8);
        }
        /* The cage. */
        vec2 c = vec2(s, m.y - uCage);
        float frame = box(c, vec2(4.0, 4.4));
        if (frame < 0.0) {
          bool bar = frame > -0.42 || abs(c.y + 0.2) < 0.16 || (abs(mod(c.x + 0.9, 1.8) - 0.9) < 0.07);
          color = bar ? vec3(0.42, 0.33, 0.20) * (0.16 + lit) : vec3(0.075, 0.046, 0.020) + color * 0.3;
        }
      }
    }
    if (below < 1.2 && uWall < 0.5 && d > 0.0) color = mix(color, vec3(0.055, 0.060, 0.028) * (0.25 + spot * 2.2 * lampTone), smoothstep(1.2, 0.2, below));

    /* A zone above its limit changes in the drawing itself: hatching, and the light of its lamps on the rock around. */
    for (int i = 0; i < ${AREAS}; i++) {
      vec4 z = uZone[i];
      vec2 r = (m - z.xy) * vec2(1.0, 1.7);
      float around = dot(r, r);
      if (around > 3600.0) continue;
      float near = exp(-around / 560.0);
      float hot = smoothstep(0.58, 0.64, z.z);
      float hatch = smoothstep(0.42, 0.58, abs(fract((m.x + m.y) / 3.4) - 0.5) * 2.0);
      color += uTone[i] * near * (d < 0.0 ? 0.05 * z.z + hot * (0.16 + 0.40 * hatch) : (0.03 * z.z + 0.09 * hot) * (0.5 + 4.0 * dot(stone, vec3(0.5))));
      color += lampTone * z.w * exp(-around / 120.0) * (d < 0.0 ? 0.055 : 0.012);
    }
    opened = uInside * smoothstep(0.4, -1.2, d);
  }

  /* The beam of the helmet, with the dust that makes it visible. */
  if (uBeam.w > 0.002) {
    vec2 axis = uLamp.xy - uBeam.xy;
    float len = max(length(axis), 1.0);
    vec2 dir = axis / len, r = px - uBeam.xy;
    float t = dot(r, dir) / len;
    float wide = mix(uBeam.z, uLamp.z * 0.62, sat(t));
    float v = abs(r.x * dir.y - r.y * dir.x) / wide;
    float dust = 0.62 + 0.55 * noise(px * 0.012 + vec2(uTime * 0.12, -uTime * 0.05)) + 0.25 * noise(px * 0.05 + uTime * 0.1);
    float ray = smoothstep(1.0, 0.0, v) * smoothstep(0.0, 0.05, t) * exp(-max(t, 0.0) * 1.25) * smoothstep(1.35, 0.9, t);
    color += lampTone * ray * dust * 0.30 * uBeam.w;
    vec2 speck = floor(px / 7.0 + vec2(uTime * 0.7, -uTime * 0.4));
    color += lampTone * ray * step(0.988, h21(speck)) * 0.24 * uBeam.w;
  }
  /* A trace of dust in the air around the lamp. */
  color += lampTone * exp(-q * 2.6) * 0.016 * uPower;

  /* The shaft's own steel passes close to the eye, out of focus and faster than the rock behind it. */
  if (uSteel > 0.002) {
    float x = (px.x - uWindow.x * 0.945) * texel;
    float y_ = (px.y - uWindow.y * 0.5) * texel * 1.35 + uView.y * 2.1;
    float rung = mod(y_, 96.0) - 48.0;
    float steel = min(abs(x) - 2.1, abs(rung) - 1.9);
    steel = min(steel, max(abs(abs(x + 20.0 + rung * 0.55) - 0.0) - 0.9, abs(rung) - 40.0));
    float cover = smoothstep(0.75, -0.75, steel);
    float rim = smoothstep(1.3, 0.0, abs(steel + 0.35));
    vec3 near_ = vec3(0.0065, 0.0055, 0.0045) + lampTone * rim * (0.012 + 0.22 * exp(-q * q * 0.8)) * uPower;
    color = mix(color, near_, cover * uSteel * 0.94);
  }

  color *= hush(px) * uFade;
  color = film(color);
  gl_FragColor = vec4(color, 1.0 - opened);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (h21(gl_FragCoord.xy) - 0.5) / 255.0;
}
`;

export function createRock(noise: DataTexture) {
  const material = new ShaderMaterial({
    name: 'mine',
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.999, 1.0); }',
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
    uniforms: {
      uWindow: { value: new Vector2(1, 1) },
      uRatio: { value: 1 },
      uView: { value: new Vector3(100, 60, 8) },
      uLevel: { value: Array.from({ length: 4 }, () => new Vector4()) },
      uLamp: { value: new Vector3() },
      uPower: { value: 0 },
      uBeam: { value: new Vector4() },
      uZone: { value: Array.from({ length: AREAS }, () => new Vector4()) },
      uTone: { value: Array.from({ length: AREAS }, () => new Vector3(1, 0.58, 0.22)) },
      uDusty: { value: new Array<number>(AREAS).fill(0) },
      uNoise: { value: noise },
      uQuiet: { value: Array.from({ length: QUIETS }, () => new Vector4(-1e5, -1e5, 1, 1)) },
      uSaid: { value: new Array<number>(QUIETS).fill(0) },
      uSteel: { value: 0 },
      uInside: { value: 0 },
      uTime: { value: 0 },
      uCage: { value: 20 },
      uFade: { value: 1 },
      uWall: { value: 1 },
      uFine: { value: 1 },
    },
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}
