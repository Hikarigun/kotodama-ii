import { useEffect, useRef } from 'react';
import {
  DEFAULT_GAMEPAD_CONFIG,
  dualSenseEngine,
  type GamepadContext,
} from '@/core/gamepad';
import { useAppStore } from '@/store/useAppStore';
import type { LogicalAction } from '@/types/input';

export function useGamepadNavigation(options: {
  context: GamepadContext;
  hapticsEnabled?: boolean;
  onAction: (action: LogicalAction) => void;
  onRightStickScroll?: (deltaY: number) => void;
}): void {
  const { context, hapticsEnabled = true, onAction, onRightStickScroll } = options;
  const setInputMode = useAppStore((s) => s.setInputMode);
  const setDualsenseConnected = useAppStore((s) => s.setDualsenseConnected);

  const actionRef = useRef(onAction);
  actionRef.current = onAction;

  const scrollRef = useRef(onRightStickScroll);
  scrollRef.current = onRightStickScroll;

  useEffect(() => {
    dualSenseEngine.setContext(context);
  }, [context]);

  useEffect(() => {
    dualSenseEngine.setConfig({ hapticsEnabled });
  }, [hapticsEnabled]);

  useEffect(() => {
    dualSenseEngine.setConnectionListener((connected) => {
      setDualsenseConnected(connected);
    });
    dualSenseEngine.setRightStickScrollListener((deltaY) => {
      scrollRef.current?.(deltaY);
    });

    dualSenseEngine.start(
      { ...DEFAULT_GAMEPAD_CONFIG, hapticsEnabled },
      (action) => actionRef.current(action),
      (mode) => setInputMode(mode),
    );

    const onKeyDown = () => dualSenseEngine.notifyKeyboardInput();
    window.addEventListener('keydown', onKeyDown, { passive: true });

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      dualSenseEngine.setConnectionListener(null);
      dualSenseEngine.setRightStickScrollListener(null);
      dualSenseEngine.stop();
    };
  }, [hapticsEnabled, setDualsenseConnected, setInputMode]);
}
