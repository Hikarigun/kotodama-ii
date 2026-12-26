import type { ISfxEngine } from './contracts';

export type SfxCue =
  | 'draw'
  | 'attack'
  | 'shield'
  | 'heal'
  | 'crit'
  | 'hit'
  | 'correct'
  | 'wrong'
  | 'victory'
  | 'ui_move'
  | 'ui_confirm';

/**
 * Retro OS 1994 CRT / Card Game Web Audio API synthesizer (SPEC §3).
 * Zero external audio files; subtle, crisp terminal tones; toggleable in settings.
 */
class RetroSfxEngine implements ISfxEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.65;

  configure(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || this.volume <= 0) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainScale = 0.16,
    endFreq?: number,
  ): void {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    const peak = Math.max(0.001, gainScale * this.volume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  play(cue: SfxCue): void {
    const ctx = this.getContext();
    if (!ctx) return;

    switch (cue) {
      case 'ui_move':
        this.tone(ctx, 520, 0, 0.04, 'square', 0.05);
        break;
      case 'ui_confirm':
        this.tone(ctx, 660, 0, 0.05, 'triangle', 0.09);
        this.tone(ctx, 880, 0.04, 0.07, 'triangle', 0.09);
        break;
      case 'draw':
        this.tone(ctx, 320, 0, 0.06, 'triangle', 0.08, 620);
        break;
      case 'correct':
        this.tone(ctx, 523.25, 0, 0.08, 'triangle', 0.12);
        this.tone(ctx, 659.25, 0.07, 0.09, 'triangle', 0.12);
        this.tone(ctx, 783.99, 0.14, 0.14, 'triangle', 0.13);
        break;
      case 'wrong':
        this.tone(ctx, 220, 0, 0.12, 'sawtooth', 0.1, 150);
        this.tone(ctx, 165, 0.11, 0.18, 'sawtooth', 0.1, 110);
        break;
      case 'attack':
        this.tone(ctx, 440, 0, 0.08, 'sawtooth', 0.12, 140);
        this.tone(ctx, 280, 0.05, 0.1, 'square', 0.09, 95);
        break;
      case 'shield':
        this.tone(ctx, 392, 0, 0.1, 'sine', 0.12, 587);
        this.tone(ctx, 587, 0.08, 0.14, 'triangle', 0.1);
        break;
      case 'heal':
        this.tone(ctx, 440, 0, 0.09, 'sine', 0.1);
        this.tone(ctx, 554.37, 0.08, 0.09, 'sine', 0.1);
        this.tone(ctx, 659.25, 0.16, 0.16, 'sine', 0.12);
        break;
      case 'crit':
        this.tone(ctx, 587.33, 0, 0.07, 'square', 0.11);
        this.tone(ctx, 880, 0.06, 0.09, 'square', 0.12);
        this.tone(ctx, 1174.66, 0.13, 0.2, 'triangle', 0.15);
        break;
      case 'hit':
        this.tone(ctx, 170, 0, 0.14, 'sawtooth', 0.14, 65);
        break;
      case 'victory':
        this.tone(ctx, 523.25, 0, 0.1, 'triangle', 0.13);
        this.tone(ctx, 659.25, 0.1, 0.1, 'triangle', 0.13);
        this.tone(ctx, 783.99, 0.2, 0.12, 'triangle', 0.14);
        this.tone(ctx, 1046.5, 0.32, 0.28, 'triangle', 0.16);
        break;
    }
  }
}

export const sfxEngine = new RetroSfxEngine();
