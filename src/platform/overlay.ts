import type { Window } from '@tauri-apps/api/window';
import { isLinuxWebview, isTauri } from './tauri';
import { startInputRegion } from './inputRegion';
import { isCompactView, listenToTrayToggle, onCompactViewChange } from './viewMode';
import { COMPACT, FULL } from '@/game/layout';

// STB's window: transparent, borderless, always on top, living in the system dock's row (docs/DISENO.md §8).
// - Compact view: a band in the dock's own row, level with it, from the screen's left edge to its right edge; the
//   dock sits on top of its middle, so it reads as one bar (game/layout COMPACT).
// - Full view: the whole strip, centred and sitting right on top of the dock, with its band reserved so maximized
//   windows stop above it (Linux: _NET_WM_STRUT, src-tauri/src/dock.rs).
// Clicks only land on what is drawn; everything else falls through to the desktop (Linux: X11 input shape,
// platform/inputRegion.ts). Does nothing in a plain browser.

/** If the system dock's height can't be read: about the Ubuntu Dock's reserved row. */
const FALLBACK_DOCK_GAP = 80;

let started = false;

export async function startOverlay(): Promise<void> {
  if (!isTauri() || started) return;
  started = true;
  document.documentElement.style.background = 'transparent';
  document.body.style.background = 'transparent';

  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const { invoke } = await import('@tauri-apps/api/core');
  const win = getCurrentWindow();
  const linux = isLinuxWebview();
  const gap = linux ? await readDockGap(invoke) : FALLBACK_DOCK_GAP;

  const apply = async (): Promise<void> => {
    const compact = isCompactView();
    await place(win, compact, gap);
    // The compact band lives in the dock's own row, already kept free; the full strip reserves its own band.
    if (linux) await invoke('set_strip_strut', { strip: compact ? null : [0, 0, Math.round(FULL.width)] });
  };

  try {
    await apply();
    await win.setAlwaysOnTop(true);
    await win.show();
    // GTK can drop a resize asked for while the window is still hidden: once it is up, size it again
    await apply();
    if (linux) {
      await win.setIgnoreCursorEvents(false);
      const root = document.getElementById('root');
      const isBackground = (el: Element | null): boolean =>
        el === null || el === root || el === document.body || el === document.documentElement || el.id === 'stb-root';
      startInputRegion(isBackground, (rects) => invoke('set_input_region', { rects }));
    }
    onCompactViewChange(() => void apply().catch(() => {}));
    await listenToTrayToggle();
  } finally {
    await win.show().catch(() => {});
  }
}

async function readDockGap(invoke: (cmd: string) => Promise<unknown>): Promise<number> {
  try {
    const gap = await invoke('dock_gap');
    return typeof gap === 'number' && gap >= 0 ? gap : FALLBACK_DOCK_GAP;
  } catch {
    return FALLBACK_DOCK_GAP;
  }
}

/** Size and place the window for a view on the monitor it is on. */
async function place(win: Window, compact: boolean, dockGap: number): Promise<void> {
  const { currentMonitor, LogicalSize, PhysicalPosition } = await import('@tauri-apps/api/window');
  const mon = await currentMonitor();
  if (mon === null) return;
  const scale = await win.scaleFactor();
  const bottom = mon.position.y + mon.size.height;
  const [w, h, x, y] = compact
    ? [
        mon.size.width / scale - 2 * COMPACT.rightGap,
        COMPACT.height,
        mon.position.x + Math.round(COMPACT.rightGap * scale),
        bottom - Math.round((COMPACT.height + COMPACT.bottomGap) * scale),
      ]
    : [
        FULL.width,
        FULL.height,
        mon.position.x + Math.round((mon.size.width - FULL.width * scale) / 2),
        bottom - Math.round((dockGap + FULL.height) * scale),
      ];
  // The window manager can drop a move that arrives while it is still applying the resize: move, resize, move
  // again, and check where the window ended up (a few tries, a moment apart).
  for (let i = 0; i < 4; i++) {
    await win.setPosition(new PhysicalPosition(x, y));
    await win.setSize(new LogicalSize(w, h));
    await win.setPosition(new PhysicalPosition(x, y));
    await new Promise((r) => window.setTimeout(r, 120));
    const at = await win.outerPosition();
    if (Math.abs(at.x - x) <= 2 && Math.abs(at.y - y) <= 2) return;
  }
}
