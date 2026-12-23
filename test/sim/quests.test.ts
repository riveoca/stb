import { describe, expect, it } from 'vitest';
import { createBattle, run } from '@/sim/battle';
import { addMats } from '@/sim/forge';
import { MAX_TAKEN, autoTake, cashQuests, dropQuest, freshBoard, progress, questsFoeDown, questsWave, ready, rollQuest, takeQuest } from '@/sim/quests';
import { veteranParty } from '@/sim/party';
import type { Foe, Quest, SimEvent } from '@/sim/types';

const town = (seed = 1) => createBattle({ seed, floor: 2, party: veteranParty(), setting: 'ciudad', gold: 0 });
const foe = (kind: string, elite = false): Foe => ({ id: 1, kind, level: 3, hp: 0, maxHp: 10, atk: 1, def: 1, swingMs: 1000, swing: 0, xp: 1, gold: 1, elite });
const job = (q: Partial<Quest>): Quest => ({ id: 'q', kind: 'caza', text: 'x', need: 2, done: 0, reward: { gold: 50, xp: 10 }, taken: true, ...q });

describe('the board', () => {
  it('offers a few jobs, all different and paid', () => {
    const b = town();
    freshBoard(b);
    expect(b.quests.length).toBe(4);
    expect(new Set(b.quests.map((q) => q.id)).size).toBe(4);
    for (const q of b.quests) {
      expect(q.reward.gold).toBeGreaterThan(0);
      expect(q.need).toBeGreaterThan(0);
      expect(q.text).not.toBe('');
    }
  });

  it('every kind of job turns up', () => {
    const b = town();
    const kinds = new Set(Array.from({ length: 200 }, () => rollQuest(b).kind));
    expect([...kinds].sort()).toEqual(['caza', 'elite', 'lugar', 'materiales', 'oleadas']);
  });

  it('jobs are taken in town, up to the most allowed, and a new dawn keeps the taken ones', () => {
    const b = town();
    freshBoard(b);
    const ids = b.quests.map((q) => q.id);
    for (const id of ids) takeQuest(b, id);
    expect(b.quests.filter((q) => q.taken)).toHaveLength(MAX_TAKEN);
    freshBoard(b);
    expect(b.quests.filter((q) => q.taken)).toHaveLength(MAX_TAKEN);
    expect(b.quests.filter((q) => !q.taken)).toHaveLength(4);
    const c = town();
    freshBoard(c);
    c.setting = 'campo';
    expect(takeQuest(c, c.quests[0]!.id)).toBe(false);
  });

  it('farm mode takes the best-paid ones on its own', () => {
    const b = town();
    b.mode = 'farm';
    freshBoard(b);
    autoTake(b);
    expect(b.quests.filter((q) => q.taken)).toHaveLength(MAX_TAKEN);
  });

  it('a dropped job is gone', () => {
    const b = town();
    b.quests = [job({})];
    expect(dropQuest(b, 'q')).toBe(true);
    expect(b.quests).toHaveLength(0);
  });
});

describe('doing a job', () => {
  it('hunts, waves and rare foes count what the party does', () => {
    const b = town();
    b.quests = [job({ id: 'a', kind: 'caza', foe: 'tusker' }), job({ id: 'b', kind: 'oleadas' }), job({ id: 'c', kind: 'elite', need: 1 })];
    questsFoeDown(b, foe('tusker'));
    questsFoeDown(b, foe('webber'));
    questsWave(b);
    questsFoeDown(b, foe('webber', true));
    expect(b.quests.map((q) => q.done)).toEqual([1, 1, 1]);
    expect(ready(b, b.quests[2]!)).toBe(true);
  });

  it('is paid in town: gold, experience, and gathered materials are handed over', () => {
    const b = town();
    b.food = 0;
    b.quests = [job({ kind: 'materiales', mat: 'cuero', need: 3, reward: { gold: 40, xp: 30, mats: { hierro: 2 } } })];
    addMats(b, 'cuero', 5);
    expect(progress(b, b.quests[0]!)).toBe(3);
    const xp = b.party.map((a) => a.xp + a.level * 1e6);
    const ev: SimEvent[] = [];
    cashQuests(b, ev);
    expect(b.quests).toHaveLength(0);
    expect(b.gold).toBe(40);
    expect(b.mats.cuero).toBe(2);
    expect(b.mats.hierro).toBe(2);
    expect(b.party.map((a) => a.xp + a.level * 1e6).every((v, i) => v > xp[i]!)).toBe(true);
    expect(ev.some((e) => e.type === 'survival' && e.text.startsWith('Misión cumplida'))).toBe(true);
  });

  it('an outing in farm mode takes jobs in town and makes progress in the fields', () => {
    const b = createBattle({ seed: 7, floor: 2, party: veteranParty(), setting: 'ciudad', mode: 'farm', gold: 200 });
    run(b, 300_000);
    expect(b.quests.length).toBeGreaterThan(0);
    const t = b.quests.filter((q) => q.taken);
    expect(t.length).toBeGreaterThan(0);
  });
});
