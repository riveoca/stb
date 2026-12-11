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
// The window manager may move or shrink the window behind our back — above all on waking from suspend, when the
// monitor goes away and comes back — so a watchdog puts it back: on waking (the clock jumps), when the window is
// moved, resized or rescaled, and every few seconds anyway.

/** If the system dock's height can't be read: about the Ubuntu Dock's reserved row. */
const FALLBACK_DOCK_GAP = 80;
/** How often the watchdog checks where the window is. */
const WATCH_MS = 3000;
/** A tick this late means the machine slept. */
const SLEPT_MS = 10_000;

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
  let gap = linux ? await readDockGap(invoke) : FALLBACK_DOCK_GAP;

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
    watch(win, async (woke) => {
      // after a sleep the dock may have changed (or not be back yet): read it again
      if (woke && linux) gap = await readDockGap(invoke);
      if (woke || !(await isPlaced(win, isCompactView(), gap))) {
        await apply();
        await win.setAlwaysOnTop(true);
      }
    });
    await listenToTrayToggle();
  } finally {
    await win.show().catch(() => {});
  }
}

/** Run `check` on waking from sleep (several times, while the screen settles), when the window is moved, resized or
 *  rescaled, and every WATCH_MS. One at a time. */
function watch(win: Window, check: (woke: boolean) => Promise<void>): void {
  let busy = false;
  let again = false;
  const run = async (woke: boolean): Promise<void> => {
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      await check(woke);
    } catch {
      // the monitor can be missing for a moment while waking: the next tick tries again
    } finally {
      busy = false;
    }
    if (again) {
      again = false;
      void run(false);
    }
  };
  let last = Date.now();
  window.setInterval(() => {
    const now = Date.now();
    const slept = now - last > SLEPT_MS;
    last = now;
    if (slept) for (const ms of [0, 1500, 4000, 10_000]) window.setTimeout(() => void run(true), ms);
    else void run(false);
  }, WATCH_MS);
  let soon: number | undefined;
  const later = (): void => {
    window.clearTimeout(soon);
    soon = window.setTimeout(() => void run(false), 400);
  };
  void win.onMoved(later);
  void win.onResized(later);
  void win.onScaleChanged(later);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') later();
  });
}

async function readDockGap(invoke: (cmd: string) => Promise<unknown>): Promise<number> {
  try {
    const gap = await invoke('dock_gap');
    return typeof gap === 'number' && gap >= 0 ? gap : FALLBACK_DOCK_GAP;
  } catch {
    return FALLBACK_DOCK_GAP;
  }
}

/** Where the window should be for a view: logical size, physical position; null while there is no monitor. */
async function target(compact: boolean, dockGap: number): Promise<[number, number, number, number] | null> {
  const { currentMonitor, primaryMonitor } = await import('@tauri-apps/api/window');
  // a window pushed off every screen has no current monitor: go back to the main one
  const mon = (await currentMonitor()) ?? (await primaryMonitor());
  if (mon === null || mon.size.width <= 0) return null;
  const scale = mon.scaleFactor;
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
  return [w, h, x, y];
}

/** Whether the window is where it should be (within a couple of pixels). */
async function isPlaced(win: Window, compact: boolean, dockGap: number): Promise<boolean> {
  const t = await target(compact, dockGap);
  if (t === null) return true;
  const [w, h, x, y] = t;
  const [at, size, scale] = await Promise.all([win.outerPosition(), win.innerSize(), win.scaleFactor()]);
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= 2;
  return near(at.x, x) && near(at.y, y) && near(size.width / scale, w) && near(size.height / scale, h);
}

/** Size and place the window for a view on the monitor it is on. */
async function place(win: Window, compact: boolean, dockGap: number): Promise<void> {
  const { LogicalSize, PhysicalPosition } = await import('@tauri-apps/api/window');
  const t = await target(compact, dockGap);
  if (t === null) return;
  const [w, h, x, y] = t;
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
