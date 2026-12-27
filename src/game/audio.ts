// Procedural epic dark-medieval orchestral soundtrack & combat SFX using Web Audio API

export type MusicMood = 'title' | 'explore' | 'combat' | 'boss' | 'victory';

const D_MINOR_FREQS: Record<string, number> = {
  D1: 36.71, E1: 41.2, F1: 43.65, G1: 49.0, A1: 55.0, Bb1: 58.27, C2: 65.41, Cs2: 69.3,
  D2: 73.42, E2: 82.41, F2: 87.31, G2: 98.0, A2: 110.0, Bb2: 116.54, C3: 130.81, Cs3: 138.59,
  D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, Bb3: 233.08, C4: 261.63, Cs4: 277.18,
  D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, Bb4: 466.16, C5: 523.25, Cs5: 554.37,
  D5: 587.33,
};

const CHORD_PROGRESSIONS: Record<MusicMood, Array<string[]>> = {
  title: [
    ['D2', 'A2', 'D3', 'F3'],
    ['Bb1', 'F2', 'Bb2', 'D3'],
    ['G1', 'D2', 'G2', 'Bb2'],
    ['A1', 'E2', 'A2', 'Cs3'],
  ],
  explore: [
    ['D2', 'A2', 'F3'],
    ['C2', 'G2', 'E3'],
    ['Bb1', 'F2', 'D3'],
    ['A1', 'E2', 'Cs3'],
  ],
  combat: [
    ['D2', 'A2', 'D3', 'F3'],
    ['Bb1', 'F2', 'D3', 'F3'],
    ['G1', 'D2', 'Bb2', 'D3'],
    ['A1', 'E2', 'Cs3', 'E3'],
  ],
  boss: [
    ['D2', 'A2', 'D3', 'F3', 'A3'],
    ['C2', 'G2', 'C3', 'E3', 'G3'],
    ['Bb1', 'F2', 'Bb2', 'D3', 'F3'],
    ['A1', 'E2', 'A2', 'Cs3', 'E3'],
  ],
  victory: [
    ['D2', 'A2', 'D3', 'Fs3' as unknown as string].map((n) => (n === 'Fs3' ? 'F3' : n)),
    ['Bb1', 'F2', 'Bb2', 'D3'],
    ['C2', 'G2', 'C3', 'E3'],
    ['D2', 'A2', 'D3', 'A3'],
  ],
};

// Fix victory chord to pure heroic D minor -> F -> C -> D5
CHORD_PROGRESSIONS.victory = [
  ['D2', 'A2', 'D3', 'A3'],
  ['F2', 'C3', 'F3', 'A3'],
  ['C2', 'G2', 'C3', 'G3'],
  ['D2', 'A2', 'D3', 'D4'],
];

export class EpicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private mood: MusicMood = 'title';
  private schedulerId: number | null = null;
  private step = 0;
  private started = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.72, this.ctx.currentTime, 0.08);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.42;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.78;
      this.sfxGain.connect(this.masterGain);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.started) {
      this.started = true;
      this.startMusicLoop();
    }
  }

  public setMood(nextMood: MusicMood): void {
    if (this.mood !== nextMood) {
      this.mood = nextMood;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private startMusicLoop(): void {
    if (this.schedulerId !== null) return;
    // 16th-bar orchestral sequencer at ~120bpm eighth-notes (250ms per tick)
    this.schedulerId = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
      this.playMusicTick(this.step);
      this.step = (this.step + 1) % 64;
    }, 240);
  }

  private playMusicTick(step: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const bar = Math.floor(step / 16) % 4;
    const beatInBar = step % 16;
    const chord = CHORD_PROGRESSIONS[this.mood][bar];

    // 1. Orchestral Choir / String Pad swell on each bar start
    if (beatInBar === 0) {
      const dur = 3.9;
      for (const note of chord) {
        const freq = D_MINOR_FREQS[note] || 146.83;
        this.playStringPad(freq, now, dur, this.mood === 'boss' ? 0.09 : 0.07);
      }
      // Epic brass horn swell on bars 0 and 2 in combat/boss/title
      if (this.mood === 'boss' || this.mood === 'combat' || (this.mood === 'title' && bar % 2 === 0)) {
        const hornFreq = D_MINOR_FREQS[chord[0]] * 2;
        this.playBrassHorn(hornFreq, now, 3.2, this.mood === 'boss' ? 0.14 : 0.085);
      }
    }

    // 2. Driving cello/contrabass ostinato
    if (this.mood === 'boss' || this.mood === 'combat') {
      const isEighth = this.mood === 'boss' || beatInBar % 2 === 0;
      if (isEighth) {
        const root = D_MINOR_FREQS[chord[0]];
        const accent = beatInBar % 4 === 0 ? 1.25 : 0.72;
        const octave = beatInBar % 8 === 6 ? 2 : 1;
        this.playCelloPulse(root * octave, now, 0.22, (this.mood === 'boss' ? 0.16 : 0.11) * accent);
      }
    }

    // 3. Timpani / War Drums
    if (this.mood === 'boss') {
      if (beatInBar === 0 || beatInBar === 6 || beatInBar === 8 || beatInBar === 12 || beatInBar === 14) {
        this.playTimpani(beatInBar === 0 ? 62 : 52, now, beatInBar === 0 ? 0.28 : 0.18);
      }
    } else if (this.mood === 'combat') {
      if (beatInBar === 0 || beatInBar === 8 || beatInBar === 12) {
        this.playTimpani(beatInBar === 0 ? 58 : 48, now, beatInBar === 0 ? 0.2 : 0.12);
      }
    } else if (this.mood === 'title' && beatInBar === 0 && bar % 2 === 0) {
      this.playTimpani(55, now, 0.16);
    }

    // 4. Lute / Harp dark medieval arpeggio motif
    const arpPattern = [0, 1, 2, 1, 3 % chord.length, 2, 1, 2];
    if (beatInBar % 2 === 0 && this.mood !== 'boss') {
      const nIdx = arpPattern[(beatInBar / 2) % arpPattern.length];
      const f = (D_MINOR_FREQS[chord[nIdx]] || 220) * (this.mood === 'title' ? 2 : 2);
      this.playHarpPluck(f, now, 0.55, this.mood === 'explore' ? 0.08 : 0.06);
    }

    // 5. Boss soaring lead horn melody
    if (this.mood === 'boss') {
      const melodyMap: Array<Record<number, string>> = [
        { 0: 'D4', 4: 'F4', 8: 'A4', 12: 'G4' },
        { 0: 'E4', 4: 'G4', 8: 'C5', 12: 'A4' },
        { 0: 'F4', 4: 'D4', 8: 'Bb4', 12: 'A4' },
        { 0: 'E4', 8: 'Cs4', 12: 'E4' },
      ];
      const note = melodyMap[bar]?.[beatInBar];
      if (note && D_MINOR_FREQS[note]) {
        this.playBrassHorn(D_MINOR_FREQS[note], now, 0.82, 0.09);
      }
    }
  }

  private playStringPad(freq: number, start: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    osc2.frequency.setValueAtTime(freq * 1.003, start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, start);
    filter.frequency.linearRampToValueAtTime(980, start + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(420, start + dur);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.65);
    gain.gain.linearRampToValueAtTime(vol * 0.72, start + dur * 0.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc.start(start);
    osc2.start(start);
    osc.stop(start + dur + 0.05);
    osc2.stop(start + dur + 0.05);
  }

  private playBrassHorn(freq: number, start: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, start);
    osc2.frequency.setValueAtTime(freq * 0.996, start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(300, start);
    filter.frequency.exponentialRampToValueAtTime(1450, start + 0.35);
    filter.frequency.exponentialRampToValueAtTime(480, start + dur);
    filter.Q.value = 1.6;

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc.start(start);
    osc2.start(start);
    osc.stop(start + dur + 0.05);
    osc2.stop(start + dur + 0.05);
  }

  private playCelloPulse(freq: number, start: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, start);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, start);
    filter.frequency.exponentialRampToValueAtTime(220, start + dur);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private playHarpPluck(freq: number, start: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private playTimpani(freq: number, start: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.6, start);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.65, start + 0.36);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(start);
    osc.stop(start + 0.45);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 320;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.4, start);
      ng.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
      n.connect(f);
      f.connect(ng);
      ng.connect(this.musicGain);
      n.start(start);
      n.stop(start + 0.16);
    }
  }

  // ---- SFX ----
  public playSwordSwing(comboStep: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const base = 600 + comboStep * 180;
    filter.frequency.setValueAtTime(base * 1.6, now);
    filter.frequency.exponentialRampToValueAtTime(base * 0.4, now + 0.18);
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(comboStep >= 3 ? 0.35 : 0.22, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.22);
  }

  public playHit(heavy = false, crit = false): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = crit ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(crit ? 280 : heavy ? 130 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + (heavy ? 0.2 : 0.12));
    g.gain.setValueAtTime(heavy || crit ? 0.38 : 0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.22 : 0.13));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);

    // Metallic ring on crit or heavy
    if (crit || heavy) {
      const m = this.ctx.createOscillator();
      const mg = this.ctx.createGain();
      m.type = 'sine';
      m.frequency.setValueAtTime(crit ? 980 : 620, now);
      m.frequency.exponentialRampToValueAtTime(340, now + 0.18);
      mg.gain.setValueAtTime(crit ? 0.18 : 0.11, now);
      mg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      m.connect(mg);
      mg.connect(this.sfxGain);
      m.start(now);
      m.stop(now + 0.22);
    }
  }

  public playPlayerHurt(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(50, now + 0.24);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playDodge(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(420, now);
    f.frequency.exponentialRampToValueAtTime(1100, now + 0.1);
    f.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.2);
  }

  public playJump(isDouble = false): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDouble ? 240 : 150, now);
    osc.frequency.exponentialRampToValueAtTime(isDouble ? 480 : 290, now + 0.12);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playSkill(kind: 'ember' | 'whirl' | 'seal'): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (kind === 'ember') {
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(1600, now);
        f.frequency.exponentialRampToValueAtTime(220, now + 0.35);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.35, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        src.connect(f);
        f.connect(g);
        g.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.4);
      }
      this.playBrassHorn(220, now, 0.35, 0.15);
    } else if (kind === 'whirl') {
      for (let i = 0; i < 3; i++) {
        window.setTimeout(() => this.playSwordSwing(3), i * 110);
      }
    } else {
      // Sacred cleansing chime
      [587.33, 880, 1174.66].forEach((freq, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);
        g.gain.setValueAtTime(0.18, now + idx * 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.55);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.6);
      });
    }
  }

  public playMedusaHiss(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(2200, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.52);
  }

  public playPetrify(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [95, 134, 190].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + 0.55);
      g.gain.setValueAtTime(0.18, now + i * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.04);
      osc.stop(now + 0.62);
    });
  }

  public playStoneBreak(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(900, now);
    f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.26);
  }

  public playCerberusGrowl(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.linearRampToValueAtTime(64, now + 0.28);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playLevelUp(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 369.99, 440, 587.33];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.085);
      g.gain.setValueAtTime(0.22, now + i * 0.085);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.085 + 0.65);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.085);
      osc.stop(now + i * 0.085 + 0.7);
    });
  }

  public playForgeHammer(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [820, 1480].forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'square' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.7, now + 0.3);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }

  public playChestOpen(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.06);
      g.gain.setValueAtTime(0.18, now + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.45);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.48);
    });
  }

  public playBossRoar(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playTimpani(45, now, 0.45);
    this.playBrassHorn(73.42, now, 1.4, 0.22);
    this.playBrassHorn(110, now + 0.1, 1.3, 0.15);
  }

  public dispose(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
