import { describe, it, expect } from 'vitest';
import { createBattle, step } from '@/sim/battle';
import { choose } from '@/sim/decisions';
import { arrive, arriveUnique, aspirantsDeath, aspirantsFoeDown, aspirantsRetreat, aspirantsWaveCleared, decideAspirant, requestMet, tickAspirants, MAX_ASPIRANTS, ARRIVAL_EVERY_MS } from '@/sim/aspirants';
import { veteranParty } from '@/sim/party';
import { ALT_SKILLS, lookName, LOOKS, skillOf, UNIQUES } from '@/data/heroes';
import figs from '@/assets/figs/figs.json';
import { WEAPONS } from '@/data/weapons';
import type { Aspirant, Battle, Foe, SimEvent } from '@/sim/types';

// Aspirants at the rest spot (src/sim/aspirants.ts, docs/DISENO.md §4b-bis).

/** A party with room: the player and two companions, in town (no waves), active mode. */
function roomy(seed = 1, mode: 'active' | 'farm' = 'active'): Battle {
  const party = veteranParty().slice(0, 3);
  const b = createBattle({ seed, floor: 2, party, mode, setting: 'ciudad', townMs: 10 * 60_000, gold: 10_000 });
  b.aspirantIn = Number.POSITIVE_INFINITY; // nobody new turns up unless a test says so
  return b;
}

function withRequest(b: Battle, kind: Aspirant['request']['kind'], need: number, extra: Partial<Aspirant> = {}): Aspirant {
  const x = arrive(b, []);
  x.request = { kind, text: '…', need, done: 0, ...(kind === 'favor' ? { foe: 'tusker' } : {}) };
  Object.assign(x, extra);
  return x;
}

const foe = (kind: string, elite = false): Foe => ({ id: 1, kind, level: 1, hp: 0, maxHp: 1, atk: 1, def: 1, swingMs: 1000, swing: 0, xp: 0, gold: 0, elite });

describe('who turns up', () => {
  it('someone comes with a story, a request and some patience', () => {
    const b = roomy();
    const events: SimEvent[] = [];
    const x = arrive(b, events);
    expect(x.name.length).toBeGreaterThan(0);
    expect(x.story.length).toBeGreaterThan(0);
    expect(x.request.text).not.toContain('{');
    expect(x.patience).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'aspirant' && e.what === 'came')).toBe(true);
  });

  it('the same seed brings the same people', () => {
    const one = arrive(roomy(7), []);
    const two = arrive(roomy(7), []);
    expect(two).toEqual(one);
  });

  it('people turn up over time, never more than the rest spot holds', () => {
    const b = roomy(3);
    b.aspirantIn = 0;
    for (let t = 0; t < 40 * ARRIVAL_EVERY_MS; t += 100) {
      tickAspirants(b, []);
      if (b.decision !== null) choose(b, 'later');
    }
    expect(b.aspirants.length).toBeGreaterThan(0);
    expect(b.aspirants.length).toBeLessThanOrEqual(MAX_ASPIRANTS);
  });

  it('who turns up does not change how the fight goes', () => {
    const a = createBattle({ seed: 5, floor: 2, party: veteranParty() });
    const c = createBattle({ seed: 5, floor: 2, party: veteranParty() });
    arrive(c, []);
    for (let i = 0; i < 300; i++) {
      step(a);
      step(c);
    }
    expect(c.foes.map((f) => f.kind)).toEqual(a.foes.map((f) => f.kind));
  });
});

describe('meeting the request', () => {
  it('kills, favours and rare foes count as the party fights', () => {
    const b = roomy();
    const kills = withRequest(b, 'kills', 2);
    const favor = withRequest(b, 'favor', 1);
    const elite = withRequest(b, 'elite', 1);
    aspirantsFoeDown(b, foe('shellback'));
    expect(kills.request.done).toBe(1);
    expect(favor.request.done).toBe(0);
    aspirantsFoeDown(b, foe('tusker', true));
    expect(requestMet(b, kills)).toBe(true);
    expect(requestMet(b, favor)).toBe(true);
    expect(requestMet(b, elite)).toBe(true);
  });

  it('a met request becomes a question, and joining adds them to the party', () => {
    const b = roomy();
    const x = withRequest(b, 'waves', 1);
    aspirantsWaveCleared(b);
    tickAspirants(b, []);
    expect(b.decision?.kind).toBe('aspirant');
    const events = choose(b, 'join');
    expect(b.party.some((a) => a.id === x.id && a.name === x.name)).toBe(true);
    expect(b.aspirants).toHaveLength(0);
    expect(events.some((e) => e.type === 'joined')).toBe(true);
  });

  it('gold is paid on joining', () => {
    const b = roomy();
    b.gold = 0;
    withRequest(b, 'gold', 50);
    tickAspirants(b, []);
    expect(b.decision).toBeNull();
    b.gold = 80;
    tickAspirants(b, []);
    choose(b, 'join');
    expect(b.gold).toBe(30);
    expect(b.party).toHaveLength(4);
  });

  it('«Más tarde» waits a while before asking again; «Rechazar» sends them off', () => {
    const b = roomy();
    const x = withRequest(b, 'noCoward', 1);
    b.party.forEach((a) => (a.traits = []));
    tickAspirants(b, []);
    choose(b, 'later');
    tickAspirants(b, []);
    expect(b.decision).toBeNull();
    x.askIn = 0;
    tickAspirants(b, []);
    choose(b, 'refuse');
    expect(b.aspirants).toHaveLength(0);
    expect(b.party).toHaveLength(3);
  });

  it('a full party is only offered a trade, never a sixth member', () => {
    const b = createBattle({ seed: 1, floor: 2, party: veteranParty(), mode: 'active', setting: 'ciudad', townMs: 600_000 });
    const x = withRequest(b, 'healer', 1);
    tickAspirants(b, []);
    expect(requestMet(b, x)).toBe(true);
    expect(b.decision?.options.some((o) => o.key === 'join')).toBe(false);
    expect(b.decision?.options.some((o) => o.key.startsWith('swap:'))).toBe(true);
  });

  it('in farm mode they join on their own', () => {
    const b = roomy(1, 'farm');
    withRequest(b, 'noCoward', 1);
    tickAspirants(b, []);
    expect(b.party).toHaveLength(4);
  });
});

describe('leaving', () => {
  it('they leave when their patience runs out', () => {
    const b = roomy();
    const x = withRequest(b, 'kills', 99, { patience: 250 });
    const events: SimEvent[] = [];
    for (let i = 0; i < 3; i++) tickAspirants(b, events);
    expect(b.aspirants.some((y) => y.id === x.id)).toBe(false);
    expect(events.some((e) => e.type === 'aspirant' && e.what === 'left')).toBe(true);
  });

  it('a retreat starts the waves over and drives off the proud', () => {
    const b = roomy();
    const waves = withRequest(b, 'waves', 5, { mood: 'amable' });
    const proud = withRequest(b, 'kills', 5, { mood: 'orgulloso' });
    waves.request.done = 3;
    aspirantsRetreat(b, []);
    expect(waves.request.done).toBe(0);
    expect(b.aspirants.some((y) => y.id === proud.id)).toBe(false);
  });

  it('a death drives off the cowards', () => {
    const b = roomy();
    const coward = withRequest(b, 'kills', 5, { mood: 'cobarde' });
    const kind = withRequest(b, 'kills', 5, { mood: 'amable' });
    aspirantsDeath(b, 'Brann', []);
    expect(b.aspirants.map((y) => y.id)).toEqual([kind.id]);
    expect(coward.id).not.toBe(kind.id);
  });
});

describe('loading a game', () => {
  it('does not bring the same newcomer twice', () => {
    const b = roomy(11);
    const first = arrive(b, []);
    const again = createBattle({ seed: 11, floor: 2, party: veteranParty().slice(0, 3), setting: 'ciudad', aspirants: b.aspirants, clock: b.clock });
    const second = arrive(again, []);
    expect(second.id).not.toBe(first.id);
    expect(second.name).not.toBe(first.name);
  });
});

describe('generic and unique characters', () => {
  it('every look has its sheet, and every variant a name', () => {
    for (const [weapon, looks] of Object.entries(LOOKS)) {
      for (const look of looks) expect(figs, `${weapon}: ${look}`).toHaveProperty(look);
      for (const look of looks.slice(1)) expect(lookName(look), look).not.toBe('');
    }
    expect(lookName('hero_shield_castano_roja')).toBe('armadura roja');
    expect(lookName('hero_rapier_azul')).toBe('bufanda azul');
    expect(lookName('hero_mace_negro_morada')).toBe('pelo negro');
    expect(lookName('hero_daggers_verde_roja')).toBe('capucha verde');
    // every basic hero but the swordsman (still the old pack drawing) comes in several colours
    for (const w of ['shield', 'mace', 'rapier', 'daggers'] as const) expect(LOOKS[w].length, w).toBeGreaterThan(4);
    expect(figs).toHaveProperty(UNIQUES.cazador.sprite);
  });

  it('generics come in the looks and skills of their weapon, and differ from one another', () => {
    const b = roomy(21);
    const looks = new Set<string>();
    const skills = new Set<string>();
    for (let i = 0; i < 60; i++) {
      b.aspirants = [];
      const x = arrive(b, []);
      if (x.unique !== undefined) continue;
      expect(LOOKS[x.weapon]).toContain(x.look);
      expect([WEAPONS[x.weapon].skill.key, ALT_SKILLS[x.weapon].key]).toContain(x.skill);
      looks.add(x.look ?? '');
      skills.add(x.skill ?? '');
    }
    expect(looks.size).toBeGreaterThan(3);
    expect(skills.size).toBeGreaterThan(3);
  });

  it('a unique is always the same, and joins with their own skill', () => {
    const b = roomy();
    const u = UNIQUES.cazador;
    const x = arriveUnique(b, u, []);
    expect([x.name, x.look, x.weapon, x.mood, x.request.text]).toEqual([u.name, u.sprite, u.weapon, u.mood, u.request.text]);
    x.request.done = x.request.need;
    tickAspirants(b, []);
    choose(b, 'join');
    const a = b.party.find((y) => y.unique === 'cazador');
    expect(a).toBeDefined();
    expect(skillOf(a!, WEAPONS[a!.weapon].skill).key).toBe(u.skill.key);
  });

  it('only one of each unique: never twice, and the dead never come back', () => {
    const b = roomy(5);
    b.party.forEach((a) => (a.level = 40));
    arriveUnique(b, UNIQUES.cazador, []);
    for (let i = 0; i < 200; i++) {
      if (b.aspirants.length >= 3) b.aspirants = b.aspirants.filter((y) => y.unique !== undefined);
      arrive(b, []);
    }
    expect(b.aspirants.filter((y) => y.unique === 'cazador')).toHaveLength(1);
    const later = createBattle({ seed: 5, floor: 2, party: veteranParty().slice(0, 3), setting: 'ciudad', gone: ['cazador'] });
    later.party.forEach((a) => (a.level = 40));
    for (let i = 0; i < 200; i++) {
      later.aspirants = [];
      expect(arrive(later, []).unique).toBeUndefined();
    }
  });
});

describe('hiring and trading places', () => {
  it('aspirants are recruited for free; only a mercenary is hired, and waits until there is gold', () => {
    const b = roomy();
    withRequest(b, 'kills', 0);
    b.gold = 0;
    tickAspirants(b, []);
    expect(b.decision?.options[0]?.label).toBe('Reclutar');
    choose(b, 'join');
    expect(b.gold).toBe(0);
    expect(b.party).toHaveLength(4);
    const c = roomy();
    withRequest(c, 'gold', 50);
    c.gold = 0;
    tickAspirants(c, []);
    expect(c.decision).toBeNull();
    c.gold = 60;
    tickAspirants(c, []);
    expect(c.decision?.options[0]?.label).toContain('Contratar mercenario');
  });

  it('a full party can trade its weakest for them, who then waits at the fire', () => {
    const b = createBattle({ seed: 2, floor: 2, party: veteranParty(), mode: 'active', setting: 'ciudad', townMs: 600_000, gold: 10_000 });
    b.aspirantIn = Number.POSITIVE_INFINITY;
    b.party[3]!.level = 1;
    for (const a of b.party) if (a.id !== b.party[3]!.id) a.level = 5;
    const out = b.party[3]!;
    const x = withRequest(b, 'kills', 0);
    tickAspirants(b, []);
    const swap = b.decision?.options.find((o) => o.key.startsWith('swap:'));
    expect(swap?.key).toBe(`swap:${out.id}`);
    choose(b, swap!.key);
    expect(b.party.some((a) => a.id === x.id)).toBe(true);
    expect(b.party.some((a) => a.id === out.id)).toBe(false);
    expect(b.aspirants.some((y) => y.id === out.id)).toBe(true);
    expect(b.party).toHaveLength(5);
  });

  it('on its own a full party does not break itself up', () => {
    const b = createBattle({ seed: 2, floor: 2, party: veteranParty(), mode: 'farm', setting: 'ciudad', townMs: 600_000, gold: 10_000 });
    b.aspirantIn = Number.POSITIVE_INFINITY;
    withRequest(b, 'kills', 0);
    const before = b.party.map((a) => a.id);
    tickAspirants(b, []);
    expect(b.party.map((a) => a.id)).toEqual(before);
  });
});

describe('deciding from the card', () => {
  it('turning someone away sends them off', () => {
    const b = roomy();
    const x = withRequest(b, 'kills', 5);
    expect(decideAspirant(b, x.id, 'refuse', [])).toBe(true);
    expect(b.aspirants.some((y) => y.id === x.id)).toBe(false);
  });

  it('taking someone on needs their request met, then they join', () => {
    const b = roomy();
    const x = withRequest(b, 'kills', 5);
    expect(decideAspirant(b, x.id, 'join', [])).toBe(false);
    expect(b.party).toHaveLength(3);
    x.request.done = 5;
    expect(decideAspirant(b, x.id, 'join', [])).toBe(true);
    expect(b.party.some((a) => a.id === x.id)).toBe(true);
  });

  it('a mercenary needs the gold', () => {
    const b = roomy();
    const x = withRequest(b, 'gold', 50);
    b.gold = 10;
    expect(decideAspirant(b, x.id, 'join', [])).toBe(false);
    b.gold = 60;
    expect(decideAspirant(b, x.id, 'join', [])).toBe(true);
    expect(b.gold).toBe(10);
  });
});
