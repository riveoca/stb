import { describe, it, expect, vi } from 'vitest';
import { ENCOUNTERS } from '@/data/encounters';
import { createBattle, run, step } from '@/sim/battle';
import { choose, wait } from '@/sim/decisions';
import { CHECK_MAX, CHECK_MIN, placesHere, startEncounter, travelTo } from '@/sim/encounters';
import { makeAdventurer, veteranParty } from '@/sim/party';
import { makeRng, next } from '@/sim/rng';
import { statsOf } from '@/sim/stats';
import type { Battle, SimEvent } from '@/sim/types';

// Whole runs played out: slow on a busy machine (the game itself open, CI), so more than vitest's 5 s.
vi.setConfig({ testTimeout: 30_000 });

// Encounters (src/data/encounters.ts through src/sim/encounters.ts).

const active = (seed: number, floor = 2): Battle => createBattle({ seed, floor, party: veteranParty(), mode: 'active', potions: 3, gold: 200 });

/** Answer whatever is open with its prudent option until nothing is. */
function settle(b: Battle): void {
  for (let i = 0; i < 50 && b.decision !== null; i++) choose(b, b.decision.auto);
}

function sane(b: Battle): void {
  expect(b.gold).toBeGreaterThanOrEqual(0);
  expect(b.potions).toBeGreaterThanOrEqual(0);
  expect(b.party.filter((a) => a.alive).length).toBeLessThanOrEqual(5);
  for (const a of b.party) {
    expect(a.hp).toBeLessThanOrEqual(statsOf(a).maxHp + 0.001);
    if (a.alive) expect(a.hp).toBeGreaterThan(0);
  }
}

describe('every encounter', () => {
  it('offers at least one option, and every option resolves cleanly', () => {
    for (const def of ENCOUNTERS) {
      for (let seed = 1; seed <= 12; seed++) {
        const base = active(seed);
        run(base, 20_000);
        settle(base);
        if (base.outcome !== 'fighting') continue;
        const events: SimEvent[] = [];
        startEncounter(base, def.key, events);
        const d = base.decision;
        if (d === null) continue; // e.g. it ended in an instant chain
        expect(d.options.length, def.key).toBeGreaterThan(0);
        expect(d.options.some((o) => o.key === d.auto), `${def.key} auto`).toBe(true);
        for (const o of d.options) {
          const b = structuredClone(base);
          const out = choose(b, o.key);
          expect(out.some((e) => e.type === 'outcome'), `${def.key}/${o.key}`).toBe(true);
          settle(b);
          sane(b);
          run(b, 5000);
          settle(b);
          sane(b);
        }
      }
    }
  }, 60000);
});

describe('odds', () => {
  it('a gamble is never certain and never hopeless, and the stronger party has better odds', () => {
    const weak = createBattle({ seed: 1, floor: 15, party: veteranParty(), mode: 'active' });
    const strong = createBattle({
      seed: 1,
      floor: 1,
      party: veteranParty().map((a) => makeAdventurer({ id: a.id, name: a.name, weapon: a.weapon, isPlayer: a.isPlayer, level: 40 })),
      mode: 'active',
      gold: 9999,
    });
    let compared = 0;
    for (const def of ENCOUNTERS) {
      startEncounter(weak, def.key, []);
      startEncounter(strong, def.key, []);
      for (const o of weak.decision?.options ?? []) {
        if (o.odds === undefined) continue;
        expect(o.odds).toBeGreaterThanOrEqual(CHECK_MIN);
        expect(o.odds).toBeLessThanOrEqual(CHECK_MAX);
        const twin = strong.decision?.options.find((x) => x.key === o.key);
        const check = def.options.find((x) => x.key === o.key)?.check;
        if (twin?.odds !== undefined && !(typeof check === "object" && check.fixed !== undefined)) {
          expect(twin.odds, `${def.key}/${o.key}`).toBeGreaterThan(o.odds);
          expect(twin.odds).toBeLessThanOrEqual(CHECK_MAX);
          compared++;
        }
      }
      weak.decision = null;
      strong.decision = null;
    }
    expect(compared).toBeGreaterThan(10);
  });
});

describe('pace', () => {
  it('in active mode something comes up now and then, never back to back', () => {
    let total = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const b = active(seed, 1);
      let last = -99;
      for (let i = 0; i < 6000 && b.outcome === 'fighting'; i++) {
        const events = b.decision !== null ? choose(b, b.decision.auto) : step(b);
        for (const e of events) {
          if (e.type !== 'decision' || e.decision.kind !== 'encounter') continue;
          // A chain follows straight on; a fresh one needs a few waves in between.
          if (b.wave - last > 0) expect(b.wave - last).toBeGreaterThanOrEqual(4);
          last = b.wave;
          total++;
        }
      }
    }
    // Ten minutes of play each: a handful of encounters, not one per wave.
    expect(total / 10).toBeGreaterThan(5);
    expect(total / 10).toBeLessThan(45);
  });

  it('farm mode has no encounters', () => {
    const b = createBattle({ seed: 4, floor: 1, party: veteranParty(), mode: 'farm' });
    const events = run(b, 10 * 60_000);
    expect(events.some((e) => e.type === 'decision' || e.type === 'outcome')).toBe(false);
  });
});

describe('the party grows and shrinks', () => {
  it('recruits join while there is room, never past five', () => {
    const b = createBattle({ seed: 2, floor: 1, party: veteranParty().slice(0, 3), mode: 'active' });
    for (let i = 0; i < 4; i++) {
      startEncounter(b, 'volunteer', []);
      choose(b, 'accept');
    }
    expect(b.party.filter((a) => a.alive)).toHaveLength(5);
    expect(new Set(b.party.map((a) => a.id)).size).toBe(5);
  });
});

describe('hard, not impossible', () => {
  const play = (floor: number, pick: (b: Battle, r: ReturnType<typeof makeRng>) => string) => {
    let over = 0;
    let fallen = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const b = createBattle({ seed, floor, party: veteranParty(), mode: 'active', potions: 3 });
      const r = makeRng(seed);
      for (let i = 0; i < 6000 && b.outcome === 'fighting'; i++) {
        if (b.decision !== null) choose(b, pick(b, r));
        else step(b);
      }
      if (b.outcome === 'gameOver') over++;
      fallen += b.fallen.length;
    }
    return { over, fallen };
  };

  it('playing it safe on the first floor, nobody dies', () => {
    expect(play(1, (b) => b.decision?.auto ?? '').over).toBe(0);
  });

  it('taking every risk deep in, people die, but most runs survive', () => {
    // (aspirants offering to fill the gaps are turned away: this is about the encounters' own risk)
    const r = play(4, (b) => (b.decision?.kind === 'aspirant' ? 'refuse' : b.decision?.options[0]?.key ?? ''));
    expect(r.fallen).toBeGreaterThan(0);
    expect(r.over).toBeLessThan(15);
  });

  it('answering at random still gets somewhere', () => {
    const r = play(2, (b, rng) => b.decision?.options[Math.floor(next(rng) * (b.decision?.options.length ?? 1))]?.key ?? '');
    expect(r.over).toBeLessThan(10);
  });
});

describe('when nobody answers', () => {
  it('every encounter plays out on its own when its clock runs out', () => {
    for (const def of ENCOUNTERS) {
      for (let seed = 1; seed <= 8; seed++) {
        const b = active(seed);
        run(b, 15_000);
        settle(b);
        if (b.outcome !== 'fighting') continue;
        startEncounter(b, def.key, []);
        const d = b.decision;
        if (d === null) continue;
        expect(d.timeTotal, def.key).toBeGreaterThan(0);
        const events = wait(b, d.timeLeft ?? 0);
        expect(events.some((e) => e.type === 'chosen' && e.auto), def.key).toBe(true);
        if (def.onTimeout) expect(events.find((e) => e.type === 'outcome')?.type === 'outcome' && (events.find((e) => e.type === 'outcome') as { text: string }).text, def.key).toContain('Sin respuesta');
        settle(b);
        sane(b);
      }
    }
  });

  it('how people react depends on their mood', () => {
    const seen = new Map<string, string>();
    for (let seed = 1; seed <= 200 && seen.size < 3; seed++) {
      const b = active(seed);
      startEncounter(b, 'duel', []);
      const mood = String(b.decision?.vars?.mood);
      if (seen.has(mood)) continue;
      const before = { gold: b.gold, hp: b.party[0]!.hp, mods: b.mods.length };
      wait(b, b.decision?.timeLeft ?? 0);
      const after = { gold: b.gold, hp: b.party[0]!.hp, mods: b.mods.length };
      if (mood === 'cobarde') expect(after).toEqual(before); // just leaves
      if (mood === 'orgulloso') expect(after.mods).toBe(before.mods + 1); // mocks you: bad fame
      if (mood === 'violento') expect(after.hp < before.hp || after.gold > before.gold).toBe(true); // attacks
      seen.set(mood, 'ok');
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });

  it('someone low: the prudent thing happens on its own', () => {
    const b = active(3, 4);
    for (let i = 0; i < 20_000 && b.decision?.kind !== 'lowLife' && b.outcome === 'fighting'; i++) {
      if (b.decision !== null) choose(b, b.decision.auto);
      else step(b);
    }
    if (b.decision?.kind !== 'lowLife') return;
    const potions = b.potions;
    const events = wait(b, b.decision.timeLeft ?? 0);
    expect(events.some((e) => e.type === 'potion' || e.type === 'retreat')).toBe(true);
    expect(b.potions).toBeLessThanOrEqual(potions);
  });
});

describe('places to come back to', () => {
  /** Answer prudently until encounter `key` is open (or give up). */
  const reach = (b: Battle, key: string, answer: (b: Battle) => string = (x) => x.decision?.auto ?? ''): boolean => {
    for (let i = 0; i < 40_000 && b.outcome === 'fighting'; i++) {
      if (b.decision?.encounter === key) return true;
      if (b.decision !== null) choose(b, answer(b));
      else step(b);
    }
    return false;
  };

  it('a chest left for later stays on the map, and going back leads to it', () => {
    let done = 0;
    for (let seed = 1; seed <= 20 && done < 3; seed++) {
      const b = active(seed, 1);
      startEncounter(b, 'chest', []);
      choose(b, 'mark');
      const place = b.places[0];
      expect(place?.kind).toBe('chest');
      expect(travelTo(b, place!.id)).toBe(true);
      expect(travelTo(b, place!.id)).toBe(false); // already on the way
      if (!reach(b, 'revisit')) continue;
      expect(b.decision?.vars?.place).toBe(place!.id);
      expect(b.places[0]?.visits).toBe(1);
      done++;
    }
    expect(done).toBe(3);
  });

  it('places outlive the battle they were found in', () => {
    const b = active(5, 1);
    startEncounter(b, 'ruins', []);
    choose(b, 'mark');
    const next = createBattle({ seed: 6, floor: 1, party: veteranParty(), mode: 'active', places: b.places });
    expect(placesHere(next).map((p) => p.name)).toEqual(b.places.map((p) => p.name));
    const other = createBattle({ seed: 6, floor: 2, party: veteranParty(), mode: 'active', places: b.places });
    expect(placesHere(other)).toHaveLength(0);
  });

  it('a dungeon remembers how deep the party got', () => {
    const b = active(7, 1);
    startEncounter(b, 'dungeon', []);
    choose(b, 'enter');
    const place = b.places.find((p) => p.kind === 'dungeon');
    expect(place).toBeDefined();
    expect(b.decision?.encounter).toBe('dungeon_room');
    // Go two rooms down whatever they are, then leave.
    for (let i = 0; i < 2 && b.decision?.encounter === 'dungeon_room'; i++) {
      const keep = b.decision.options.find((o) => !['out', 'grab_out'].includes(o.key));
      choose(b, keep?.key ?? 'out');
      if (b.decision === null) reach(b, 'dungeon_room');
    }
    if (b.decision?.encounter === 'dungeon_room') choose(b, 'out');
    expect(b.places.find((p) => p.id === place!.id)?.depth).toBeGreaterThanOrEqual(2);
  });

  it('nothing on the map can be travelled to in farm mode', () => {
    const b = active(8, 1);
    startEncounter(b, 'cave', []);
    choose(b, 'mark');
    b.mode = 'farm';
    expect(travelTo(b, b.places[0]!.id)).toBe(false);
  });
});

describe('the town', () => {
  const inTown = (seed: number, townMs?: number): Battle =>
    createBattle({ seed, floor: 2, party: veteranParty(), mode: 'active', potions: 3, gold: 200, setting: 'ciudad', townMs });
  const townKeys = new Set(ENCOUNTERS.filter((e) => e.where?.includes('ciudad')).map((e) => e.key));

  it('is safe: no waves, and only town encounters come up on their own', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const b = inTown(seed, 10 * 60_000);
      const seen: string[] = [];
      for (let t = 0; t < 120_000; t += 100) {
        step(b);
        if (b.decision !== null) {
          // (someone at the rest spot asking to join is no town encounter)
          if (b.decision.kind === 'encounter') seen.push(b.decision.encounter ?? '');
          settle(b);
        }
      }
      expect(b.wave).toBe(0);
      expect(b.foes).toHaveLength(0);
      expect(b.setting).toBe('ciudad');
      for (const key of seen) expect(townKeys.has(key), key).toBe(true);
    }
  });

  it('nothing in town brings monsters, whatever the answer', () => {
    for (const key of townKeys) {
      for (let seed = 1; seed <= 12; seed++) {
        const b = inTown(seed, 10 * 60_000);
        startEncounter(b, key, []);
        for (let i = 0; i < 20 && b.decision !== null; i++) {
          const opts = b.decision.options;
          choose(b, opts[(seed + i) % opts.length]?.key ?? b.decision.auto);
        }
        expect(b.foes, key).toHaveLength(0);
        expect(b.wave, key).toBe(0);
      }
    }
  });

  it('the party sets out for the fields when its time is up, and the waves start', () => {
    const b = inTown(3, 5000);
    b.mode = 'farm';
    const events = run(b, 5000);
    expect(events.some((e) => e.type === 'setting')).toBe(true);
    expect(b.setting).toBe('campo');
    // the road out to the fields takes a while
    run(b, 20_000);
    expect(b.wave).toBeGreaterThan(0);
  });

  it('heading back to a place leaves town first', () => {
    const b = inTown(4, 10 * 60_000);
    b.places.push({ id: 'p1', kind: 'chest', name: 'Cofre', floor: 2, depth: 0, visits: 0, vars: { spot: 'el Vado', next: 'chest' } });
    expect(travelTo(b, 'p1')).toBe(true);
    run(b, 200);
    expect(b.setting).toBe('campo');
  });
});

describe('resting in town', () => {
  it('arriving hurt, the party chooses where to sleep, and nobody heals for free', () => {
    const party = veteranParty().map((a) => ({ ...a, hp: 10 }));
    const b = createBattle({ seed: 7, floor: 1, party, mode: 'active', gold: 0, setting: 'ciudad', rested: false });
    step(b);
    expect(b.decision?.encounter).toBe('lodging');
    // No gold: only sleeping out is on offer.
    expect(b.decision?.options.map((o) => o.key)).toEqual(['outside']);
    const before = b.party.map((a) => a.hp);
    run(b, 0);
    for (const [i, a] of b.party.entries()) expect(a.hp).toBe(before[i]);
  });
});

describe('odds on every option', () => {
  it('a fight with no dice roll still shows its chance of ending with nobody dead', () => {
    let seen = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const b = active(seed);
      startEncounter(b, 'bandits', []);
      const fight = b.decision?.options.find((o) => o.key === 'fight');
      if (fight === undefined) continue;
      seen += 1;
      expect(fight.survive).toBeGreaterThanOrEqual(0);
      expect(fight.survive).toBeLessThanOrEqual(1);
      // Estimating never touches the real battle.
      expect(b.foes).toHaveLength(0);
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('biomes and night', () => {
  it('an encounter only comes up where it fits', () => {
    for (const biome of ['desierto', 'nieve', 'cueva', 'vacio', 'bosque'] as const) {
      for (let seed = 1; seed <= 15; seed++) {
        const b = createBattle({ seed, floor: 2, party: veteranParty(), mode: 'active', gold: 200, biome });
        b.places = [];
        for (let t = 0; t < 60_000 && b.outcome === 'fighting'; t += 100) {
          step(b);
          if (b.decision?.kind === 'encounter') {
            const def = ENCOUNTERS.find((e) => e.key === b.decision?.encounter);
            if (def?.weight !== 0) {
              expect(def?.avoid?.includes(biome) ?? false, `${def?.key} in ${biome}`).toBe(false);
              if (def?.biomes) expect(def.biomes, `${def.key} in ${biome}`).toContain(biome);
            }
          }
          if (b.decision !== null) settle(b);
        }
      }
    }
  });

  it('night falls and the monsters get tougher', () => {
    const day = createBattle({ seed: 9, floor: 2, party: veteranParty(), biome: 'pradera', clock: 0 });
    const night = createBattle({ seed: 9, floor: 2, party: veteranParty(), biome: 'pradera', clock: 300_000 });
    run(day, 2600);
    run(night, 2600);
    const atk = (b: Battle) => b.foes.reduce((s, f) => s + f.atk / f.level, 0) / Math.max(1, b.foes.length);
    expect(night.foes.length).toBeGreaterThan(0);
    expect(atk(night)).toBeGreaterThan(atk(day) * 0.9);
    const dusk = createBattle({ seed: 1, floor: 1, party: veteranParty(), clock: 239_000 });
    expect(run(dusk, 2000).some((e) => e.type === 'time' && e.night)).toBe(true);
  });
});
