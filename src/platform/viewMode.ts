import { useSyncExternalStore } from 'react';
import { isTauri } from './tauri';

// The desktop overlay's two views: the full one (rail, strip and panels, docked on the system dock) and the
// COMPACT one — only the fight, cropped to the band the fighters walk on, sitting in the system dock's own row
// in the screen's bottom-right corner. The compact view is the default; the choice is remembered between sessions.
// Desktop only: a browser is always full.

const KEY = 'stb.view.compact.v1';
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return isTauri() && localStorage.getItem(KEY) !== '0';
  } catch {
    return false;
  }
}

let compact = read();

export function isCompactView(): boolean {
  return compact;
}

export function setCompactView(next: boolean): void {
  if (next === compact || (next && !isTauri())) return;
  compact = next;
  try {
    localStorage.setItem(KEY, next ? '1' : '0');
  } catch {
    // not remembered — the view still changes
  }
  listeners.forEach((fn) => fn());
}

/** Call `fn` whenever the view changes; returns the unsubscribe. */
export function onCompactViewChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useCompactView(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    isCompactView,
    () => false,
  );
}

let trayHooked = false;

/** The tray menu's "compact / full view" item (src-tauri/src/tray.rs) toggles this. */
export async function listenToTrayToggle(): Promise<void> {
  if (!isTauri() || trayHooked) return;
  trayHooked = true;
  const { listen } = await import('@tauri-apps/api/event');
  await listen('toggle-compact', () => setCompactView(!compact));
}
