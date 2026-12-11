import { describe, it, expect } from 'vitest';
import palette from '../../tools/pixel/palette.json';
import { createBattle, step } from '@/sim/battle';
import { makeAdventurer } from '@/sim/party';
import { makeRng } from '@/sim/rng';
import { statsOf } from '@/sim/stats';
import { ALL_FOES } from '@/data/biomes';
import { BLADES, CHARMS, DRAWN, effectiveness, isFantasy, FOE_NATURE, HILTS, leechOf, makeName, makeOf, RECOLORABLE, rollMake } from '@/data/materials';

// What weapons are made of (src/data/materials.ts, docs/DISENO.md §7b).

describe('materials', () => {
  it('every colour is in the game palette, and every monster has a nature', () => {
    const inPalette = new Set(palette as string[]);
    for (const m of [...Object.values(BLADES), ...Object.values(HILTS)]) for (const c of m.ramp) expect(inPalette.has(c), `${m.name} ${c}`).toBe(true);
    for (const c of Object.values(CHARMS)) expect(inPalette.has(c.glow), c.name).toBe(true);
    for (const f of ALL_FOES) expect(FOE_NATURE[f.key], f.key).toBeDefined();
  });

  it('the blade sets the damage and the wear, the hilt the handling', () => {
    const plain = makeAdventurer({ id: 'a', name: 'A', weapon: 'sword', level: 10 });
    const obsidian = makeAdventurer({ id: 'b', name: 'B', weapon: 'sword', level: 10, make: { blade: 'obsidiana', hilt: 'cuero' } });
    expect(statsOf(obsidian).atk).toBeGreaterThan(statsOf(plain).atk);
    expect(statsOf(obsidian).swingMs).toBeLessThan(statsOf(plain).swingMs);
    expect(obsidian.gear.maxDurability).toBeLessThan(plain.gear.maxDurability);
    const bone = makeAdventurer({ id: 'c', name: 'C', weapon: 'sword', make: { blade: 'acero', hilt: 'hueso' } });
    expect(statsOf(bone).crit).toBeGreaterThan(statsOf(plain).crit);
  });

  it('silver for the dead, crystal for the arcane, fire against the cold and not against fire', () => {
    const steel = { blade: 'acero', hilt: 'madera' } as const;
    expect(effectiveness({ ...steel, blade: 'plata' }, 'revenant')).toBeGreaterThan(1.3);
    expect(effectiveness({ ...steel, blade: 'cristal' }, 'weaver')).toBeGreaterThan(1.3);
    expect(effectiveness({ ...steel, charm: 'fuego' }, 'frostwolf')).toBeGreaterThan(effectiveness(steel, 'frostwolf'));
    expect(effectiveness({ ...steel, charm: 'fuego' }, 'salamander')).toBeLessThan(effectiveness(steel, 'salamander'));
    expect(effectiveness({ ...steel, blade: 'obsidiana' }, 'shellback')).toBeLessThan(BLADES.obsidiana.dmg);
  });

  it('blood heals from what bleeds; poison does nothing to the dead', () => {
    const blood = { blade: 'acero', hilt: 'madera', charm: 'sangre' } as const;
    expect(leechOf(blood, 'tusker')).toBeGreaterThan(0);
    expect(leechOf(blood, 'revenant')).toBe(0);
    expect(effectiveness({ blade: 'acero', hilt: 'madera', charm: 'veneno' }, 'revenant')).toBe(1);
  });

  it('ice slows the foe struck', () => {
    const party = [makeAdventurer({ id: 'p', name: 'P', weapon: 'sword', isPlayer: true, level: 5, make: { blade: 'acero', hilt: 'madera', charm: 'hielo' } })];
    const b = createBattle({ seed: 2, floor: 1, party });
    let slowed = false;
    for (let i = 0; i < 3000 && !slowed; i++) {
      const before = new Map(b.foes.map((f) => [f.id, f.swing]));
      const ev = step(b);
      slowed = ev.some((e) => e.type === 'hit' && e.from === 'p' && (b.foes.find((f) => f.id === e.to)?.swing ?? 0) > (before.get(e.to as number) ?? 0));
    }
    expect(slowed).toBe(true);
  });

  it('weapons found vary; ones that cannot be drawn differently stay as drawn; names read well', () => {
    const rng = makeRng(4);
    const makes = Array.from({ length: 200 }, () => rollMake(rng, 'daggers', 10));
    expect(new Set(makes.map((m) => m.blade)).size).toBeGreaterThan(4);
    expect(new Set(makes.map((m) => m.hilt)).size).toBeGreaterThan(3);
    expect(makes.some((m) => m.charm !== undefined)).toBe(true);
    expect(rollMake(rng, 'shield', 10)).toEqual(DRAWN.shield);
    expect(RECOLORABLE).not.toContain('shield');
    expect(makeName('daggers', { blade: 'plata', hilt: 'cuero', charm: 'fuego' })).toBe('de plata, empuñadura de cuero, de fuego');
    expect(makeName('mace', makeOf('mace', {}))).toBe('de cristal, mango de oro');
  });

  it('fantasy materials are rare, only up the tower, and better than the plain ones', () => {
    const rng = makeRng(9);
    const low = Array.from({ length: 400 }, () => rollMake(rng, 'sword', 5));
    expect(low.some(isFantasy)).toBe(false);
    const high = Array.from({ length: 400 }, () => rollMake(rng, 'sword', 90));
    const share = high.filter(isFantasy).length / high.length;
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.6);
    expect(new Set(high.map((m) => m.blade))).toContain('mithril');
    for (const k of ['mithril', 'adamantita', 'oricalco', 'meteorito', 'dragon'] as const) {
      expect(BLADES[k].dmg * BLADES[k].dur, k).toBeGreaterThan(BLADES.acero.dmg * BLADES.acero.dur);
    }
    const holy = { blade: 'acero', hilt: 'madera', charm: 'luz' } as const;
    expect(effectiveness(holy, 'revenant')).toBeGreaterThan(1.5);
    const shadow = makeAdventurer({ id: 's', name: 'S', weapon: 'daggers', make: { blade: 'acero', hilt: 'hierro', charm: 'sombra' } });
    expect(statsOf(shadow).crit).toBeGreaterThan(statsOf(makeAdventurer({ id: 't', name: 'T', weapon: 'daggers' })).crit);
    expect(makeName('sword', { blade: 'dragon', hilt: 'elfica', charm: 'rayo' })).toBe('de colmillo de dragón, empuñadura de madera élfica, de rayo');
  });
});
