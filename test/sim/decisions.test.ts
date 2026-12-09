import { describe, it, expect } from 'vitest';
import { createBattle, run, step } from '@/sim/battle';
import { choose, setMode, wait } from '@/sim/decisions';
import { startingParty } from '@/sim/party';
import type { Battle, DecisionKind } from '@/sim/types';

// Active-mode choices (src/sim/decisions.ts, docs/DISENO.md §2).

const MINUTE = 60_000;

/** Go on with `b` until it asks `kind` (answering anything else with its prudent option). */
function advanceTo(b: Battle, kind: DecisionKind): boolean {
  for (let i = 0; i < 20_000 && b.outcome === 'fighting'; i++) {
    if (b.decision?.kind === kind) return true;
    if (b.decision !== null) choose(b, b.decision.auto);
    else step(b);
  }
  return false;
}

/** The first active battle among `seeds` that asks `kind`. */
function until(kind: DecisionKind, seeds: number[], floor = 4, potions = 3): Battle {
  for (const seed of seeds) {
    const b = createBattle({ seed, floor, party: startingParty(), mode: 'active', potions });
    if (advanceTo(b, kind)) return b;
  }
  throw new Error(`no ${kind} decision came up`);
}

/** Every battle among `seeds` that asks `kind`. */
function each(kind: DecisionKind, seeds: number[]): Battle[] {
  return seeds.flatMap((seed) => {
    const b = createBattle({ seed, floor: 4, party: startingParty(), mode: 'active', potions: 3 });
    return advanceTo(b, kind) ? [b] : [];
  });
}

const seeds = Array.from({ length: 30 }, (_, i) => i + 1);

describe('waiting on the player', () => {
  it('the fight stops while a decision is open, and goes on once answered', () => {
    const b = until('lowLife', seeds);
    const before = JSON.stringify(b);
    expect(run(b, MINUTE)).toEqual([]);
    expect(JSON.stringify(b)).toBe(before);
    choose(b, 'hold');
    expect(b.decision).toBeNull();
    expect(step(b).length + b.t).toBeGreaterThan(0);
  });

  it('ignores an option the decision does not offer', () => {
    const b = until('bigWave', seeds);
    expect(choose(b, 'potion')).toEqual([]);
    expect(b.decision?.kind).toBe('bigWave');
  });

  it('same answers, same battle', () => {
    const play = (): string => {
      const b = createBattle({ seed: 9, floor: 4, party: startingParty(), mode: 'active', potions: 3 });
      for (let i = 0; i < 6000 && b.outcome === 'fighting'; i++) {
        if (b.decision !== null) choose(b, b.decision.options[0]?.key ?? b.decision.auto);
        else step(b);
      }
      return JSON.stringify(b);
    };
    expect(play()).toBe(play());
  });
});

describe('someone is low', () => {
  it('a potion heals and is used up', () => {
    const b = until('lowLife', seeds);
    const who = b.party.find((a) => a.id === b.decision?.who);
    if (who === undefined) throw new Error('no one');
    const hp = who.hp;
    const events = choose(b, 'potion');
    expect(b.potions).toBe(2);
    expect(who.hp).toBeGreaterThan(hp);
    expect(events).toContainEqual(expect.objectContaining({ type: 'potion', to: who.id }));
  });

  it('without potions there is no potion button', () => {
    const b = until('lowLife', seeds, 4, 0);
    expect(b.decision?.options.map((o) => o.key)).not.toContain('potion');
    expect(b.decision?.auto).toBe('retreat');
  });

  it('back row: swaps places with someone from the back', () => {
    for (const b of each('lowLife', seeds)) {
      if (!b.decision?.options.some((o) => o.key === 'back')) continue;
      const who = b.party.find((a) => a.id === b.decision?.who);
      const events = choose(b, 'back');
      const swap = events.find((e) => e.type === 'swap');
      expect(who?.row).toBe('back');
      expect(swap && b.party.find((a) => a.id === swap.front)?.row).toBe('front');
      return;
    }
    throw new Error('never offered');
  });

  it('holding on: not asked again about them until they recover', () => {
    const b = until('lowLife', seeds);
    const who = b.decision?.who;
    choose(b, 'hold');
    for (let i = 0; i < 30 && b.outcome === 'fighting'; i++) {
      step(b);
      if (b.decision !== null) {
        expect(b.decision.kind === 'lowLife' ? b.decision.who : null).not.toBe(who);
        break;
      }
    }
  });
});

describe('a big or rare wave', () => {
  it('has a clock: when it runs out the prudent option is taken', () => {
    const b = until('bigWave', seeds);
    const auto = b.decision?.auto;
    const total = b.decision?.timeTotal ?? 0;
    expect(total).toBeGreaterThan(0);
    expect(b.decision?.timeLeft).toBe(total);
    expect(wait(b, total - 1000)).toEqual([]);
    const events = wait(b, 1000);
    expect(events[0]).toEqual({ type: 'chosen', kind: 'bigWave', choice: auto, auto: true });
    expect(b.decision).toBeNull();
  });

  it('flanking delays the foes when it works, or the party when it fails', () => {
    let worked = false;
    let failed = false;
    for (const b of each('bigWave', seeds)) {
      const foeSwing = b.foes.map((f) => f.swing);
      const partySwing = b.party.map((a) => a.swing);
      const flank = choose(b, 'flank').find((e) => e.type === 'flank');
      if (flank?.ok) {
        worked = true;
        b.foes.forEach((f, i) => expect(f.swing).toBe((foeSwing[i] ?? 0) + 2500));
      } else {
        failed = true;
        b.party.forEach((a, i) => a.alive && expect(a.swing).toBe((partySwing[i] ?? 0) + 1800));
      }
      if (worked && failed) return;
    }
    expect(worked).toBe(true);
  });
});

describe('farm mode', () => {
  it('never waits on the player', () => {
    const b = createBattle({ seed: 3, floor: 6, party: startingParty(), mode: 'farm', potions: 3 });
    for (let i = 0; i < 6000 && b.outcome === 'fighting'; i++) {
      step(b);
      expect(b.decision).toBeNull();
    }
  });

  it('switching to farm answers the open decision prudently', () => {
    const b = until('lowLife', seeds);
    const auto = b.decision?.auto;
    const events = setMode(b, 'farm');
    expect(events[0]).toEqual(expect.objectContaining({ type: 'chosen', choice: auto, auto: true }));
    expect(b.decision).toBeNull();
  });
});
