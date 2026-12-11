import { describe, it, expect } from 'vitest';
import { createBattle, die, run, step } from '@/sim/battle';
import { choose } from '@/sim/decisions';
import { veteranParty } from '@/sim/party';
import { atkMult, BAG_SLOTS, HOME_TRIP_MS, bagUsed, buyFood, dodgeMult, falters, foodPrice, levels, MAX_FOOD, MEAL_MS, POTION_STOCK, START_MORALE, swingMult, tickSurvival } from '@/sim/survival';
import type { Battle, SimEvent } from '@/sim/types';

// Survival in the background (src/sim/survival.ts, docs/DISENO.md §4d).

const field = (seed = 1): Battle => createBattle({ seed, floor: 2, party: veteranParty() });

describe('food', () => {
  it('a new run starts with full rations; the party eats in the field', () => {
    const b = field();
    expect(b.food).toBe(MAX_FOOD);
    for (let t = 0; t < MEAL_MS * 3; t += 100) tickSurvival(b, [], 100);
    expect(b.food).toBeCloseTo(MAX_FOOD - 3, 5);
  });

  it('without food the party goes hungry: weaker, sadder, edgier, but nobody dies of it', () => {
    const b = field();
    b.food = 0.5;
    const events: SimEvent[] = [];
    for (let t = 0; t < MEAL_MS * 5; t += 100) tickSurvival(b, events, 100);
    expect(b.food).toBe(0);
    expect(events.some((e) => e.type === 'survival' && e.what === 'hungry')).toBe(true);
    expect(b.morale).toBeLessThan(START_MORALE);
    expect(b.party[0]!.stress).toBeGreaterThan(0);
    expect(atkMult(b, b.party[0]!)).toBeLessThan(1);
    expect(b.party.every((a) => a.alive)).toBe(true);
    expect(levels(b).food).toBe('mal');
  });

  it('in town the party buys what it can afford', () => {
    const b = createBattle({ seed: 1, floor: 2, party: veteranParty(), setting: 'ciudad', gold: 1000, food: 2 });
    const price = foodPrice(b);
    tickSurvival(b, [], 100);
    expect(b.food).toBe(MAX_FOOD);
    expect(b.gold).toBe(1000 - (MAX_FOOD - 2) * price);
    // buying a lot of it pushes the price up (sim/market)
    expect(foodPrice(b)).toBeGreaterThanOrEqual(price);
    const probe = createBattle({ seed: 1, floor: 2, party: veteranParty() });
    const poor = createBattle({ seed: 1, floor: 2, party: veteranParty(), setting: 'ciudad', gold: foodPrice(probe) * 3, food: 0 });
    expect(buyFood(poor)).toBe(3);
    expect(poor.gold).toBe(0);
  });
});

describe('sanity, fatigue and morale', () => {
  it('a death shakes everyone, cowards most, and lowers morale', () => {
    const b = field();
    die(b, b.party[1]!, 'tusker', []);
    const coward = b.party.find((a) => a.traits.includes('coward'))!;
    const other = b.party.find((a) => a.alive && !a.traits.includes('coward'))!;
    expect(coward.stress).toBeGreaterThan(other.stress ?? 0);
    expect(b.morale).toBeLessThan(START_MORALE);
  });

  it('fighting tires; tired arms are slower and dodge less', () => {
    const b = field(3);
    run(b, 120_000);
    const tired = b.party.filter((a) => a.alive).some((a) => (a.fatigue ?? 0) > 0);
    expect(tired).toBe(true);
    const a = b.party[0]!;
    a.fatigue = 100;
    expect(swingMult(a)).toBeGreaterThan(1.2);
    expect(dodgeMult(a)).toBe(0.5);
  });

  it('someone at breaking point sometimes freezes; calm people never do', () => {
    const b = field();
    const a = b.party[0]!;
    a.stress = 0;
    expect(Array.from({ length: 200 }, () => falters(b, a)).some(Boolean)).toBe(false);
    a.stress = 100;
    expect(Array.from({ length: 200 }, () => falters(b, a)).some(Boolean)).toBe(true);
  });

  it('the town rests the party: stress and fatigue go down, morale back toward the start', () => {
    const b = createBattle({ seed: 1, floor: 2, party: veteranParty(), setting: 'ciudad', morale: 20 });
    b.party.forEach((a) => ((a.stress = 80), (a.fatigue = 80)));
    for (let t = 0; t < 30_000; t += 100) tickSurvival(b, [], 100);
    expect(b.party[0]!.stress).toBeLessThan(80);
    expect(b.party[0]!.fatigue).toBeLessThan(30);
    expect(b.morale).toBeGreaterThan(20);
  });

  it('high morale hits harder', () => {
    const b = field();
    b.morale = 90;
    expect(atkMult(b, b.party[0]!)).toBeGreaterThan(1);
  });
});

describe('going home, and what town costs', () => {
  it('a spent party heads home on its own, eats on the road, and the outing ends at the gates', () => {
    const b = createBattle({ seed: 3, floor: 2, party: veteranParty(), mode: 'farm' });
    for (const a of b.party) a.fatigue = 90;
    const events: SimEvent[] = [];
    for (let i = 0; i < 2000 && b.outcome === 'fighting'; i++) events.push(...step(b));
    expect(events.some((e) => e.type === 'survival' && e.what === 'home')).toBe(true);
    expect(b.outcome).toBe('retreated');
    // the road home took its time (with nothing to fight)
    const left = events.findIndex((e) => e.type === 'survival' && e.what === 'home');
    expect(events.slice(left).some((e) => e.type === 'wave')).toBe(false);
    expect(b.t).toBeGreaterThanOrEqual(HOME_TRIP_MS);
  });

  it('in active mode it is a question, and staying puts it off', () => {
    const b = createBattle({ seed: 3, floor: 2, party: veteranParty(), mode: 'active' });
    for (const a of b.party) a.stress = 95;
    for (let i = 0; i < 400 && b.decision === null; i++) step(b);
    expect(b.decision?.kind).toBe('home');
    choose(b, 'stay');
    expect(b.homeAskIn).toBeGreaterThan(0);
    expect(b.homeward).toBe(0);
  });

  it('in town the smith and the shops take gold; the bag has room for so much', () => {
    const b = createBattle({ seed: 1, floor: 2, party: veteranParty(), setting: 'ciudad', rested: false, gold: 5000, potions: 0, food: 0 });
    for (const a of b.party) a.gear.durability = 0;
    const events: SimEvent[] = [];
    for (let i = 0; i < 50; i++) {
      events.push(...step(b));
      if (b.decision !== null) choose(b, b.decision.auto);
    }
    expect(b.party.every((a) => a.gear.durability === a.gear.maxDurability)).toBe(true);
    expect(b.potions).toBe(POTION_STOCK);
    expect(b.gold).toBeLessThan(5000);
    expect(bagUsed(b)).toBeLessThanOrEqual(BAG_SLOTS);
    expect(events.some((e) => e.type === 'survival' && e.what === 'errand')).toBe(true);
  });

  it('a full bag finds no room for what lies about', () => {
    const b = field();
    b.potions = BAG_SLOTS - 3;
    b.food = 3;
    for (let i = 0; i < 6000; i++) step(b);
    expect(bagUsed(b)).toBeLessThanOrEqual(BAG_SLOTS);
  });

  it('good moments lift spirits now and then', () => {
    let lifted = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const b = createBattle({ seed, floor: 1, party: veteranParty(), clock: 250_000 });
      for (let i = 0; i < 6000 && b.outcome === 'fighting'; i++) for (const e of step(b)) if (e.type === 'survival' && e.what === 'cheer') lifted++;
    }
    expect(lifted).toBeGreaterThan(0);
  });

  it('little to learn from foes far beneath you', () => {
    const low = createBattle({ seed: 2, floor: 1, party: veteranParty() });
    const high = createBattle({ seed: 2, floor: 1, party: veteranParty().map((a) => ({ ...a, level: 40 })) });
    run(low, 60_000);
    run(high, 60_000);
    const xpLow = low.party.reduce((s, a) => s + a.xp + a.level * 1000, 0) - 5000;
    const xpHigh = high.party.reduce((s, a) => s + a.xp, 0);
    expect(xpHigh).toBeLessThan(xpLow * 0.5);
  });
});
