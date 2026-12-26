import { useEffect, useRef } from 'react';
import type { LogicalAction } from '@/types/input';

export interface ShortcutHandlers {
  enabled?: boolean;
  inChallenge?: boolean;
  onPlayCardIndex?: (index: number) => void;
  onAction?: (action: LogicalAction) => void;
}

/**
 * Global keyboard shortcuts aligned with SPEC §7.3:
 * 1–5 play hand cards; 1–4 answer options; E ends turn; Enter/Space confirms;
 * R repeats audio; F toggles furigana; Esc cancels/closes; ? opens help/controls map.
 */
export function useShortcuts(handlers: ShortcutHandlers): void {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const h = ref.current;
      if (h.enabled === false) return;

      const target = event.target as HTMLElement | null;
      const isTextField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (event.key === 'Escape') {
        h.onAction?.('CANCEL');
        return;
      }

      if (isTextField) return;

      if (event.key === '?') {
        event.preventDefault();
        h.onAction?.('TOGGLE_HELP');
        return;
      }

      if (h.inChallenge) {
        if (event.key === '1') h.onAction?.('ANSWER_1');
        else if (event.key === '2') h.onAction?.('ANSWER_2');
        else if (event.key === '3') h.onAction?.('ANSWER_3');
        else if (event.key === '4') h.onAction?.('ANSWER_4');
        else if (event.key === 'r' || event.key === 'R') h.onAction?.('REPEAT_AUDIO');
        else if (event.key === 'f' || event.key === 'F') h.onAction?.('TOGGLE_FURIGANA');
        else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          h.onAction?.('CONFIRM');
        }
        return;
      }

      if (['1', '2', '3', '4', '5'].includes(event.key)) {
        h.onPlayCardIndex?.(Number(event.key) - 1);
      } else if (event.key === 'e' || event.key === 'E') {
        h.onAction?.('END_TURN');
      } else if (event.key === 'r' || event.key === 'R') {
        h.onAction?.('REPEAT_AUDIO');
      } else if (event.key === 'f' || event.key === 'F') {
        h.onAction?.('TOGGLE_FURIGANA');
      } else if (event.key === 'm' || event.key === 'M') {
        h.onAction?.('MINE_WORD');
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        h.onAction?.('CONFIRM');
      } else if (event.key === 'ArrowLeft') {
        h.onAction?.('NAV_LEFT');
      } else if (event.key === 'ArrowRight') {
        h.onAction?.('NAV_RIGHT');
      } else if (event.key === 'ArrowUp') {
        h.onAction?.('NAV_UP');
      } else if (event.key === 'ArrowDown') {
        h.onAction?.('NAV_DOWN');
      }
    };

    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}
