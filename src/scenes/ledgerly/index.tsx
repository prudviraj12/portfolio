'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { LIMITS, SAMPLES } from '@/features/projects/ledgerly/claims';
import { desk } from '@/features/projects/ledgerly/desk';
import { FOCUS, unitsPerScroll, viewAt, VIEWS } from '@/features/projects/ledgerly/journey';
import { clamp, damp, lerp, progressBetween, smoothstep, Spring } from '@/lib/math';
import { Backdrop } from '@/stage/Backdrop';
import { placeOf, pointer, stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { stageState } from '@/stage/store';
import { createPiles, FRONT, frontAt, HALL, HUSHED, room } from './hall';
import { createLine } from './line';
import { createSheets } from './sheets';
import { createSlips, type Tops } from './slips';
import { createStacks, STACKS } from './stacks';

/** The line of light under the bar. */
const LAMP_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform float uAmount;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float ends = smoothstep(1.0, 0.93, abs(q.x));
  float core = exp(-q.y * q.y * 260.0), glow = exp(-abs(q.y) * 5.5) * (1.0 - abs(q.y));
  vec3 color = vec3(0.92, 1.0, 0.95) * core * 1.5 + vec3(0.18, 0.72, 0.45) * glow * 0.42;
  gl_FragColor = vec4(color * ends * uAmount, 1.0);
  #include <colorspace_fragment>
}
`;
const GREEN = new Vector3(0.1, 0.55, 0.32);
const AMBER = new Vector3(0.62, 0.3, 0.07);

function build() {
  const wave = { uWave: { value: new Vector4(0, 0, 0, 0) }, uWaveTone: { value: GREEN.clone() } };
  const hall = {
    ...room,
    ...wave,
    uSheets: { value: [new Vector4(0, 0, 1, 1), new Vector4(0, 0, 1, 1)] },
    uShade: { value: new Vector2(0, 0) },
    uDpr: room.uRatio,
  };
  const piles = createPiles(wave);
  const stacks = createStacks();
  const slips = createSlips(stacks.uniforms.uUnit);
  const sheets = createSheets(stacks.uniforms.uUnit);
  const chart = createLine('chart-line', -30, true);
  const steps = createLine('steps-line', 1.8, false);
  const lamp = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      name: 'lamp',
      transparent: true,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: LAMP_FRAGMENT,
      uniforms: { uAmount: { value: 0 } },
    }),
  );
  lamp.renderOrder = 12;
  lamp.frustumCulled = false;
  const root = new Group();
  root.add(
    piles.mesh,
    piles.shadows,
    chart.mesh,
    slips.far,
    slips.near,
    stacks.feet,
    stacks.mesh,
    steps.mesh,
    ...sheets.sheets.map((item) => item.mesh),
    lamp,
  );
  root.visible = false;
  return { root, hall, wave, piles, stacks, slips, sheets, chart, steps, lamp };
}

/** What moves with a spring or fades, between one frame and the next. */
const createMotion = () => ({
  marks: null as null | (Tops & { end: number }),
  arrived: 0,
  aside: 0,
  aslide: 0,
  events: 0,
  ring: 9,
  settled: 0,
  review: 0,
  lights: [1, 0, 0],
  hands: Array.from({ length: 3 }, () => new Spring(0, 16, 0.5)),
});

/** A ledger as large as a hall. Papers, piles and light in it follow the page and the claim in the visitor's hands. */
export default function LedgerlyScene() {
  const world = useMemo(() => build(), []);
  const motion = useMemo(() => createMotion(), []);
  const canvas = useThree((state) => state.gl.domElement);
  const compiled = useCompiled(world.root);

  useEffect(() => {
    let live = true;
    const measure = (): void => {
      const top = (selector: string): number => {
        const element = document.querySelector(selector);
        return element ? element.getBoundingClientRect().top + window.scrollY : 0;
      };
      const article = document.querySelector('[data-project]')?.getBoundingClientRect();
      const marks = {
        open: 0,
        problem: top('[data-place="problem"]'),
        read: top('[data-receipt="reading"]'),
        claim: top('[data-place="claim"]'),
        build: top('[data-place="build"]'),
        entries: top('[data-place="entries"]'),
        end: article ? article.bottom + window.scrollY : 0,
      };
      motion.marks = marks;
      world.slips.settle(marks, window.innerHeight);
      stageLoop.poke();
    };
    const print = (): void => {
      if (!live) return;
      for (const sheet of world.sheets.sheets) sheet.key = '';
      const receipt = document.querySelector('[data-receipt]');
      if (receipt) world.slips.print(getComputedStyle(receipt).fontFamily);
      measure();
    };
    print();
    void document.fonts.ready.then(print);
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => {
      live = false;
      observer.disconnect();
      stageLoop.hold('ledgerly', false);
      world.sheets.dispose();
      world.slips.uniforms.uInk.value?.dispose();
      world.root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        node.geometry.dispose();
        node.material.dispose();
      });
      for (let i = 0; i < STACKS; i++) placeOf(`ledgerly-stack-${i}`)?.removeAttribute('data-drawn');
    };
  }, [world, motion]);

  useStageFrame(({ time, dt, width, height, unitsPerPixel: unit }) => {
    const { root, hall, wave, stacks, slips, sheets, chart, steps, lamp } = world;
    const { director } = stage;
    const { phase, preview, motion: wanted, tier } = stageState();
    const { marks } = motion;
    const calm = wanted === 'reduced';
    const leaving = phase === 'departing';
    root.visible = Boolean(director) && compiled.current && !preview && marks !== null;
    if (!director || !marks) return;

    const scroll = window.scrollY;
    const narrow = width < 768;
    motion.arrived = calm
      ? 1
      : damp(motion.arrived, root.visible && !leaving ? 1 : 0, leaving ? 12 : 2.1, dt);
    if (root.visible && motion.arrived < 0.995) stageLoop.poke();
    room.uWindow.value.set(width, height);
    room.uRatio.value = canvas.width / Math.max(width, 1);
    room.uAspect.value = width / height;
    room.uClock.value = calm ? 0 : time;
    stacks.uniforms.uUnit.value = unit;

    /* 1. Where the visitor stands in the hall. */
    const view = calm ? VIEWS.open : viewAt(scroll, height, marks);
    const pitch = (view.pitch * Math.PI) / 180;
    const follows = !calm && pointer.fine && pointer.clientX >= 0;
    motion.aside = damp(motion.aside, follows ? pointer.x * 0.42 * (1 - view.desk) : 0, 3.2, dt);
    room.uAside.value = motion.aside;
    room.uEye.value.set(
      Math.sin(pitch),
      Math.cos(pitch),
      view.height,
      view.back + (calm ? 0 : scroll * unitsPerScroll(height)),
    );
    const beam = view.beam * (calm ? 1 : 0.94 + 0.06 * Math.sin(time * 0.7)) * lerp(0.35, 1, motion.arrived);
    room.uBeam.value.x = beam;
    /* On a phone copy lies everywhere, so the hall stays lower. */
    room.uGrow.value = view.grow * motion.arrived * (narrow ? 0.82 : 1);

    /* 2. The hall is quiet where copy stands. */
    let hushed = 0;
    for (const element of document.querySelectorAll<HTMLElement>('[data-hush]')) {
      if (hushed >= HUSHED) break;
      const rect = element.getBoundingClientRect();
      if (rect.bottom < -60 || rect.top > height + 60 || rect.width === 0) continue;
      const open = Number(getHush(element));
      const half = rect.height / 2;
      room.uHush.value[hushed++]!.set(
        rect.left + rect.width / 2,
        rect.top + half,
        rect.width / 2 - open,
        Math.max(half - open, 4),
      );
    }
    for (; hushed < HUSHED; hushed++) room.uHush.value[hushed]!.set(0, 0, -1e5, -1e5);

    /* 3. The light belongs to the bar. It is on as soon as the metal has become one. */
    const { position, scale } = director.transform;
    const away = 8 / (8 - position.z);
    const at = { x: width / 2 + (position.x * away) / unit, y: height / 2 - (position.y * away) / unit };
    const on = director.shape === 'bar' && !director.morphing && phase === 'idle' ? 1 : 0;
    const amount = lamp.material.uniforms.uAmount!;
    amount.value = damp(amount.value as number, on, on ? 7 : 14, dt);
    if (Math.abs(on - (amount.value as number)) > 0.01) stageLoop.poke();
    room.uBar.value.set(at.x, at.y, (1.1 * scale) / unit, amount.value as number);
    lamp.position.set(position.x, position.y - 0.07 * scale, position.z + 0.02);
    lamp.scale.set(2.24 * scale, 110 * unit, 1);
    lamp.visible = amount.value > 0.004;

    /* 4. Papers of the page. */
    let shades = 0;
    for (const sheet of sheets.sheets) {
      if (!sheet.element?.isConnected)
        sheet.element = document.querySelector<HTMLElement>(`[data-receipt="${sheet.id}"]`);
      if (!sheet.element) continue;
      const rect = sheet.element.getBoundingClientRect();
      sheet.mesh.visible = !leaving && rect.bottom > -80 && rect.top < height + 80;
      if (!sheet.mesh.visible) continue;
      sheets.follow(sheet, rect);
      if (shades < 2)
        hall.uSheets.value[shades++]!.set(
          at0(rect.left, rect.width),
          at0(rect.top, rect.height),
          rect.width,
          rect.height,
        );
    }
    for (; shades < 2; shades++) hall.uSheets.value[shades]!.set(0, -1e4, 1, 1);
    hall.uShade.value.set(calm ? 0.35 : lerp(0.5, 0.72, view.desk), calm ? 0 : view.desk);
    const { uDrawn, uWide, uCoin } = sheets.record;
    uDrawn.value.forEach((_, i) => (uDrawn.value[i] = desk.drawn[i] ?? 0));
    uWide.value = width < 1024 ? 0 : 1;
    const coin = director.shape === 'coin' && placeOf('ledgerly-pen') ? 1 : 0;
    uCoin.value.set(at.x, at.y, (0.92 * scale) / unit, damp(uCoin.value.w, coin, 6, dt));

    /* 5. The claims, as piles that can be chosen, and the piles under what was learned. */
    const level = damp(motion.settled, desk.level, 4.5, dt);
    motion.settled = Math.abs(level - desk.level) < 0.002 ? desk.level : level;
    motion.review = damp(motion.review, desk.review ? 1 : 0, 5, dt);
    if (motion.settled !== desk.level || Math.abs(motion.review - Number(desk.review)) > 0.01)
      stageLoop.poke();
    const { uPiles, uForms, uMoods } = stacks.uniforms;
    let any = false;
    for (let i = 0; i < STACKS; i++) {
      const place = placeOf(`ledgerly-stack-${i}`);
      const rect = place?.getBoundingClientRect();
      const pile = uPiles.value[i]!;
      if (!place || !rect || rect.width === 0 || rect.bottom < -160 || rect.top > height + 40) {
        pile.set(0, 0, 0, 0);
        continue;
      }
      any = true;
      if (!place.dataset.drawn) place.dataset.drawn = 'true';
      const claim = i < SAMPLES.length;
      const deep = claim ? rect.width * 0.86 : Math.min(rect.width * 0.4, 150);
      /* The foot of the pile stands where the lower edge of its front is. */
      pile.set(
        rect.left + rect.width / 2,
        rect.bottom - deep * 0.23,
        rect.width,
        Math.max(rect.height - deep * 0.46, 3),
      );
      const mood = uMoods.value[i]!;
      if (claim) {
        const sample = SAMPLES[i]!;
        const chosen = desk.chosen === i;
        const hand = motion.hands[i]!;
        const target = desk.pressed === i ? -0.35 : desk.hover === i ? 1 : chosen && desk.reading ? 0.7 : 0;
        const loose = calm ? 0 : hand.step(target, dt);
        if (Math.abs(target - loose) > 0.01 || Math.abs(hand.velocity) > 0.05) stageLoop.poke();
        motion.lights[i] = damp(motion.lights[i]!, chosen ? 1 : desk.hover === i ? 0.62 : 0.16, 9, dt);
        const limit = (LIMITS[sample.category] / sample.total) * pile.w;
        const over = sample.total > LIMITS[sample.category] ? 1 : 0.55;
        uForms.value[i]!.set(
          deep,
          5.4,
          0.42 + (i - 1) * 0.12,
          sample.total > LIMITS[sample.category] ? limit : pile.w * 0.5,
        );
        mood.set(
          motion.lights[i]!,
          chosen ? motion.settled : 0,
          chosen ? motion.review * over * (1 - motion.settled) : 0,
          loose,
        );
      } else {
        uForms.value[i]!.set(deep, clamp(pile.w / 46, 5.6, 12), 0.05 * (i - 4), 0);
        mood.set(0.5, 0, 0, 0);
      }
    }
    stacks.mesh.visible = stacks.feet.visible = any && !leaving;

    /* 6. The chart line on the front row, and the one on which the last entries stand. */
    drawFront(chart, view, motion.arrived, scroll, height, width);
    chart.uniforms.uPen.value.set(
      width * lerp(-0.1, 1.3, calm ? 1 : smoothstep(0.35, 1, motion.arrived)),
      1e5,
      calm ? -1e4 : ((time * 190) % (width * 2.4)) - 200,
      motion.arrived * (1 - progressBetween(scroll, height * 0.35, height * 0.75)) * 0.9,
    );
    chart.mesh.visible = !leaving && chart.uniforms.uPen.value.w > 0.01;
    const treads = [3, 4, 5].flatMap((i) => {
      const pile = uPiles.value[i]!;
      const deep = uForms.value[i]!.x;
      return pile.z > 0
        ? [[pile.x - pile.z / 2, pile.x + pile.z / 2, pile.y - pile.w + deep * 0.23] as const]
        : [];
    });
    steps.mesh.visible = !leaving && !narrow && treads.length === 3 && treads[0]![2] > treads[2]![2];
    if (steps.mesh.visible) {
      const [a, b, c] = treads as [(typeof treads)[0], (typeof treads)[0], (typeof treads)[0]];
      steps.draw([
        [-60, b[0], a[2]],
        [b[0], c[0], b[2]],
        [c[0], width + 60, c[2]],
      ]);
      const come = calm
        ? 1
        : progressBetween(scroll, marks.entries - height * 0.75, marks.entries - height * 0.05);
      steps.uniforms.uPen.value.set(
        lerp(-60, width * 1.06, come),
        c[0] + (c[1] - c[0]) * 0.34,
        calm ? -1e4 : ((time * 230) % (width * 2)) - 200,
        motion.arrived,
      );
    }

    /* 7. Everything that happens to a claim runs through the hall as a ring of light. */
    if (motion.events !== desk.events) {
      motion.events = desk.events;
      motion.ring = 0;
      const from = placeOf(`ledgerly-stack-${desk.chosen}`)?.getBoundingClientRect();
      wave.uWave.value.set(from ? from.left + from.width / 2 : at.x, from ? from.bottom : at.y, 0, 0);
      wave.uWaveTone.value.copy(desk.refused || (desk.review && desk.level === 0) ? AMBER : GREEN);
    }
    motion.ring = Math.min(motion.ring + dt / 1.5, 9);
    wave.uWave.value.z = 60 + (1 - (1 - clamp(motion.ring)) ** 2) * Math.max(width, height) * 1.1;
    wave.uWave.value.w = calm ? 0 : clamp(1 - motion.ring) * clamp(motion.ring * 12);
    if (motion.ring < 1) stageLoop.poke(200);

    /* 8. Scraps in the air. */
    const s = slips.uniforms;
    s.uScrolled.value = scroll;
    s.uCalm.value = calm ? 1 : 0;
    s.uSmall.value = narrow ? 0.62 : Math.min(width / 1440, 1.25);
    s.uHand.value.set(follows ? pointer.clientX : -1e4, follows ? pointer.clientY : -1e4);
    s.uShown.value = leaving ? 0 : motion.arrived;
    slips.far.visible = s.uShown.value > 0.02;
    slips.near.visible = slips.far.visible && tier !== 'low' && !narrow;
    stageLoop.hold('ledgerly', root.visible && !calm && phase === 'idle' && scroll < marks.end);
  });

  return (
    <>
      <Backdrop name="ledgerly" fragment={HALL} uniforms={world.hall} />
      <primitive object={world.root} dispose={null} />
    </>
  );
}

const at0 = (start: number, size: number): number => start + size / 2;
/** Copy asks for more or less room around it with the value of `data-hush`, in pixels. */
const getHush = (element: HTMLElement): string => element.dataset.hush || '0';

/** Follow the tops of the front row, exactly where the piles are drawn. */
function drawFront(
  line: ReturnType<typeof createLine>,
  view: { desk: number },
  arrived: number,
  scroll: number,
  height: number,
  width: number,
): void {
  if (view.desk > 0.9 || scroll > height * 0.8) return;
  const [sin, cos, eye, along] = room.uEye.value.toArray() as [number, number, number, number];
  const { step, z, heights } = FRONT;
  const project = (x: number, y: number, depth: number): [number, number, number] => {
    const v = [x - room.uAside.value, y - eye, depth - along] as const;
    const d = -sin * v[1] - cos * v[2];
    return [
      width / 2 + ((v[0] * FOCUS) / d) * (height / 2),
      height / 2 - (((cos * v[1] - sin * v[2]) * FOCUS) / d) * (height / 2),
      d,
    ];
  };
  const front = z + 0.6;
  line.draw(
    heights.map((tall, i) => {
      const y = tall * room.uGrow.value + 0.012;
      const [from] = project(frontAt(i) - step / 2, y, front);
      const [to, top, d] = project(frontAt(i) + step / 2, y, front);
      if (i === 0) line.uniforms.uDepth.value = 0.9999 - 0.0139 / d;
      return [from, to, top] as const;
    }),
  );
  void arrived;
}
