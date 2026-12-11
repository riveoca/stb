import { describe, expect, it } from 'vitest';
import { itemScore, RARITIES, RARITY_ORDER, rollItem, rollRarity } from '@/data/items';
import { createBattle } from '@/sim/battle';
import { autoEquip, buyPrice, dropLoot, sellPrice, trade } from '@/sim/gear';
import type { SimEvent } from '@/sim/types';
import { bought, marketDay, priceOf, sold } from '@/sim/market';
import { veteranParty } from '@/sim/party';
import { makeRng } from '@/sim/rng';
import { statsOf } from '@/sim/stats';
import { BAG_SLOTS, bagUsed, foodRoom } from '@/sim/survival';

describe('rarities', () => {
  it('better rarities are rarer, and more common up the tower', () => {
    const count = (floor: number): number => {
      const rng = makeRng(3);
      let good = 0;
      for (let i = 0; i < 4000; i++) if (RARITY_ORDER.indexOf(rollRarity(rng, floor)) >= 2) good++;
      return good;
    };
    expect(count(1)).toBeLessThan(count(60));
    expect(count(1) / 4000).toBeLessThan(0.2);
  });

  it('a legendary piece beats a common one of the same floor', () => {
    const rng = makeRng(9);
    const common = rollItem(rng, 10, 'armadura', { rarity: 'comun' });
    const legend = rollItem(rng, 10, 'armadura', { rarity: 'legendario' });
    expect(itemScore(legend)).toBeGreaterThan(itemScore(common));
    expect(legend.maxDurability).toBeGreaterThan(common.maxDurability * 1.2);
    expect(legend.passive).toBeDefined();
    expect(RARITIES.legendario.value).toBeGreaterThan(RARITIES.comun.value);
  });
});

describe('equipment', () => {
  it('armour and bonuses raise the numbers', () => {
    const b = createBattle({ seed: 1, floor: 1, party: veteranParty() });
    const a = b.party[0]!;
    const before = statsOf(a);
    a.armor = { ...rollItem(makeRng(1), 10, 'armadura', { rarity: 'epico' }), affixes: { hp: 0.1 } };
    const after = statsOf(a);
    expect(after.def).toBeGreaterThan(before.def);
    expect(after.maxHp).toBeGreaterThan(before.maxHp);
  });

  it('the party puts on what is better and keeps what comes off in the bag', () => {
    const b = createBattle({ seed: 1, floor: 1, party: veteranParty() });
    const piece = rollItem(makeRng(2), 5, 'armadura', { rarity: 'raro' });
    b.bag.push(piece);
    autoEquip(b, []);
    expect(b.party.some((a) => a.armor?.id === piece.id)).toBe(true);
    expect(b.bag).toHaveLength(0);
    // a worse one stays in the bag
    const poor = { ...rollItem(makeRng(3), 1, 'armadura', { rarity: 'comun' }), power: 1 };
    for (const a of b.party) a.armor ??= rollItem(makeRng(4), 5, 'armadura', { rarity: 'raro' });
    b.bag.push(poor);
    autoEquip(b, []);
    expect(b.bag).toHaveLength(1);
  });

  it('a piece takes a bag slot; food stacks ten to a slot', () => {
    const b = createBattle({ seed: 1, floor: 1, party: veteranParty(), food: 10, potions: 0 });
    expect(bagUsed(b)).toBe(1);
    b.bag.push(rollItem(makeRng(5), 1, 'abalorio'));
    expect(bagUsed(b)).toBe(2);
    expect(foodRoom(b)).toBe((BAG_SLOTS - 2) * 10);
  });

  it('monsters leave equipment now and then, elites far more often', () => {
    const b = createBattle({ seed: 4, floor: 3, party: veteranParty() });
    const foe = { id: 1, kind: 'slime', level: 3, hp: 0, maxHp: 10, atk: 1, def: 0, swingMs: 1000, swing: 0, xp: 1, gold: 1, elite: false };
    let plain = 0;
    let elite = 0;
    for (let i = 0; i < 400; i++) {
      b.bag = [];
      dropLoot(b, foe, []);
      plain += b.bag.length;
      b.bag = [];
      const ev: SimEvent[] = [];
      dropLoot(b, { ...foe, elite: true }, ev);
      if (ev.some((e) => e.type === 'survival' && e.text.startsWith('Botín'))) elite++;
    }
    expect(elite).toBeGreaterThan(100);
    expect(plain).toBeLessThan(elite);
  });
});

describe('the market', () => {
  it('buying pushes a price up, selling pushes it down, and days bring it back', () => {
    const b = createBattle({ seed: 1, floor: 5, party: veteranParty() });
    const base = priceOf(b, 'armas', 100);
    bought(b, 'armas', 20);
    expect(priceOf(b, 'armas', 100)).toBeGreaterThan(base);
    for (let i = 0; i < 30; i++) marketDay(b, []);
    expect(Math.abs(b.market.armas - 1)).toBeLessThan(0.3);
    sold(b, 'armas', 20);
    expect(priceOf(b, 'armas', 100)).toBeLessThan(base);
  });

  it('a shop pays less than it asks, and prices rise up the tower', () => {
    const low = createBattle({ seed: 1, floor: 1, party: veteranParty() });
    const high = createBattle({ seed: 1, floor: 30, party: veteranParty() });
    const it = rollItem(makeRng(6), 5, 'arma', { weapon: 'sword' });
    expect(sellPrice(low, it)).toBeLessThan(buyPrice(low, it));
    expect(buyPrice(high, it)).toBeGreaterThan(buyPrice(low, it));
  });

  it('in town the leftovers are sold for gold', () => {
    const b = createBattle({ seed: 1, floor: 1, party: veteranParty(), gold: 0 });
    for (const a of b.party) a.armor = rollItem(makeRng(7), 30, 'armadura', { rarity: 'legendario' });
    b.bag.push({ ...rollItem(makeRng(8), 1, 'armadura', { rarity: 'comun' }), power: 1 });
    trade(b, []);
    expect(b.bag).toHaveLength(0);
    expect(b.gold).toBeGreaterThan(0);
  });
});
