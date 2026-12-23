import { beforeEach, describe, expect, it } from 'vitest';
import { readSave, SAVE_KEY, writeSave, type SaveStore } from '@/game/save';
import { veteranParty } from '@/sim/party';

class MemoryStore implements SaveStore {
  data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
}

const run = () => ({ seed: 7, floor: 3, party: veteranParty(), gold: 120, places: [], clock: 5000, mode: 'active' as const, monument: [] });

describe('save', () => {
  it('reads back what it wrote', () => {
    const store = new MemoryStore();
    expect(writeSave(run(), store)).toBe(true);
    const back = readSave(store);
    expect(back?.floor).toBe(3);
    expect(back?.gold).toBe(120);
    expect(back?.party.map((a) => a.id)).toEqual(run().party.map((a) => a.id));
  });

  it('refuses damaged saves, other versions, and runs whose player has fallen', () => {
    const store = new MemoryStore();
    store.setItem(SAVE_KEY, '{not json');
    expect(readSave(store)).toBeNull();
    writeSave(run(), store);
    store.setItem(SAVE_KEY, (store.getItem(SAVE_KEY) ?? '').replace('"v":1', '"v":99'));
    expect(readSave(store)).toBeNull();
    const dead = run();
    dead.party = dead.party.map((a) => (a.isPlayer ? { ...a, alive: false } : a));
    writeSave(dead, store);
    expect(readSave(store)).toBeNull();
  });
});

describe('session and save', () => {
  beforeEach(() => {
    (globalThis as { localStorage?: SaveStore }).localStorage = new MemoryStore();
  });

  it('a new session picks the run up where the last one saved it, in town', async () => {
    const { Session } = await import('@/game/session');
    const a = new Session(1);
    a.createHero({ name: 'Iris', sex: 'mujer', weapon: 'mace' });
    a.battle.gold = 321;
    a.battle.party[0]!.level = 6;
    a.save();
    a.dispose();
    const b = new Session(2);
    expect(b.battle.gold).toBe(321);
    expect(b.battle.party[0]?.level).toBe(6);
    expect(b.battle.setting).toBe('ciudad');
    expect(b.battle.party[0]?.name).toBe('Iris');
    b.dispose();
  });

  it('a new run waits, unsaved, until the player makes their character', async () => {
    const { Session, useGame } = await import('@/game/session');
    const a = new Session(4);
    expect(useGame.getState().creating).toBe(true);
    a.save();
    expect(readSave()).toBeNull();
    const t = a.battle.t;
    a.update(5000);
    expect(a.battle.t).toBe(t); // nothing moves meanwhile
    a.createHero({ name: '  Rhea  ', sex: 'mujer', weapon: 'rapier', look: 'hero_rapier_azul' });
    const p = a.battle.party[0]!;
    expect([p.name, p.sex, p.weapon, p.look, p.isPlayer]).toEqual(['Rhea', 'mujer', 'rapier', 'hero_rapier_azul', true]);
    expect(useGame.getState().creating).toBe(false);
    expect(readSave()).not.toBeNull();
    expect(useGame.getState().maker.last.name).toBe('  Rhea  ');
    a.dispose();
  });

  it('a run lost to the player’s death leaves no save behind', async () => {
    const { Session } = await import('@/game/session');
    const a = new Session(3);
    a.createHero({ name: 'Tú', sex: 'hombre', weapon: 'sword' });
    a.save();
    expect(readSave()).not.toBeNull();
    a.battle.party.find((p) => p.isPlayer)!.alive = false;
    a.save();
    expect(readSave()).toBeNull();
    a.dispose();
  });
});
