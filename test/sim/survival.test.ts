import { describe, it, expect } from 'vitest';
import { createBattle, die, run } from '@/sim/battle';
import { startingParty } from '@/sim/party';
import { atkMult, buyFood, dodgeMult, falters, foodPrice, levels, MAX_FOOD, MEAL_MS, START_MORALE, swingMult, tickSurvival } from '@/sim/survival';
import type { Battle, SimEvent } from '@/sim/types';

// Survival in the background (src/sim/survival.ts, docs/DISENO.md §4d).

const field = (seed = 1): Battle => createBattle({ seed, floor: 2, party: startingParty() });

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
    const b = createBattle({ seed: 1, floor: 2, party: startingParty(), setting: 'ciudad', gold: 100, food: 2 });
    tickSurvival(b, [], 100);
    expect(b.food).toBe(MAX_FOOD);
    expect(b.gold).toBe(100 - (MAX_FOOD - 2) * foodPrice(2));
    const poor = createBattle({ seed: 1, floor: 2, party: startingParty(), setting: 'ciudad', gold: foodPrice(2) * 3, food: 0 });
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
    const b = createBattle({ seed: 1, floor: 2, party: startingParty(), setting: 'ciudad', morale: 20 });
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
