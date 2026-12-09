// Seeded randomness for the simulation (mulberry32). The state is a plain uint32 kept INSIDE the battle state, so
// a battle is a pure function of its starting state: same state + same steps = same result, byte for byte. Never
// use Math.random() or Date.now() anywhere under src/sim/ or src/data/.

export interface Rng {
  s: number;
}

export function makeRng(seed: number): Rng {
  return { s: seed >>> 0 };
}

/** A float in [0, 1). Advances `rng`. */
export function next(rng: Rng): number {
  rng.s = (rng.s + 0x6d2b79f5) >>> 0;
  let t = rng.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** True with probability `p`. */
export function chance(rng: Rng, p: number): boolean {
  return next(rng) < p;
}

/** A float in [lo, hi). */
export function range(rng: Rng, lo: number, hi: number): number {
  return lo + (hi - lo) * next(rng);
}

/** An integer in [lo, hi] (both included). */
export function int(rng: Rng, lo: number, hi: number): number {
  return lo + Math.floor(next(rng) * (hi - lo + 1));
}

/** One item of a non-empty list. */
export function pick<T>(rng: Rng, items: readonly T[]): T {
  const item = items[Math.floor(next(rng) * items.length)];
  if (item === undefined) throw new Error('pick from an empty list');
  return item;
}
