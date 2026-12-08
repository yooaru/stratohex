import type { ArenaEvent } from '../engine/types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicMuted = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicIntense = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  public toggleMusic(): boolean {
    this.musicMuted = !this.musicMuted;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : 0.24, this.ctx.currentTime, 0.05);
    }
    return this.musicMuted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      if (!this.ctx) {
        this.ctx = new Ctor();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.005;
        comp.release.value = 0.14;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.9;

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicMuted ? 0 : 0.24;

        this.musicGain.connect(comp);
        comp.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        // Pre-bake 1s reusable white-noise buffer for crisp whooshes, cracks & impacts
        const sampleRate = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, sampleRate, sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore if AudioContext unavailable
    }
  }

  public setMatchMusicState(playing: boolean, intense = false): void {
    this.musicIntense = intense;
    if (playing && !this.musicTimer) {
      this.startMusicLoop();
    } else if (!playing && this.musicTimer !== null) {
      this.stopMusicLoop();
    }
  }

  private startMusicLoop(): void {
    if (typeof window === 'undefined') return;
    this.musicStep = 0;
    const stepMs = 119; // ~126 BPM 16th-note pulse
    this.musicTimer = window.setInterval(() => {
      if (this.muted || this.musicMuted || !this.ctx || !this.musicGain) return;
      if (this.ctx.state !== 'running') return;
      this.scheduleMusicStep(this.musicStep);
      this.musicStep = (this.musicStep + 1) % 32;
    }, stepMs);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleMusicStep(step: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime + 0.01;

    // 4-on-the-floor tight electronic kick on quarter beats (0, 4, 8, 12...)
    if (step % 4 === 0) {
      this.musicKick(now);
    }

    // Crisp offbeat hi-hat
    if (step % 4 === 2 || (this.musicIntense && step % 2 === 1)) {
      this.musicHat(now, step % 4 === 2 ? 0.14 : 0.06);
    }

    // Driving esports bassline (D minor / F major energetic progression)
    const bassNotes = [73.42, 73.42, 87.31, 82.41, 65.41, 65.41, 73.42, 98.0];
    if (step % 2 === 0) {
      const freq = bassNotes[Math.floor(step / 4) % bassNotes.length];
      const octaveBoost = step % 4 === 2 ? 2 : 1;
      this.musicSynthNote(now, freq * octaveBoost, 0.11, 'sawtooth', 0.22, 680);
    }

    // Shimmering cyberpunk arpeggio lead
    const arpScale = [293.66, 349.23, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0];
    if (this.musicIntense || step % 2 === 1) {
      const arpFreq = arpScale[(step + Math.floor(step / 8) * 2) % arpScale.length];
      this.musicSynthNote(
        now,
        this.musicIntense ? arpFreq * 2 : arpFreq,
        0.09,
        'triangle',
        this.musicIntense ? 0.13 : 0.09,
        2400,
      );
    }
  }

  private musicKick(time: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);
    gain.gain.setValueAtTime(0.42, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.13);
  }

  private musicHat(time: number, vol: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7800;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.045);
  }

  private musicSynthNote(
    time: number,
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    cutoff: number,
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(220, cutoff * 0.35), time + dur);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  public playUiClick(pitch = 680): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    this.tone(pitch, 0.045, 'triangle', 0.075);
    this.tone(pitch * 1.5, 0.035, 'sine', 0.045, 0.012);
  }

  public handleEvent(event: ArenaEvent): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    switch (event.type) {
      case 'countdown_tick':
        if (event.value === 1) {
          this.tone(880, 0.14, 'triangle', 0.16);
          this.tone(1318.5, 0.18, 'sine', 0.12, 0.03);
        } else {
          this.tone(587.3, 0.11, 'triangle', 0.14);
          this.tone(293.6, 0.09, 'sine', 0.08);
        }
        break;
      case 'jump':
        this.sweep(240, 560, 0.11, 'sine', 0.12);
        this.noiseBurst(0.05, 1800, 'bandpass', 0.04);
        break;
      case 'land':
        this.sweep(150, 62, 0.07, 'sine', 0.08);
        this.noiseBurst(0.04, 700, 'lowpass', 0.045);
        break;
      case 'bounce':
        this.sweep(260, 1180, 0.24, 'sine', 0.17);
        this.tone(587.3, 0.16, 'triangle', 0.1, 0.04);
        this.tone(880, 0.2, 'triangle', 0.12, 0.09);
        this.noiseBurst(0.14, 2400, 'bandpass', 0.07);
        break;
      case 'dash':
        this.noiseBurst(0.16, 2600, 'bandpass', 0.14);
        this.sweep(520, 180, 0.14, 'sawtooth', 0.09);
        this.sweep(140, 52, 0.11, 'sine', 0.15);
        break;
      case 'bump':
        if (event.reflected) {
          this.tone(987.7, 0.1, 'sine', 0.15);
          this.tone(1479.9, 0.16, 'triangle', 0.14, 0.04);
        } else {
          this.sweep(165, 44, 0.18, 'sine', 0.22);
          this.noiseBurst(0.1, 1400, 'bandpass', 0.13);
          this.tone(392, 0.07, 'triangle', 0.09, 0.015);
        }
        break;
      case 'tile_crack': {
        const base = event.deck === 0 ? 640 : event.deck === 1 ? 520 : 410;
        this.tone(base, 0.04, 'triangle', 0.042);
        this.noiseBurst(0.035, 3400, 'highpass', 0.032);
        break;
      }
      case 'reforge':
        this.tone(1046.5, 0.09, 'sine', 0.13);
        this.tone(1567.98, 0.14, 'triangle', 0.12, 0.045);
        break;
      case 'callout':
        this.tone(659.25, 0.11, 'triangle', 0.14, 0);
        this.tone(987.77, 0.16, 'sine', 0.15, 0.06);
        break;
      case 'shard':
        this.tone(783.99, 0.09, 'sine', 0.14, 0);
        this.tone(1046.5, 0.11, 'sine', 0.14, 0.055);
        this.tone(1318.5, 0.15, 'triangle', 0.12, 0.11);
        this.tone(1567.98, 0.2, 'sine', 0.09, 0.165);
        break;
      case 'powerup':
        this.tone(587.3, 0.09, 'triangle', 0.15, 0);
        this.tone(880, 0.11, 'triangle', 0.15, 0.055);
        this.tone(1174.6, 0.16, 'sine', 0.16, 0.11);
        this.tone(1760, 0.22, 'sine', 0.1, 0.16);
        break;
      case 'sky_event':
        this.sweep(220, 660, 0.22, 'sawtooth', 0.1);
        this.tone(440, 0.16, 'triangle', 0.11, 0.08);
        this.tone(659.25, 0.24, 'triangle', 0.12, 0.18);
        break;
      case 'meteor_impact':
        this.sweep(130, 34, 0.34, 'sine', 0.26);
        this.noiseBurst(0.28, 620, 'lowpass', 0.18);
        break;
      case 'eliminated':
        this.sweep(420, 88, 0.36, 'sawtooth', 0.14);
        this.sweep(210, 52, 0.38, 'sine', 0.16);
        break;
      case 'round_end':
        this.tone(523.25, 0.12, 'triangle', 0.15, 0);
        this.tone(659.25, 0.12, 'triangle', 0.15, 0.09);
        this.tone(783.99, 0.15, 'triangle', 0.16, 0.18);
        this.tone(1046.5, 0.38, 'sine', 0.2, 0.28);
        this.tone(1318.5, 0.35, 'triangle', 0.12, 0.32);
        break;
    }
  }

  private getDest(): AudioNode | null {
    return this.masterGain ?? this.ctx?.destination ?? null;
  }

  private noiseBurst(
    durationSec: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    volume: number,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const dest = this.getDest();
    if (!dest) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(now);
      src.stop(now + durationSec + 0.02);
    } catch {
      // Ignore
    }
  }

  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
  ): void {
    if (!this.ctx) return;
    const dest = this.getDest();
    if (!dest) return;
    try {
      const now = this.ctx.currentTime + delaySec;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.value = type === 'sawtooth' ? 2200 : 6000;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Ignore
    }
  }

  private sweep(
    startFreq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
  ): void {
    if (!this.ctx) return;
    const dest = this.getDest();
    if (!dest) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(32, endFreq), now + durationSec);
      filter.type = 'lowpass';
      filter.frequency.value = type === 'sawtooth' ? 2000 : 5000;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Ignore
    }
  }
}
