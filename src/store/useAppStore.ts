import { create } from 'zustand';
import type { DatasetManifest } from '@/types/content';
import type { InputMode } from '@/types/input';
import type { MainTab, ThemeId } from '@/types/theme';

interface AppState {
  activeTab: MainTab;
  theme: ThemeId;
  scanlines: boolean;
  inputMode: InputMode;
  dualsenseConnected: boolean;
  manifest: DatasetManifest | null;
  dbReady: boolean;
  setActiveTab: (tab: MainTab) => void;
  setTheme: (theme: ThemeId) => void;
  setScanlines: (enabled: boolean) => void;
  setInputMode: (mode: InputMode) => void;
  setDualsenseConnected: (connected: boolean) => void;
  setManifest: (manifest: DatasetManifest) => void;
  setDbReady: (ready: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'expedition',
  theme: 'os1994-green',
  scanlines: true,
  inputMode: 'keyboard',
  dualsenseConnected: false,
  manifest: null,
  dbReady: false,
  setActiveTab: (activeTab) => set({ activeTab }),
  setTheme: (theme) => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
    set({ theme });
  },
  setScanlines: (scanlines) => set({ scanlines }),
  setInputMode: (inputMode) => set({ inputMode }),
  setDualsenseConnected: (dualsenseConnected) => set({ dualsenseConnected }),
  setManifest: (manifest) => set({ manifest }),
  setDbReady: (dbReady) => set({ dbReady }),
}));
