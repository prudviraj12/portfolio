import { seeded } from '@/lib/math';
import type { RouteKey } from '@/stage/themes';
import { BEDS, frequency, type Bed, type Cue, type Texture } from './score';

/** Loudness of everything. Ambience has to stay under a conversation in the same room. */
const MASTER = 0.5;
const CROSSFADE = 1.7;
/** Answers to the visitor stand a little in front of the ambience. */
const CUES_OVER_BED = 1.5;
/** How far ahead small events are scheduled. Longer than the gap between two timer calls in a busy page. */
const LOOKAHEAD = 1.2;
const BEATS_PER_SECOND = 62 / 60;

interface PlayingBed {
  key: RouteKey;
  bed: Bed;
  out: GainNode;
  sources: AudioScheduledSourceNode[];
  /** When each texture plays its next event. */
  next: Partial<Record<Texture, number>>;
}

/**
 * Everything is synthesised, nothing is downloaded. Works with a live or an offline context, so levels can be
 * measured in a test.
 */
export class SoundEngine {
  private readonly master: GainNode;
  private readonly room: ConvolverNode;
  private readonly noise: AudioBuffer;
  private readonly random = seeded(1112);
  private current: PlayingBed | null = null;

  constructor(readonly context: BaseAudioContext) {
    this.master = context.createGain();
    this.master.gain.value = 0;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -16;
    limiter.knee.value = 14;
    limiter.ratio.value = 5;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.22;
    this.master.connect(limiter).connect(context.destination);
    this.noise = this.makeNoise();
    this.room = context.createConvolver();
    this.room.buffer = this.makeRoom(3.4);
    const wet = context.createGain();
    wet.gain.value = 0.5;
    this.room.connect(wet).connect(this.master);
  }

  /** Two seconds of pink-ish noise, the raw material of air, paper and grass. */
  private makeNoise(): AudioBuffer {
    const { sampleRate } = this.context;
    const buffer = this.context.createBuffer(1, sampleRate * 2, sampleRate);
    const data = buffer.getChannelData(0);
    let a = 0;
    let b = 0;
    let c = 0;
    for (let i = 0; i < data.length; i++) {
      const white = this.random() * 2 - 1;
      a = 0.997 * a + white * 0.0296;
      b = 0.985 * b + white * 0.0325;
      c = 0.95 * c + white * 0.0483;
      data[i] = (a + b + c + white * 0.05) * 0.9;
    }
    /* Join the ends, otherwise the loop ticks. */
    const fade = Math.floor(sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      data[data.length - fade + i] = data[data.length - fade + i]! * (1 - t) + data[i]! * t;
    }
    return buffer;
  }

  /** A soft, dark hall. */
  private makeRoom(seconds: number): AudioBuffer {
    const { sampleRate } = this.context;
    const length = Math.floor(sampleRate * seconds);
    const buffer = this.context.createBuffer(2, length, sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let low = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const damping = 0.55 - 0.47 * t;
        low += (this.random() * 2 - 1 - low) * damping;
        data[i] = low * (1 - t) ** 3.2 * Math.min(1, i / (sampleRate * 0.012));
      }
    }
    return buffer;
  }

  fadeIn(seconds = 1.6): void {
    this.fadeTo(MASTER, seconds);
  }

  fadeOut(seconds = 0.6): void {
    this.fadeTo(0, seconds);
  }

  private fadeTo(value: number, seconds: number): void {
    const { gain } = this.master;
    const now = this.context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(value, now + seconds);
  }

  /** Move to another section. The two beds overlap, and the old one is released afterwards. */
  goTo(key: RouteKey): void {
    if (this.current?.key === key) return;
    const now = this.context.currentTime;
    const previous = this.current;
    if (previous) {
      previous.out.gain.cancelScheduledValues(now);
      previous.out.gain.setValueAtTime(previous.out.gain.value, now);
      previous.out.gain.linearRampToValueAtTime(0, now + CROSSFADE);
      for (const source of previous.sources) source.stop(now + CROSSFADE + 0.1);
    }
    this.current = this.playBed(key, now, previous ? CROSSFADE : 3);
  }

  private playBed(key: RouteKey, now: number, fade: number): PlayingBed {
    const { context } = this;
    const bed = BEDS[key];
    const out = context.createGain();
    out.gain.setValueAtTime(0, now);
    out.gain.linearRampToValueAtTime(bed.level, now + fade);
    out.connect(this.master);
    const send = context.createGain();
    send.gain.value = 0.55;
    out.connect(send).connect(this.room);

    const tone = context.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = bed.cutoff;
    tone.Q.value = 0.4;
    tone.connect(out);
    const sources: AudioScheduledSourceNode[] = [];
    const lfo = (target: AudioParam, rate: number, depth: number): void => {
      const wave = context.createOscillator();
      const amount = context.createGain();
      wave.frequency.value = rate;
      amount.gain.value = depth;
      wave.connect(amount).connect(target);
      wave.start(now);
      sources.push(wave);
    };
    lfo(tone.frequency, 0.037, bed.cutoff * 0.3);

    bed.chord.forEach((note, i) => {
      const voice = context.createGain();
      /* Low notes carry the chord, high ones only colour it. */
      const level = 0.056 / (1 + i * 0.3);
      voice.gain.value = level;
      lfo(voice.gain, 0.031 + this.random() * 0.05, level * 0.55);
      const pan = context.createStereoPanner();
      pan.pan.value = i === 0 ? 0 : (i % 2 ? -1 : 1) * Math.min(0.2 + i * 0.13, 0.65);
      voice.connect(pan).connect(tone);
      for (const [type, detune, gain] of [
        ['triangle', -5, 0.8],
        ['sine', 4, 1],
      ] as const) {
        const wave = context.createOscillator();
        wave.type = type;
        wave.frequency.value = frequency(note);
        wave.detune.value = detune + (this.random() - 0.5) * 3;
        const part = context.createGain();
        part.gain.value = gain;
        wave.connect(part).connect(voice);
        wave.start(now);
        sources.push(wave);
      }
    });

    for (const texture of bed.textures) {
      if (texture === 'air' || texture === 'wind' || texture === 'hum') {
        const source = context.createBufferSource();
        source.buffer = this.noise;
        source.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = 'bandpass';
        const [centre, q, level] = { air: [2600, 0.5, 0.014], wind: [340, 1.1, 0.075], hum: [98, 5, 0.12] }[
          texture
        ] as [number, number, number];
        filter.frequency.value = centre;
        filter.Q.value = q;
        const gain = context.createGain();
        gain.gain.value = level;
        source.connect(filter).connect(gain).connect(out);
        source.start(now, this.random() * 1.5);
        sources.push(source);
        lfo(filter.frequency, 0.05 + this.random() * 0.05, centre * 0.35);
        lfo(gain.gain, 0.07, level * 0.6);
      }
    }
    return { key, bed, out, sources, next: {} };
  }

  /**
   * Plan the small events of the next moment. `clock` is the page's time in seconds at this instant, so the
   * heartbeat can be heard exactly when it is seen.
   */
  plan(clock: number, ahead = LOOKAHEAD): void {
    const { current, context } = this;
    if (!current) return;
    const now = context.currentTime;
    const { next, bed, out } = current;
    const each = (texture: Texture, gap: () => number, play: (at: number) => void): void => {
      if (!bed.textures.includes(texture)) return;
      let at = next[texture] ?? now + 0.4 + gap() * 0.5;
      if (at < now) at = now + 0.02;
      while (at < now + ahead) {
        play(at);
        at += gap();
      }
      next[texture] = at;
    };
    const note = (from: number): number => {
      const notes = bed.chord.slice(-3);
      return frequency(notes[Math.floor(this.random() * notes.length)]! + from);
    };
    each(
      'drops',
      () => 1.4 + this.random() * 4.2,
      (at) => this.pluck(at, note(24), 0.03, 1.1, out),
    );
    each(
      'bells',
      () => 2.6 + this.random() * 5.5,
      (at) => this.bell(at, note(24), 0.022, out),
    );
    each(
      'paper',
      () => 5 + this.random() * 9,
      (at) => this.brush(at, 0.022, 0.5, 2400, out),
    );
    each(
      'pulse',
      () => 0.36,
      (at) => {
        if (this.random() < 0.42) this.pluck(at, note(12), 0.014 + this.random() * 0.012, 0.32, out);
      },
    );

    if (bed.textures.includes('heart')) {
      /* Lub at 0.08 and dub at 0.27 of every beat, as in `heartbeat()` of the metal. */
      const beat = clock * BEATS_PER_SECOND;
      let count = next.heart ?? Math.ceil(beat);
      if (count < beat - 1) count = Math.ceil(beat);
      while ((count - beat) / BEATS_PER_SECOND < ahead) {
        const start = now + (count - beat) / BEATS_PER_SECOND;
        if (start >= now) {
          this.thump(start + 0.08 / BEATS_PER_SECOND, 58, 0.34, out);
          this.thump(start + 0.27 / BEATS_PER_SECOND, 72, 0.2, out);
        }
        count++;
      }
      next.heart = count;
    }
  }

  private envelope(at: number, peak: number, attack: number, decay: number, to: AudioNode): GainNode {
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    gain.connect(to);
    return gain;
  }

  private tone(
    type: OscillatorType,
    from: number,
    to: number,
    at: number,
    seconds: number,
    target: AudioNode,
  ): void {
    const wave = this.context.createOscillator();
    wave.type = type;
    wave.frequency.setValueAtTime(from, at);
    if (to !== from) wave.frequency.exponentialRampToValueAtTime(to, at + seconds * 0.6);
    wave.connect(target);
    wave.start(at);
    wave.stop(at + seconds + 0.05);
  }

  private pluck(at: number, hertz: number, level: number, seconds: number, to: AudioNode): void {
    const gain = this.envelope(at, level, 0.006, seconds, to);
    this.tone('sine', hertz, hertz, at, seconds, gain);
    this.tone(
      'triangle',
      hertz * 2.004,
      hertz * 2.004,
      at,
      seconds * 0.5,
      this.envelope(at, level * 0.22, 0.004, seconds * 0.4, to),
    );
  }

  /** Struck metal: a few partials that do not line up. */
  private bell(at: number, hertz: number, level: number, to: AudioNode): void {
    [1, 2.76, 5.4, 8.93].forEach((partial, i) => {
      const seconds = 2.6 / (1 + i * 0.9);
      const pitch = Math.min(hertz * partial, 9000);
      this.tone(
        'sine',
        pitch,
        pitch,
        at,
        seconds,
        this.envelope(at, level / (1 + i * 1.7), 0.003, seconds, to),
      );
    });
  }

  private thump(at: number, hertz: number, level: number, to: AudioNode): void {
    this.tone('sine', hertz * 1.9, hertz, at, 0.2, this.envelope(at, level, 0.008, 0.2, to));
  }

  /** Noise through a moving filter: paper, cloth, air rushing past. */
  private brush(
    at: number,
    level: number,
    seconds: number,
    hertz: number,
    to: AudioNode,
    towards = hertz * 0.6,
  ): void {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(hertz, at);
    filter.frequency.exponentialRampToValueAtTime(towards, at + seconds);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + seconds * 0.35);
    gain.gain.linearRampToValueAtTime(0, at + seconds);
    source.connect(filter).connect(gain).connect(to);
    source.start(at, this.random() * 1.4);
    source.stop(at + seconds + 0.05);
  }

  /** A short answer to something the visitor did. `key` lends its chord, so cues always fit the place. */
  cue(name: Cue, key: RouteKey): void {
    const at = this.context.currentTime + 0.005;
    const { chord } = BEDS[key];
    const root = frequency(chord[Math.min(1, chord.length - 1)]!);
    const top = frequency(chord[chord.length - 1]!);
    const out = this.context.createGain();
    out.gain.value = CUES_OVER_BED;
    out.connect(this.master);
    const send = this.context.createGain();
    send.gain.value = 0.45;
    out.connect(send).connect(this.room);

    switch (name) {
      case 'preview':
        this.bell(at, top * 2, 0.034, out);
        break;
      case 'press':
        this.thump(at, 62, 0.26, out);
        this.pluck(at, top * 4, 0.012, 0.07, out);
        break;
      case 'depart':
        this.brush(at, 0.2, 0.62, 260, out, 1500);
        this.tone('sine', root, root * 1.5, at, 0.6, this.envelope(at, 0.06, 0.25, 0.4, out));
        break;
      case 'arrive':
        this.brush(at, 0.11, 0.7, 1300, out, 240);
        chord
          .slice(-3)
          .forEach((midi, i) => this.pluck(at + 0.09 * i, frequency(midi + 12), 0.045, 1.5, out));
        break;
      case 'tick':
        this.pluck(at, top * 2, 0.042, 0.1, out);
        break;
      case 'confirm':
        this.pluck(at, top, 0.06, 0.5, out);
        this.pluck(at + 0.09, top * 1.5, 0.055, 0.8, out);
        break;
      case 'undo':
        this.pluck(at, top * 1.5, 0.045, 0.3, out);
        this.pluck(at + 0.08, top, 0.045, 0.5, out);
        break;
      case 'refuse':
        this.thump(at, 92, 0.2, out);
        this.thump(at + 0.12, 78, 0.18, out);
        break;
      case 'page':
        this.brush(at, 0.34, 0.42, 3800, out, 1100);
        break;
      case 'kick':
        this.thump(at, 88, 0.3, out);
        this.brush(at, 0.09, 0.12, 1700, out, 500);
        break;
      case 'score':
        chord.slice(-3).forEach((midi, i) => this.bell(at + 0.07 * i, frequency(midi + 12), 0.05, out));
        break;
      case 'shimmer':
        for (let i = 0; i < 7; i++) this.bell(at + 0.06 * i, top * (2 + i * 0.5), 0.012, out);
        break;
    }
  }
}
