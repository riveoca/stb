import { describe, it, expect } from 'vitest';
import { createBattle, run, step } from '@/sim/battle';
import { makeAdventurer, veteranParty } from '@/sim/party';
import { assessRisk } from '@/sim/risk';
import { statsOf } from '@/sim/stats';
import type { Adventurer } from '@/sim/types';

// The combat engine (src/sim/battle.ts, docs/DISENO.md §4c, §4d, §5).

const MINUTE = 60_000;

describe('determinism', () => {
  it('replays a battle byte for byte from the same seed', () => {
    const a = createBattle({ seed: 42, floor: 2, party: veteranParty() });
    const b = createBattle({ seed: 42, floor: 2, party: veteranParty() });
    expect(JSON.stringify(run(a, 2 * MINUTE))).toBe(JSON.stringify(run(b, 2 * MINUTE)));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('plays differently from another seed', () => {
    const a = createBattle({ seed: 1, floor: 2, party: veteranParty() });
    const b = createBattle({ seed: 2, floor: 2, party: veteranParty() });
    expect(JSON.stringify(run(a, MINUTE))).not.toBe(JSON.stringify(run(b, MINUTE)));
  });

  it('does not touch the party it was set up with', () => {
    const party = veteranParty();
    const before = JSON.stringify(party);
    run(createBattle({ seed: 3, floor: 1, party }), MINUTE);
    expect(JSON.stringify(party)).toBe(before);
  });
});

describe('a fight', () => {
  it('a fresh party clears the first floor wave after wave and grows', () => {
    const b = createBattle({ seed: 7, floor: 1, party: veteranParty() });
    const events = run(b, 5 * MINUTE);
    // (it may head home to rest: that is no defeat)
    expect(b.outcome).not.toBe('gameOver');
    expect(b.wave).toBeGreaterThan(10);
    expect(b.gold).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'levelUp')).toBe(true);
    expect(events.some((e) => e.type === 'skill')).toBe(true);
    expect(b.party.every((a) => a.alive)).toBe(true);
  });

  it('wears the gear down as it fights', () => {
    const b = createBattle({ seed: 7, floor: 1, party: veteranParty() });
    run(b, 3 * MINUTE);
    for (const a of b.party) expect(a.gear.durability).toBeLessThan(a.gear.maxDurability);
  });

  it('a level-1 party on a far floor dies or runs, never wins outright', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const b = createBattle({ seed, floor: 12, party: veteranParty(), policy: 'reckless' });
      run(b, 10 * MINUTE);
      expect(b.outcome).not.toBe('fighting');
    }
  });
});

describe('permanent death', () => {
  it("the player's own death ends the run and is remembered", () => {
    const you = makeAdventurer({ id: 'you', name: 'Tú', weapon: 'sword', isPlayer: true, traits: ['reckless'] });
    const b = createBattle({ seed: 5, floor: 15, party: [you] });
    const events = run(b, 10 * MINUTE);
    expect(b.outcome).toBe('gameOver');
    expect(events.at(-1)).toEqual({ type: 'gameOver' });
    expect(b.fallen).toHaveLength(1);
    expect(b.fallen[0]?.name).toBe('Tú');
    expect(b.party[0]?.alive).toBe(false);
  });

  it('a fallen companion stays dead and the fight goes on without them', () => {
    // Over many seeds on a hard floor, find a battle where a companion fell but the player lived on.
    let seen = false;
    for (let seed = 1; seed <= 80 && !seen; seed++) {
      const b = createBattle({ seed, floor: 6, party: veteranParty(), policy: 'reckless' });
      for (let i = 0; i < 6000 && b.outcome === 'fighting'; i++) {
        step(b);
        const fallen = b.party.filter((a) => !a.alive);
        if (fallen.length > 0 && b.party[0]?.alive) {
          seen = true;
          expect(fallen.every((a) => a.hp === 0 && !a.isPlayer)).toBe(true);
          run(b, 5000);
          expect(fallen.every((a) => !a.alive)).toBe(true);
          break;
        }
      }
    }
    expect(seen).toBe(true);
  });
});

describe('retreat', () => {
  it('a prudent party gets away more often than a reckless one', () => {
    let prudentDeaths = 0;
    let recklessDeaths = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const p = createBattle({ seed, floor: 7, party: veteranParty(), policy: 'prudent' });
      const r = createBattle({ seed, floor: 7, party: veteranParty(), policy: 'reckless' });
      run(p, 10 * MINUTE);
      run(r, 10 * MINUTE);
      prudentDeaths += p.fallen.length;
      recklessDeaths += r.fallen.length;
    }
    expect(prudentDeaths).toBeLessThan(recklessDeaths);
  });

  it('ends the battle with the party alive when it gets away', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const b = createBattle({ seed, floor: 6, party: veteranParty(), policy: 'prudent' });
      const events = run(b, 10 * MINUTE);
      if (b.outcome !== 'retreated') continue;
      expect(events.at(-1)).toEqual({ type: 'retreat', ok: true });
      expect(b.party[0]?.alive).toBe(true);
      return;
    }
    throw new Error('no seed retreated');
  });
});

describe('risk', () => {
  const party = (): Adventurer[] => veteranParty();

  it('grows with the floor', () => {
    const dangers = [1, 3, 6, 10].map((floor) => assessRisk(party(), floor * 2.5 - 1).danger);
    for (let i = 1; i < dangers.length; i++) expect(dangers[i]).toBeGreaterThanOrEqual(dangers[i - 1] ?? 0);
    expect(assessRisk(party(), 1).label).toBe('seguro');
    expect(assessRisk(party(), 24).label).toBe('mortal');
  });

  it('grows when the gear is broken and when the party is hurt', () => {
    const whole = assessRisk(party(), 8).danger;
    const broken = party().map((a) => ({ ...a, gear: { ...a.gear, durability: 0 } }));
    const hurt = party().map((a) => ({ ...a, hp: Math.round(statsOf(a).maxHp * 0.3) }));
    expect(assessRisk(broken, 8).danger).toBeGreaterThan(whole);
    expect(assessRisk(hurt, 8).danger).toBeGreaterThan(whole);
  });

  it('grows without a shield or a mace in the party', () => {
    const full = assessRisk(party(), 8).danger;
    const noSupport = party().filter((a) => a.weapon !== 'shield' && a.weapon !== 'mace');
    expect(assessRisk(noSupport, 8).danger).toBeGreaterThan(full);
  });
});
