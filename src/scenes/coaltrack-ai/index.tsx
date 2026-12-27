'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Vector2,
  Vector3,
  type Vector4,
  type WebGLRenderer,
} from 'three';
import { currentView, entered, WORN } from '@/features/projects/coaltrack-ai/journey';
import { DEAD, lampLight, LAMPS, STANDS, standAt, type Stand } from '@/features/projects/coaltrack-ai/drift';
import { lamp } from '@/features/projects/coaltrack-ai/lamp';
import { mineFor } from '@/features/projects/coaltrack-ai/mine';
import { SIGNALS } from '@/features/projects/coaltrack-ai/risk';
import { damp, progressBetween, smoothstep, Spring } from '@/lib/math';
import { getProgress, keepPrograms, stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { stageState } from '@/stage/store';
import { createDrift } from './drift';
import { createNoise, NOISE, QUIET } from './noise';
import { createQuiet } from './quiet';
import { AREAS, createRock } from './rock';

/** The lens of the lamp on the metal helmet, in the helmet's own units. */
const LENS = new Vector3(-0.58, 0.08, 0.825);
const lens = new Vector3();

const GLOW = /* glsl */ `
varying vec2 vUv;
uniform float uAmount;
void main() {
  float d = length(vUv);
  vec3 c = vec3(1.0, 0.90, 0.70) * smoothstep(0.185, 0.10, d) * 0.95;
  c += vec3(1.0, 0.70, 0.34) * exp(-d * d * 34.0) * 0.6;
  c += vec3(1.0, 0.55, 0.20) * exp(-d * 5.2) * (1.0 - smoothstep(0.7, 1.0, d)) * 0.32;
  gl_FragColor = vec4(c * uAmount, 1.0);
  #include <colorspace_fragment>
}
`;

/** Lays the picture of the drift behind the page, darker towards the edges and behind every text. */
const DRIFT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uPicture;
uniform vec2 uWindow;
uniform vec3 uLamp;
uniform float uPower;
uniform float uShow;
${NOISE}
${QUIET}
void main() {
  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uWindow;
  vec3 color = texture2D(uPicture, vUv).rgb;
  /* Dust right in front of the visitor's own lamp. */
  float q = length(px - uLamp.xy) / uLamp.z;
  color += vec3(1.0, 0.71, 0.36) * exp(-q * 2.2) * 0.020 * uPower;
  vec2 edge = vUv - 0.5;
  color *= 1.0 - 0.75 * smoothstep(0.25, 0.75, dot(edge, edge) * 1.7);
  /* A lamp that burns behind a line of text loses its glare and not only some of its light. */
  float quiet = hush(px);
  color *= quiet;
  color = film(color / (1.0 + color * (1.0 - quiet) * 7.0) * uShow);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (h21(gl_FragCoord.xy) - 0.5) / 255.0;
}
`;

function createWorld() {
  const noise = createNoise();
  const rock = createRock(noise);
  const drift = createDrift(noise);
  const back = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      name: 'drift-picture',
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.999, 1.0); }',
      fragmentShader: DRIFT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uPicture: { value: drift.texture },
        uNoise: { value: noise },
        uWindow: rock.material.uniforms.uWindow!,
        uLamp: rock.material.uniforms.uLamp!,
        uPower: rock.material.uniforms.uPower!,
        uQuiet: rock.material.uniforms.uQuiet!,
        uSaid: rock.material.uniforms.uSaid!,
        uShow: { value: 0 },
      },
    }),
  );
  back.frustumCulled = false;
  back.renderOrder = -20;
  const glow = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      name: 'lamp-glow',
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: GLOW,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
      uniforms: { uAmount: { value: 0 } },
    }),
  );
  glow.renderOrder = 12;
  const root = new Group();
  root.add(back, rock, glow);
  root.visible = false;
  return {
    root,
    rock,
    glow,
    back,
    drift,
    dispose(): void {
      for (const mesh of [rock, glow, back]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      drift.dispose();
      noise.dispose();
    },
  };
}

/** The drift is drawn into pictures of its own, so its programs are asked for with one of them in place. */
async function compile(gl: WebGLRenderer, drift: ReturnType<typeof createDrift>): Promise<void> {
  const before = gl.getRenderTarget();
  gl.setRenderTarget(drift.target);
  const jobs = drift.scenes.map((scene) => {
    const job = gl.compileAsync(scene, drift.none);
    keepPrograms(gl, scene, drift.none, scene);
    return job;
  });
  gl.setRenderTarget(before);
  await Promise.all(jobs);
}

/** One lamp in the dark. It follows the pointer or the finger with some weight, like a head that turns. */
export default function CoalScene() {
  const world = useMemo(() => createWorld(), []);
  const gl = useThree((state) => state.gl);
  const compiled = useCompiled(world.root);
  const ready = useRef(false);
  const stale = useRef(true);
  const marks = useRef<{ at: number; stand: Stand }[]>([]);
  const own = useMemo(
    () => ({
      x: new Spring(0, 7, 0.86),
      y: new Spring(0, 7, 0.86),
      power: 0,
      seen: false,
      at: { x: 0, y: 0 },
      s: Number.NaN,
      quiet: createQuiet(),
      tones: Array.from({ length: LAMPS }, () => new Vector3()),
    }),
    [],
  );

  useEffect(() => {
    let live = true;
    ready.current = false;
    compile(gl, world.drift)
      .then(() => {
        if (!live) return;
        ready.current = true;
        stageLoop.poke(900);
      })
      .catch(() => {});
    const move = (event: PointerEvent): void => {
      own.at = { x: event.clientX, y: event.clientY };
      own.seen = true;
      lamp.aim = null;
      stageLoop.poke(900);
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', move, { passive: true });
    const sizes = new ResizeObserver(() => {
      stale.current = true;
      stageLoop.poke();
    });
    sizes.observe(document.body);
    return () => {
      live = false;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', move);
      sizes.disconnect();
      stageLoop.hold('mine', false);
      world.dispose();
    };
  }, [world, own, gl]);

  useStageFrame(({ time, dt, width, height, unitsPerPixel: unit }) => {
    const { root, rock, glow, back, drift } = world;
    const { director } = stage;
    const { motion, phase, preview, tier } = stageState();
    const calm = motion === 'reduced';
    root.visible = Boolean(director) && compiled.current;
    stageLoop.hold('mine', root.visible && !calm && phase === 'idle');
    if (!root.visible || !director) return;

    const narrow = width < 768;
    const mine = mineFor(narrow);
    const p = calm ? 0 : getProgress('coal-descent');
    const box = document.querySelector('[data-mine]')?.getBoundingClientRect();
    const there = calm && box ? box.top < height * 0.8 : false;
    const wall = calm ? !there : p < WORN;
    const into = entered(calm);
    const view = currentView(mine, calm, width, height);
    const u = rock.material.uniforms;

    if (stale.current) {
      const top = window.scrollY;
      marks.current = [...document.querySelectorAll<HTMLElement>('[data-stand]')].map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          at: top + rect.top + rect.height / 2,
          stand: STANDS[element.dataset.stand as keyof typeof STANDS] ?? STANDS.desk,
        };
      });
      marks.current.push({ at: document.documentElement.scrollHeight - height / 2, stand: STANDS.end });
    }
    own.quiet.update(
      u.uQuiet!.value as Vector4[],
      u.uSaid!.value as number[],
      width,
      height,
      calm ? 1 : dt,
      stale.current,
    );
    stale.current = false;

    /* 1. Where the light wants to go: a chosen sensor, the pointer, or slowly around by itself. */
    const aimed = lamp.aim?.isConnected ? lamp.aim.getBoundingClientRect() : null;
    let x = width * (wall ? 0.68 : 0.5);
    let y = height * (wall ? 0.44 : 0.5);
    if (aimed && aimed.top > -60 && aimed.top < height)
      [x, y] = [aimed.left + aimed.width / 2, aimed.bottom + 24];
    else if (own.seen) [x, y] = [own.at.x, own.at.y];
    else if (!calm) {
      x += Math.sin(time * 0.31) * width * 0.2;
      y += Math.sin(time * 0.47 + 1) * height * 0.16;
    }
    if (own.power === 0) {
      own.x.snap(x);
      own.y.snap(y);
    }
    own.x.step(x, dt);
    own.y.step(y, dt);
    own.power = damp(own.power, phase === 'departing' ? 0 : 1, phase === 'departing' ? 16 : 3.2, dt);

    (u.uWindow!.value as Vector2).set(width, height);
    u.uRatio!.value = gl.domElement.width / Math.max(width, 1);
    (u.uLamp!.value as Vector3).set(
      own.x.value,
      own.y.value,
      Math.min(width, height) * (narrow ? 0.62 : 0.46),
    );
    u.uPower!.value = own.power;
    u.uTime!.value = calm ? 0 : time;

    rock.visible = into < 0.985;
    if (rock.visible) {
      if (wall) (u.uView!.value as Vector3).set(182, 66, Math.max(width / 150, height / 96));
      else (u.uView!.value as Vector3).set(view.x, view.y, view.scale);
      (u.uLevel!.value as Vector4[]).forEach((level, i) => {
        const { from, to, depth } = mine.levels[i]!;
        level.set(from, to, depth, 0);
      });
      u.uWall!.value = wall ? 1 : 0;
      u.uFine!.value = tier === 'low' ? 0 : 1;
      /* For the moment in which the helmet closes over the eyes. */
      u.uFade!.value = calm
        ? 1
        : 1 - smoothstep(0.165, WORN - 0.006, p) * (1 - smoothstep(WORN + 0.004, WORN + 0.055, p));
      /* The visitor rides in the cage. */
      u.uCage!.value = calm ? 100 : Math.min(200, Math.max(-1, view.y + 6));
      const down = box ? box.top / height : 1;
      u.uSteel!.value =
        calm || wall ? 0 : smoothstep(WORN + 0.02, WORN + 0.1, p) * smoothstep(0.35, 0.95, down);
      u.uInside!.value = ready.current ? smoothstep(0.42, 0.86, into) : 0;
    }
    for (let i = 0; i < AREAS; i++) {
      const area = mine.areas[i];
      const state = lamp.zones[i];
      const zone = (u.uZone!.value as Vector4[])[i]!;
      if (!area) continue;
      zone.set(
        area.x,
        mine.levels[area.level]!.depth,
        damp(zone.z, state?.heat ?? 0, 9, dt),
        damp(zone.w, state?.selected ? 1 : 0, 6, dt),
      );
      (u.uTone!.value as Vector3[])[i]!.set(...lampLight(zone.z));
      const dusty = u.uDusty!.value as number[];
      dusty[i] = damp(dusty[i]!, Math.max(0, (state?.dust ?? 0) - 0.3), 7, dt);
    }

    /* 2. The lamp on the helmet, as long as it is not yet on the visitor's head. */
    const worn = calm ? (there ? 1 : 0) : progressBetween(p, 0.1, WORN);
    const attached = wall && !preview && !director.morphing;
    lens.copy(LENS).applyMatrix4(director.metal.matrixWorld);
    const away = 8 / (8 - lens.z);
    const { scale } = director.transform;
    (u.uBeam!.value as Vector4).set(
      width / 2 + (lens.x * away) / unit,
      height / 2 - (lens.y * away) / unit,
      (0.16 * scale) / unit,
      attached ? own.power * (1 - worn) : 0,
    );
    glow.visible = attached && director.metal.visible;
    glow.position.copy(lens);
    glow.scale.setScalar(0.82 * scale);
    glow.material.uniforms.uAmount!.value = own.power * (1 - worn * 0.6);

    /* 3. The way down from the lowest level. */
    back.visible = into > 0.3 && ready.current;
    if (!back.visible) {
      own.s = Number.NaN;
      return;
    }
    const middle = window.scrollY + height / 2;
    const stand = calm ? nearest(middle, marks.current) : standAt(middle, marks.current);
    const jump = Number.isNaN(own.s) || calm;
    /* A wheel turns in steps, a walk does not. */
    own.s = jump ? stand.s : damp(own.s, stand.s, 11, dt);
    const chosen = lamp.zones.findIndex((zone) => zone.selected);
    drift.lamps.forEach((light, i) => {
      const order = [
        chosen,
        chosen,
        ...Array.from({ length: AREAS }, (_, k) => k).filter((k) => k !== chosen),
      ];
      const heat = (u.uZone!.value as Vector4[])[order[i % order.length] ?? 0]?.z ?? 0;
      const [r, g, b] = lamp.signal ? SIGNALS[lamp.signal] : lampLight(heat);
      const on = DEAD.includes(i) ? 0 : own.power;
      const tone = own.tones[i]!.set(r * on, g * on, b * on);
      if (jump) light.copy(tone);
      else light.lerp(tone, 1 - Math.exp(-9 * dt));
    });
    back.material.uniforms.uShow!.value = own.power * smoothstep(0.35, 0.7, into);
    drift.render(gl, {
      time: calm ? 0 : time,
      width: gl.domElement.width,
      height: gl.domElement.height,
      stand: { ...stand, s: own.s },
      look: { x: (own.x.value / width) * 2 - 1, y: 1 - (own.y.value / height) * 2 },
      helmet: own.power,
      dust: lamp.zones[chosen]?.dust ?? 0,
      tier,
    });
  });

  return <primitive object={world.root} />;
}

/** Reduced motion: no walk, only the place that belongs to the text in front of the visitor. */
function nearest(at: number, marks: readonly { at: number; stand: Stand }[]): Stand {
  return marks.reduce((best, mark) => (Math.abs(mark.at - at) < Math.abs(best.at - at) ? mark : best)).stand;
}
