import { useCallback, useEffect, useState } from 'react';
import type { OverviewViewMode } from '../types/dashboard';

const STORAGE_KEY = 'zest-dashboard-view-mode';

export function parseViewMode(raw: string | null | undefined): OverviewViewMode {
  return raw === 'timeline' ? 'timeline' : 'projects';
}

function readInitialViewMode(): OverviewViewMode {
  try {
    return parseViewMode(localStorage.getItem(STORAGE_KEY));
  } catch {
    return 'projects';
  }
}

export function useViewMode(): {
  viewMode: OverviewViewMode;
  setViewMode: (mode: OverviewViewMode) => void;
} {
  const [viewMode, setViewModeState] = useState<OverviewViewMode>(readInitialViewMode);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, viewMode);
    } catch {
      // ignore storage errors in restricted environments
    }
  }, [viewMode]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      setViewModeState(parseViewMode(event.newValue));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setViewMode = useCallback((mode: OverviewViewMode) => {
    setViewModeState(mode);
  }, []);

  return {
    viewMode,
    setViewMode
  };
}
