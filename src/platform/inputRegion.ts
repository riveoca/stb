
// Linux (X11 / XWayland) click-through by INPUT SHAPE instead of cursor polling.
//
// Polling the global cursor cannot work under XWayland: an X11 client only sees the pointer while it is over an X11
// window, so as soon as the overlay lets clicks through it stops seeing where the cursor is and gets stuck —
// swallowing every click on the desktop, or never taking one back. Here we instead tell the window manager exactly
// which rectangles of the window are interactive (src-tauri/src/input_region.rs); clicks anywhere else fall through
// natively. The rectangles are found with the same rule the cursor poll uses — `elementFromPoint` landing on a
// real surface rather than a background node — sampled on a grid, and re-sent only when they change.

/** A rectangle in window CSS pixels: [x, y, width, height]. */
export type Rect = [number, number, number, number];

/** Grid step in CSS px: interactive edges are accurate to this. */
const STEP = 10;
/** At most one scan per this many ms, however busy the DOM is. */
const MIN_GAP_MS = 150;
/** And at least one every this many ms (CSS animations and hover move things without touching the DOM). */
const IDLE_RESCAN_MS = 600;

/** The interactive area of a `width × height` viewport as rectangles: every `step`-sized cell whose centre `hit`s,
 *  merged into horizontal runs and then stacked runs. Pure, so it is unit-tested. */
export function gridToRects(
  hit: (x: number, y: number) => boolean,
  width: number,
  height: number,
  step: number,
): Rect[] {
  const done: Rect[] = [];
  let open = new Map<string, Rect>(); // runs still growing downward, keyed by their x span
  for (let y = 0; y < height; y += step) {
    const h = Math.min(step, height - y);
    const next = new Map<string, Rect>();
    let runStart = -1;
    // One step past the last cell, so a run reaching the right edge is closed too.
    for (let x = 0; x < width + step; x += step) {
      const inside = x < width && hit(Math.min(x + step / 2, width - 1), Math.min(y + h / 2, height - 1));
      if (inside && runStart < 0) runStart = x;
      if (!inside && runStart >= 0) {
        const w = Math.min(x, width) - runStart;
        const key = `${runStart}:${w}`;
        const above = open.get(key);
        if (above !== undefined) {
          above[3] += h;
          open.delete(key);
          next.set(key, above);
        } else next.set(key, [runStart, y, w, h]);
        runStart = -1;
      }
    }
    for (const r of open.values()) done.push(r);
    open = next;
  }
  for (const r of open.values()) done.push(r);
  return done;
}

/** Keep the window's input shape in step with what is on screen. `isBackground` is the overlay's rule for "nothing
 *  interactive here". `send` hands the rectangles to the native side (null = the whole window). */
export function startInputRegion(
  isBackground: (el: Element | null) => boolean,
  send: (rects: Rect[] | null) => Promise<void>,
): void {
  let last = '';
  let scheduled: ReturnType<typeof setTimeout> | undefined;
  let lastScan = 0;

  const scan = (): void => {
    scheduled = undefined;
    lastScan = performance.now();
    const rects = gridToRects(
      (x, y) => !isBackground(document.elementFromPoint(x, y)),
      window.innerWidth,
      window.innerHeight,
      STEP,
    );
    const key = JSON.stringify(rects);
    if (key === last) return;
    last = key;
    void send(rects).catch(() => {
      last = ''; // try again on the next scan
    });
  };

  const request = (): void => {
    if (scheduled !== undefined) return;
    scheduled = setTimeout(scan, Math.max(0, MIN_GAP_MS - (performance.now() - lastScan)));
  };

  new MutationObserver(request).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });
  window.addEventListener('resize', request);
  window.addEventListener('pointerup', request, true);
  setInterval(request, IDLE_RESCAN_MS);
  scan();
}
