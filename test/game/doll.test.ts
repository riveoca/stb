import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import dollJson from '@/assets/figs/layers/doll.json';
import { BOOTS, cleanDoll, CLOTHES, DEFAULT_DOLL, HAIR_COLOURS, HAIRS, HELMETS, layersOf, pickSheet, type Doll } from '@/data/doll';
import { WEAPONS, type WeaponKind } from '@/data/weapons';
import { readSave, SAVE_KEY, writeSave, type SaveStore } from '@/game/save';
import { makeAdventurer, startingParty, veteranParty } from '@/sim/party';

const DIR = 'src/assets/figs/layers';
const sheetsIn = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.png')) : []);
const has = (dir: string) => (name: string): boolean => existsSync(`${dir}/${name}.png`);
const sizeOf = (file: string): [number, number] => {
  const b = readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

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

const picked: Doll = { hair: 'coleta', hairColour: 'rubio', clothes: 'coraza', boots: 'grebas', helmet: 'yelmo' };

describe('the layers of a character', () => {
  it('stacks from the far hand to the near one', () => {
    const names = layersOf({ ...picked, helmet: 'ninguno' }, 'mujer', 'shield').map((l) => l.sheet);
    expect(names).toEqual(['weapon_shield_back', 'hair_coleta_back', 'body', 'clothes_coraza', 'boots_grebas', 'hair_coleta', 'weapon_shield']);
  });

  it('hides the hair a helmet covers', () => {
    const hair = (helmet: string): string[] => layersOf({ ...picked, helmet }, 'mujer', 'sword').filter((l) => l.slot === 'hair').map((l) => l.sheet);
    expect(hair('ninguno')).toEqual(['hair_coleta_back', 'hair_coleta']);
    expect(hair('yelmo')).toEqual(['hair_coleta_back']);
    expect(hair('capucha')).toEqual([]);
  });

  it('prefers a finished drawing to a stand-in, and the one for their sex to the common one', () => {
    const body = layersOf(DEFAULT_DOLL, 'mujer', 'sword').find((l) => l.slot === 'body')!;
    const among = (...names: string[]) => (n: string): boolean => names.includes(n);
    expect(pickSheet(body, among(), among('body_mujer', 'body'))).toEqual({ name: 'body_mujer', provisional: true });
    expect(pickSheet(body, among('body'), among('body_mujer'))).toEqual({ name: 'body', provisional: false });
    expect(pickSheet(body, among('body', 'body_mujer'), among())).toEqual({ name: 'body_mujer', provisional: false });
    expect(pickSheet(body, among(), among())).toBeNull();
  });

  it('every choice has its sheet, for both sexes', () => {
    const missing = new Set<string>();
    for (const sex of ['hombre', 'mujer'] as const)
      for (const weapon of Object.keys(WEAPONS) as WeaponKind[])
        for (const hair of HAIRS)
          for (const clothes of CLOTHES)
            for (const boots of BOOTS)
              for (const helmet of HELMETS)
                for (const l of layersOf({ hair: hair.key, hairColour: HAIR_COLOURS[0]!.key, clothes: clothes.key, boots: boots.key, helmet: helmet.key }, sex, weapon))
                  if (l.needed && pickSheet(l, has(DIR), has(`${DIR}/provisional`)) === null) missing.add(`${l.sheet} (${sex})`);
    expect([...missing]).toEqual([]);
  });

  it('every sheet and mask is laid out on the shared timeline', () => {
    const size = [dollJson.w * dollJson.cols, dollJson.h * Object.keys(dollJson.anims).length];
    expect(Object.keys(dollJson.anims)).toEqual(['idle', 'run', 'attack', 'hurt', 'death']);
    for (const a of Object.values(dollJson.anims)) expect(a.ms).toHaveLength(a.n);
    const dirs = [DIR, `${DIR}/masks`, `${DIR}/provisional`, `${DIR}/provisional/masks`];
    for (const dir of dirs) for (const f of sheetsIn(dir)) expect([`${dir}/${f}`, ...sizeOf(`${dir}/${f}`)]).toEqual([`${dir}/${f}`, ...size]);
  });
});

describe('the layered character in the save', () => {
  beforeEach(() => {
    (globalThis as { localStorage?: SaveStore }).localStorage = new MemoryStore();
  });
  const run = () => ({ seed: 7, floor: 3, gold: 120, places: [], clock: 5000, mode: 'active' as const, monument: [] });

  it('comes back as it was chosen, and is offered again next time', async () => {
    const { Session, useGame } = await import('@/game/session');
    const a = new Session(1);
    a.createHero({ name: 'Iris', sex: 'mujer', weapon: 'mace', doll: picked });
    a.dispose();
    const b = new Session(2);
    expect(b.battle.party[0]).toMatchObject({ name: 'Iris', sex: 'mujer', weapon: 'mace', doll: picked });
    expect(useGame.getState().kit[0]?.layered).toMatchObject({ doll: picked, sex: 'mujer', weapon: 'mace' });
    expect(useGame.getState().maker.last.doll).toEqual(picked);
    b.dispose();
  });

  it('a save from before layers loads unchanged: everyone keeps their drawing', async () => {
    const store = new MemoryStore();
    const before = [{ ...veteranParty()[0]!, sex: 'mujer' as const, look: 'hero_sword' }, ...veteranParty().slice(1)];
    writeSave({ ...run(), party: before }, store);
    expect(store.getItem(SAVE_KEY)).not.toContain('doll');
    expect(readSave(store)?.party).toEqual(before);
    (globalThis as { localStorage?: SaveStore }).localStorage = store;
    const { Session, useGame } = await import('@/game/session');
    const s = new Session(1);
    expect(s.battle.party.every((a) => a.doll === undefined)).toBe(true);
    expect(useGame.getState().kit.every((k) => k.layered === null)).toBe(true);
    s.dispose();
  });

  it('a piece that no longer exists becomes the first of its kind', () => {
    const store = new MemoryStore();
    writeSave({ ...run(), party: startingParty({ name: 'Iris', sex: 'mujer', weapon: 'sword', doll: { ...picked, hair: 'trenza' } }) }, store);
    expect(readSave(store)?.party[0]?.doll).toEqual({ ...picked, hair: 'corto' });
    expect(cleanDoll({})).toEqual(DEFAULT_DOLL);
    expect(cleanDoll('x')).toBeUndefined();
    expect(cleanDoll(undefined)).toBeUndefined();
  });

  it('is only looks: the numbers are the same', () => {
    const base = { id: 'you', name: 'Iris', weapon: 'sword' as const, isPlayer: true };
    const { doll, ...rest } = makeAdventurer({ ...base, doll: picked });
    expect(doll).toEqual(picked);
    expect(rest).toEqual(makeAdventurer(base));
  });
});
