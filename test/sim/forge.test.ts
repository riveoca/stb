import { describe, expect, it } from 'vitest';
import { ARMOUR_COST, BLADE_COST, HILT_COST } from '@/data/crafting';
import { rollItem } from '@/data/items';
import { createBattle, run } from '@/sim/battle';
import { addMats, autoForge, dismantle, foeMats, forgeArmour, forgeBlock, forgeGold, forgeWeapon, matRoom, matsOf } from '@/sim/forge';
import { veteranParty } from '@/sim/party';
import { makeRng } from '@/sim/rng';
import { BAG_SLOTS, MAT_STACK, bagUsed } from '@/sim/survival';
import type { Foe, SimEvent } from '@/sim/types';

const town = (seed = 1) => createBattle({ seed, floor: 3, party: veteranParty(), setting: 'ciudad', gold: 500 });
const foe = (kind: string, elite = false): Foe => ({ id: 1, kind, level: 3, hp: 0, maxHp: 10, atk: 1, def: 1, swingMs: 1000, swing: 0, xp: 1, gold: 1, elite });

describe('materials', () => {
  it('foes leave what they are made of, and elites always leave some', () => {
    const b = town();
    const ev: SimEvent[] = [];
    for (let i = 0; i < 400; i++) foeMats(b, foe('tusker'), ev); // a beast: hide and bone
    expect(matsOf(b, 'cuero') + matsOf(b, 'hueso')).toBeGreaterThan(20);
    expect(matsOf(b, 'plata')).toBe(0);
    const c = town(2);
    foeMats(c, foe('legionary', true), ev);
    expect(Object.values(c.mats).reduce((s, n) => s + (n ?? 0), 0)).toBeGreaterThanOrEqual(2);
  });

  it('they stack in the bag and never overflow it', () => {
    const b = town();
    b.food = 0;
    b.potions = 0;
    expect(addMats(b, 'hierro', 15)).toBe(15);
    expect(bagUsed(b)).toBe(Math.ceil(15 / MAT_STACK));
    expect(matRoom(b, 'hierro')).toBe(5 + (BAG_SLOTS - 2) * MAT_STACK);
    addMats(b, 'cuero', 10_000);
    expect(bagUsed(b)).toBe(BAG_SLOTS);
    expect(addMats(b, 'plata', 1)).toBe(0);
  });
});

describe('the smithy', () => {
  it('forges a weapon of the materials chosen, for materials and gold, and puts it on', () => {
    const b = town();
    const a = b.party.find((x) => x.weapon === 'sword')!;
    addMats(b, 'plata', BLADE_COST);
    addMats(b, 'cuero', HILT_COST);
    const gold = b.gold;
    const price = forgeGold(b, 'arma');
    const it = forgeWeapon(b, a.id, 'plata', 'cuero', []);
    expect(it).not.toBeNull();
    expect(a.gear.blade).toBe('plata');
    expect(a.gear.hilt).toBe('cuero');
    expect(b.gold).toBe(gold - price);
    expect(matsOf(b, 'plata')).toBe(0);
    expect(matsOf(b, 'cuero')).toBe(0);
  });

  it("can't without the materials, the gold, or out of town", () => {
    const b = town();
    const a = b.party[0]!;
    expect(forgeWeapon(b, a.id, 'acero', 'madera', [])).toBeNull();
    addMats(b, 'acero', BLADE_COST);
    addMats(b, 'madera', HILT_COST);
    b.gold = 0;
    expect(forgeBlock(b, 'arma', { acero: 3, madera: 2 })).toBe('Falta oro.');
    b.gold = 500;
    b.setting = 'campo';
    expect(forgeWeapon(b, a.id, 'acero', 'madera', [])).toBeNull();
    b.setting = 'ciudad';
    expect(forgeWeapon(b, a.id, 'acero', 'madera', [])).not.toBeNull();
  });

  it('forges armour from one material', () => {
    const b = town();
    const a = b.party[0]!;
    addMats(b, 'acero', ARMOUR_COST);
    const it = forgeArmour(b, a.id, 'coraza', []);
    expect(it?.name.startsWith('Coraza')).toBe(true);
    expect(a.armor?.id).toBe(it?.id);
  });

  it('breaking a piece down gives its materials back', () => {
    const b = town();
    const it = rollItem(makeRng(4), 3, 'arma', { weapon: 'sword', rarity: 'comun' });
    it.make = { blade: 'obsidiana', hilt: 'hueso' };
    b.bag.push(it);
    expect(dismantle(b, it.id, [])).toBe(true);
    expect(b.bag).toHaveLength(0);
    expect(matsOf(b, 'obsidiana')).toBe(2);
    expect(matsOf(b, 'hueso')).toBe(1);
  });

  it('in farm mode the party forges on its own for whoever is badly equipped', () => {
    const b = town();
    b.mode = 'farm';
    const a = b.party.find((x) => x.unique === undefined)!;
    a.gear.power = 1;
    addMats(b, 'acero', 10);
    addMats(b, 'madera', 10);
    autoForge(b, []);
    expect(matsOf(b, 'acero')).toBeLessThan(10);
  });
});

describe('out in the fields', () => {
  it('a long outing gathers materials', () => {
    const b = createBattle({ seed: 5, floor: 2, party: veteranParty() });
    run(b, 600_000);
    expect(Object.keys(b.mats).length).toBeGreaterThan(0);
  });
});
