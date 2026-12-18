/**
 * Full Adaptive Music, Combat/Movement SFX, and Public-Domain Wildlife Voice Engine.
 * - Adaptive Nordic-orchestral dark-fantasy music across title, loading, cutscene, explore, combat, boss, victory, defeat.
 * - Surface-aware footsteps (grass, stone, water, ash) synced to movement.
 * - Real Public Domain / CC0 animal voice recordings (/audio/crow.mp3, raven.mp3, sparrow.mp3, insect.mp3)
 *   plus articulated squirrel chatter & beetle scuttle with stereo spatial panning and cooldowns.
 */

export type MusicMode =
  | 'title'
  | 'loading'
  | 'cutscene'
  | 'explore'
  | 'combat'
  | 'boss'
  | 'victory'
  | 'defeat';

export type FootstepSurface = 'grass' | 'stone' | 'water' | 'ash';
export type AnimalVoiceKind = 'crow' | 'raven' | 'sparrow' | 'squirrel' | 'insect' | 'beetle';

const ANIMAL_FILES: Record<'crow' | 'raven' | 'sparrow' | 'insect', string> = {
  crow: `${import.meta.env.BASE_URL}audio/crow.mp3`,
  raven: `${import.meta.env.BASE_URL}audio/raven.mp3`,
  sparrow: `${import.meta.env.BASE_URL}audio/sparrow.mp3`,
  insect: `${import.meta.env.BASE_URL}audio/insect.mp3`,
};

// D Dorian / D Minor Nordic pitch frequencies (Hz)
const D2 = 73.42;
const F2 = 87.31;
const G2 = 98.0;
const A2 = 110.0;
const Bb2 = 116.54;
const C3 = 130.81;
const D3 = 146.83;
const E3 = 164.81;
const F3 = 174.61;
const G3 = 196.0;
const A3 = 220.0;
const C4 = 261.63;
const D4 = 293.66;
const E4 = 329.63;
const F4 = 349.23;
const A4 = 440.0;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientWindGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private animalBuffers = new Map<string, AudioBuffer>();
  private loadingBuffers = false;
  private muted = false;
  private musicMode: MusicMode = 'title';
  private musicTimer: number | null = null;
  private musicStep = 0;

  private animalCooldowns = new Map<AnimalVoiceKind, number>();

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.06);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicMode(mode: MusicMode) {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    this.musicStep = 0;
    if (this.ambientWindGain && this.ctx) {
      const windLevel =
        mode === 'explore'
          ? 0.042
          : mode === 'title' || mode === 'cutscene'
            ? 0.025
            : mode === 'combat' || mode === 'boss'
              ? 0.018
              : 0.008;
      this.ambientWindGain.gain.setTargetAtTime(windLevel, this.ctx.currentTime, 0.4);
    }
  }

  public unlock() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 5;
      comp.attack.value = 0.005;
      comp.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.9;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.36;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.85;

      this.musicGain.connect(comp);
      this.sfxGain.connect(comp);
      comp.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.startAmbientWind();
      this.startMusicSequencer();
      void this.preloadAnimalBuffers();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private async preloadAnimalBuffers() {
    if (this.loadingBuffers || !this.ctx) return;
    this.loadingBuffers = true;
    const entries = Object.entries(ANIMAL_FILES) as Array<
      ['crow' | 'raven' | 'sparrow' | 'insect', string]
    >;
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok || !this.ctx) return;
          const arr = await res.arrayBuffer();
          const decoded = await this.ctx.decodeAudioData(arr);
          this.animalBuffers.set(key, decoded);
        } catch {
          // Graceful fallback if offline/blocked
        }
      }),
    );
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2.0;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private startAmbientWind() {
    if (!this.ctx || !this.noiseBuffer || !this.musicGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 380;
    filter.Q.value = 1.4;

    // Slow wind gust LFO
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 170;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.ambientWindGain = this.ctx.createGain();
    this.ambientWindGain.gain.value = 0.024;

    src.connect(filter);
    filter.connect(this.ambientWindGain);
    this.ambientWindGain.connect(this.musicGain);
    src.start();
  }

  private startMusicSequencer() {
    if (this.musicTimer !== null) return;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
      this.tickMusicStep();
    }, 360);
  }

  private tickMusicStep() {
    const ctx = this.ctx;
    const out = this.musicGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const step = this.musicStep++;

    if (this.musicMode === 'title') {
      // Majestic Nordic horn/cello pad + delicate harp arpeggio
      const bassRoots = [D2, D2, Bb2 * 0.5, C3 * 0.5];
      if (step % 8 === 0) {
        const root = bassRoots[Math.floor(step / 8) % bassRoots.length];
        this.playPadVoice(root, 2.9, 0.16, 360);
        this.playPadVoice(root * 1.5, 2.7, 0.08, 520);
      }
      const harpNotes = [D3, A3, D4, F4, E4, A3, C4, E4];
      if (step % 2 === 0) {
        const note = harpNotes[(step / 2) % harpNotes.length];
        this.playPluckVoice(note, 0.85, 0.075);
      }
    } else if (this.musicMode === 'loading') {
      // Rising suspense war-drums & deep fifth drone
      if (step % 4 === 0) {
        this.playWarDrum(0.24, 62);
      }
      if (step % 4 === 2) {
        this.playWarDrum(0.14, 78);
      }
      if (step % 8 === 0) {
        this.playPadVoice(D2, 2.8, 0.2, 420);
        this.playPadVoice(A2, 2.6, 0.12, 620);
      }
    } else if (this.musicMode === 'cutscene') {
      const chords = [
        [D2, A2, F3],
        [C3 * 0.5, G2, E3],
        [Bb2 * 0.5, F2, D3],
        [A2 * 0.5, E3 * 0.5, C3],
      ];
      if (step % 8 === 0) {
        const ch = chords[Math.floor(step / 8) % chords.length];
        this.playPadVoice(ch[0], 2.9, 0.18, 380);
        this.playPadVoice(ch[1], 2.8, 0.11, 560);
        this.playPadVoice(ch[2], 2.6, 0.09, 760);
      }
      if (step % 4 === 0) this.playWarDrum(0.15, 58);
    } else if (this.musicMode === 'explore') {
      // Open-world pastoral Dorian lute & gentle distant strings
      const roots = [D2, G2, A2, F2];
      if (step % 12 === 0) {
        const r = roots[Math.floor(step / 12) % roots.length];
        this.playPadVoice(r, 3.8, 0.11, 310);
      }
      const motif = [D4, E4, F4, A4, F4, E4, D4, C4];
      if (step % 3 === 0 && (step % 9 !== 6)) {
        const n = motif[Math.floor(step / 3) % motif.length];
        this.playPluckVoice(n, 0.9, 0.065);
      }
    } else if (this.musicMode === 'combat') {
      // Driving war-drum ostinato + aggressive low brass pulse
      const bass = [D2, D2, F2, E3 * 0.5, D2, D2, C3 * 0.5, A2 * 0.5];
      this.playWarDrum(step % 2 === 0 ? 0.28 : 0.16, step % 4 === 0 ? 54 : 74);
      if (step % 2 === 0) {
        const b = bass[Math.floor(step / 2) % bass.length];
        this.playPadVoice(b, 0.65, 0.19, 680);
      }
      if (step % 4 === 0) {
        const stab = [D3, F3, A3, G3][Math.floor(step / 4) % 4];
        this.playPluckVoice(stab, 0.4, 0.1);
      }
    } else if (this.musicMode === 'boss') {
      // Malakor epic boss theme: double-time drums, minor-second tension, choir-like fifths
      this.playWarDrum(step % 2 === 0 ? 0.34 : 0.22, step % 2 === 0 ? 48 : 72);
      if (step % 4 === 0) {
        const root = step % 16 < 8 ? D2 : Bb2 * 0.5;
        this.playPadVoice(root, 1.4, 0.22, 820);
        this.playPadVoice(root * 1.498, 1.35, 0.14, 1100);
      }
      if (step % 2 === 1) {
        const lead = [D4, F4, E4, C4, A3, Bb2 * 2][step % 6];
        this.playPluckVoice(lead, 0.36, 0.1);
      }
    } else if (this.musicMode === 'victory') {
      if (step % 12 === 0) {
        this.playPadVoice(D3, 3.6, 0.16, 900);
        this.playPadVoice(A3, 3.4, 0.11, 1200);
        this.playPluckVoice(D4, 1.4, 0.1);
      }
    } else if (this.musicMode === 'defeat') {
      if (step % 12 === 0) {
        this.playPadVoice(D2, 4.0, 0.18, 240);
        this.playPadVoice(F3 * 0.5, 3.5, 0.08, 320);
      }
    }
    void now;
  }

  private playPadVoice(freq: number, dur: number, vol: number, cutoff: number) {
    const ctx = this.ctx;
    const out = this.musicGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.004, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff * 0.65, now);
    filter.frequency.linearRampToValueAtTime(cutoff, now + dur * 0.35);
    filter.frequency.exponentialRampToValueAtTime(cutoff * 0.5, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + Math.min(0.45, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
  }

  private playPluckVoice(freq: number, dur: number, vol: number) {
    const ctx = this.ctx;
    const out = this.musicGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 5.0, now);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.4, now + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  }

  private playWarDrum(vol: number, baseFreq: number) {
    const ctx = this.ctx;
    const out = this.musicGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 1.9, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.24);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.3);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 320;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.22, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      src.connect(f);
      f.connect(ng);
      ng.connect(out);
      src.start(now);
      src.stop(now + 0.12);
    }
  }

  private ready(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state === 'suspended') return null;
    return this.ctx;
  }

  private sfxDest(): AudioNode | null {
    return this.sfxGain ?? this.ctx?.destination ?? null;
  }

  public playUiClick() {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.07);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playStartHorn() {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    for (const [f, amp] of [
      [73.42, 0.22],
      [146.83, 0.16],
      [220.0, 0.1],
    ] as Array<[number, number]>) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 0.96, now);
      osc.frequency.linearRampToValueAtTime(f, now + 0.28);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, now);
      filter.frequency.linearRampToValueAtTime(920, now + 0.55);
      filter.frequency.exponentialRampToValueAtTime(240, now + 1.8);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
      osc.connect(filter);
      filter.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 1.9);
    }
  }

  public playFootstep(surface: FootstepSurface, running: boolean) {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    const jitter = 0.9 + Math.random() * 0.2;
    if (surface === 'stone') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(640 * jitter, now);
      filter.Q.value = 1.6;
    } else if (surface === 'water') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450 * jitter, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + 0.16);
      filter.Q.value = 1.1;
    } else if (surface === 'ash') {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1100 * jitter, now);
    } else {
      // grass
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(460 * jitter, now);
      filter.Q.value = 0.9;
    }

    const dur = surface === 'water' ? 0.17 : 0.09;
    const vol = (running ? 0.11 : 0.065) * (surface === 'stone' ? 1.15 : 1.0);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(now, Math.random() * 0.5, dur + 0.02);

    // Subtle low heel thud
    const heel = ctx.createOscillator();
    heel.type = 'sine';
    heel.frequency.setValueAtTime(surface === 'stone' ? 125 * jitter : 88 * jitter, now);
    heel.frequency.exponentialRampToValueAtTime(42, now + 0.065);
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(running ? 0.08 : 0.045, now);
    hg.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    heel.connect(hg);
    hg.connect(dest);
    heel.start(now);
    heel.stop(now + 0.08);
  }

  public playAnimalVoice(kind: AnimalVoiceKind, pan = 0, distance = 6) {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest) return;

    const nowMs = performance.now();
    const minCd =
      kind === 'insect' ? 1800 : kind === 'beetle' ? 1600 : kind === 'squirrel' ? 2200 : 2400;
    const prev = this.animalCooldowns.get(kind) ?? 0;
    if (nowMs - prev < minCd) return;
    this.animalCooldowns.set(kind, nowMs);

    const distGain = Math.max(0.12, Math.min(1.0, 1 - distance / 34));
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.9, Math.min(0.9, pan));
    panner.connect(dest);

    const now = ctx.currentTime;

    if (kind === 'crow' || kind === 'raven' || kind === 'sparrow' || kind === 'insect') {
      const buf = this.animalBuffers.get(kind);
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = 0.94 + Math.random() * 0.14;
        const g = ctx.createGain();
        const baseVol = kind === 'insect' ? 0.3 : kind === 'sparrow' ? 0.42 : 0.48;
        g.gain.setValueAtTime(baseVol * distGain, now);
        src.connect(g);
        g.connect(panner);
        src.start(now);
        return;
      }
    }

    // Procedural Squirrel chatter (ch-ch-ch-chirr!) or fallback bird/beetle voices
    if (kind === 'squirrel') {
      const pulses = 4 + Math.floor(Math.random() * 3);
      for (let i = 0; i < pulses; i++) {
        const t = now + i * 0.085;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        const f0 = 2300 + Math.random() * 550;
        osc.frequency.setValueAtTime(f0, t);
        osc.frequency.exponentialRampToValueAtTime(f0 * 0.62, t + 0.055);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.16 * distGain, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
        osc.connect(g);
        g.connect(panner);
        osc.start(t);
        osc.stop(t + 0.065);
      }
    } else if (kind === 'beetle') {
      if (!this.noiseBuffer) return;
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.045;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 3400 + i * 420;
        f.Q.value = 3.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.08 * distGain, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
        src.connect(f);
        f.connect(g);
        g.connect(panner);
        src.start(t, Math.random() * 0.3, 0.04);
      }
    } else if (kind === 'sparrow') {
      for (let i = 0; i < 2; i++) {
        const t = now + i * 0.12;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(3200, t);
        osc.frequency.exponentialRampToValueAtTime(4400, t + 0.05);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.12 * distGain, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
        osc.connect(g);
        g.connect(panner);
        osc.start(t);
        osc.stop(t + 0.08);
      }
    }
  }

  public playSlash(comboStep: number) {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const baseFreq = 620 + comboStep * 220;
    filter.frequency.setValueAtTime(baseFreq * 1.8, now);
    filter.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.16);
    filter.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 0.2);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340 + comboStep * 95, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.11);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.06, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(og);
    og.connect(dest);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playHeavySlam() {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.42);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.46);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.35);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(dest);
    src.start(now);
    src.stop(now + 0.38);
  }

  public playHit(heavy = false) {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(heavy ? 180 : 250, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + (heavy ? 0.16 : 0.1));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(heavy ? 900 : 1200, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.28 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.17 : 0.11));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playShieldBlock() {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playParry() {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const freqs = [980, 1470, 2210];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.45);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.48);
    }
  }

  public playDodge() {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(900, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + 0.17);
  }

  public playWrath() {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.45);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.56);
  }

  public playBrazier() {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const notes = [220, 330, 440, 660];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.05);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, now + idx * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65 + idx * 0.05);
      osc.connect(g);
      g.connect(dest);
      osc.start(now + idx * 0.05);
      osc.stop(now + 0.72 + idx * 0.05);
    });
  }

  public playPlayerHurt() {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playBossRoar() {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(82, now);
    osc.frequency.linearRampToValueAtTime(52, now + 0.85);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    osc.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.95);
  }

  public playCinematicCue(step: number) {
    const ctx = this.ready();
    const dest = this.sfxDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const roots = [65.41, 73.42, 82.41, 98.0];
    const base = roots[step % roots.length];
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.linearRampToValueAtTime(420, now + 0.7);
    filter.frequency.exponentialRampToValueAtTime(120, now + 2.6);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.7);

    osc.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 2.75);
  }

  public dispose() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
