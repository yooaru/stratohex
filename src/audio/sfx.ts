import type { ArenaEvent } from '../engine/types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      if (!this.ctx) this.ctx = new Ctor();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore if AudioContext unavailable
    }
  }

  public handleEvent(event: ArenaEvent): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    switch (event.type) {
      case 'countdown_tick':
        this.tone(event.value === 1 ? 880 : 587, 0.1, 'triangle', 0.15);
        break;
      case 'jump':
        this.sweep(280, 560, 0.11, 'sine', 0.12);
        break;
      case 'bounce':
        this.sweep(320, 1020, 0.22, 'sine', 0.16);
        this.tone(880, 0.12, 'triangle', 0.1, 0.08);
        break;
      case 'dash':
        this.sweep(640, 220, 0.14, 'sawtooth', 0.11);
        break;
      case 'bump':
        this.sweep(190, 90, 0.16, 'square', 0.16);
        this.tone(420, 0.06, 'triangle', 0.1, 0.02);
        break;
      case 'tile_crack':
        this.tone(event.deck === 0 ? 520 : event.deck === 1 ? 440 : 370, 0.045, 'triangle', 0.045);
        break;
      case 'shard':
        this.tone(784, 0.08, 'sine', 0.14, 0);
        this.tone(1046, 0.11, 'sine', 0.14, 0.06);
        this.tone(1318, 0.14, 'triangle', 0.12, 0.12);
        break;
      case 'powerup':
        this.tone(587, 0.08, 'triangle', 0.15, 0);
        this.tone(880, 0.1, 'triangle', 0.15, 0.06);
        this.tone(1175, 0.16, 'sine', 0.16, 0.12);
        break;
      case 'sky_event':
        this.tone(440, 0.12, 'sawtooth', 0.12, 0);
        this.tone(660, 0.18, 'sawtooth', 0.13, 0.11);
        break;
      case 'meteor_impact':
        this.sweep(150, 48, 0.28, 'sawtooth', 0.18);
        break;
      case 'eliminated':
        this.sweep(360, 95, 0.34, 'sawtooth', 0.15);
        break;
      case 'round_end':
        this.tone(523, 0.11, 'triangle', 0.14, 0);
        this.tone(659, 0.11, 'triangle', 0.14, 0.1);
        this.tone(784, 0.14, 'triangle', 0.15, 0.2);
        this.tone(1046, 0.3, 'sine', 0.18, 0.31);
        break;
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
    try {
      const now = this.ctx.currentTime + delaySec;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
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
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Ignore
    }
  }
}
