import { step, TICK } from './battle';
import { choose } from './decisions';
import type { Battle, Decision } from './types';

// How likely an option is to end well when it is not a single dice roll (a fight, an ambush that may or may not
// come…): played out on copies of the battle, a few times, and counted. "Well" = nobody dies and the run goes on.
// The battle itself is never touched (copies only, each with its own rng), so the game stays deterministic.

/** Copies played per option. */
const RUNS = 12;
/** Longest a copy is played (simulated ms). */
const MAX_MS = 90_000;
/** Estimating plays decisions out, and those offer more decisions: only the outermost one is estimated. */
let busy = false;

/** Chance (0…1) answering `key` on `d` ends with nobody dead; null when no copy saw any fight or loss (a sure
 *  thing, nothing to show). */
export function survival(b: Battle, d: Decision, key: string): number | null {
  if (busy) return null;
  busy = true;
  try {
    let good = 0;
    let eventful = 0;
    for (let i = 0; i < RUNS; i++) {
      const c: Battle = structuredClone({ ...b, decision: null });
      c.rng.s = (b.rng.s ^ Math.imul(i + 1, 0x9e3779b9)) >>> 0;
      c.mode = 'active';
      const alive = c.party.filter((a) => a.alive).length;
      c.decision = structuredClone(d);
      choose(c, key);
      let fought = c.foes.length > 0;
      for (let t = 0; t < MAX_MS && c.outcome === 'fighting'; t += TICK) {
        if (c.decision !== null) {
          choose(c, c.decision.auto, true);
          continue;
        }
        if (c.foes.length === 0) break;
        step(c);
        fought = true;
      }
      const lost = c.outcome === 'gameOver' || c.party.filter((a) => a.alive).length < alive;
      if (fought || lost) eventful += 1;
      if (!lost) good += 1;
    }
    return eventful === 0 ? null : good / RUNS;
  } finally {
    busy = false;
  }
}
