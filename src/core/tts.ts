import type { ITtsEngine } from './contracts';

class WebSpeechTtsEngine implements ITtsEngine {
  private enabled = true;
  private cachedVoice: SpeechSynthesisVoice | null = null;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.cancel();
  }

  private resolveJapaneseVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    if (this.cachedVoice) return this.cachedVoice;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === 'ja-jp' && /google|nanami|haruka|kyoko|otoya/i.test(v.name)) ??
      voices.find((v) => v.lang.toLowerCase() === 'ja-jp') ??
      voices.find((v) => v.lang.toLowerCase().startsWith('ja')) ??
      null;
    if (preferred) this.cachedVoice = preferred;
    return preferred;
  }

  speak(text: string, rate: 0.7 | 0.85 | 1.0 = 0.85): void {
    if (!this.enabled) return;
    const clean = text.trim();
    if (!clean) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = 'ja-JP';
      utterance.rate = rate;
      utterance.pitch = 1.0;
      const voice = this.resolveJapaneseVoice();
      if (voice) utterance.voice = voice;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Gracefully ignore browser speech restrictions
    }
  }

  cancel(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

export const ttsEngine = new WebSpeechTtsEngine();
