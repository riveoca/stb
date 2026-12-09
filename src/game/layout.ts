// The strip's art size and the two views' geometry, shared by the scene (Pixi) and the window (platform/overlay).
// Everything is drawn from the window's TOP: GTK keeps the window at least ~200 px tall, so any extra height
// hangs off the bottom of the screen where nothing is drawn.

/** The battle strip, in art pixels (the size of the backdrops, src/assets/backdrops). */
export const ART_W = 600;
export const ART_H = 160;
/** The line the fighters stand on, in art pixels from the top. */
export const GROUND_Y = 123;

/** Compact view: a band the height of the Ubuntu Dock (icons at 34 px), level with it, spanning the whole screen
 *  width behind the dock: the left side for the game's info, actions and decisions, the right side for the fight
 *  (art at 1 px per pixel). The middle is hidden by the dock itself. */
export const COMPACT = {
  /** The fight's window on the right. */
  width: 520,
  /** About how wide the dock is (it is centred): the sides keep clear of it. */
  dockSpan: 800,
  /** Narrowest the left side gets. */
  minSide: 300,
  height: 52,
  /** Art rows shown: from here down `height` rows (the fighters, their heads and a little ground). */
  firstRow: GROUND_Y - 45,
  /** Art columns cut off on the left (the band is narrower than the strip; the fight is in the middle). */
  firstCol: (ART_W - 520) / 2,
  /** Gap to the screen's bottom edge and to its right edge (logical px). */
  bottomGap: 3,
  rightGap: 8,
} as const;

/** Full view: the whole strip under a bar, docked on top of the dock. */
export const FULL = {
  scale: 1,
  barHeight: 34,
  get width(): number {
    return ART_W * this.scale;
  },
  get height(): number {
    return this.barHeight + ART_H * this.scale;
  },
} as const;
