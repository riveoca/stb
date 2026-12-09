// The weapon families (docs/DISENO.md §4b). A weapon decides a fighter's role, their numbers and their weapon
// skill. Every number here is a starting value for balance (phase 9 tunes them); logic never hardcodes them.

export type WeaponKind = 'shield' | 'sword' | 'rapier' | 'daggers' | 'mace';
export type Row = 'front' | 'back';

/** What a weapon skill does when its charge is full. */
export type SkillEffect =
  | { kind: 'strike'; mult: number } // one heavy blow
  | { kind: 'flurry'; hits: number; mult: number } // several quick blows
  | { kind: 'guard'; defMult: number; ms: number } // harder to hurt for a while
  | { kind: 'mend'; share: number }; // heal the most hurt ally by a share of their life

export interface WeaponSkill {
  key: string;
  name: string;
  /** Blows landed to fill the charge. */
  charge: number;
  effect: SkillEffect;
}

export interface WeaponDef {
  kind: WeaponKind;
  name: string;
  row: Row;
  /** Level-1 values and growth per level. */
  hp: number;
  hpPerLevel: number;
  atk: number;
  atkPerLevel: number;
  def: number;
  defPerLevel: number;
  /** Ms between blows. */
  swingMs: number;
  crit: number;
  dodge: number;
  skill: WeaponSkill;
}

export const WEAPONS: Record<WeaponKind, WeaponDef> = {
  shield: {
    kind: 'shield',
    name: 'Espada y escudo',
    row: 'front',
    hp: 70,
    hpPerLevel: 14,
    atk: 7,
    atkPerLevel: 1.6,
    def: 30,
    defPerLevel: 3,
    swingMs: 1500,
    crit: 0.05,
    dodge: 0.03,
    skill: { key: 'bulwark', name: 'Muro de acero', charge: 5, effect: { kind: 'guard', defMult: 2.2, ms: 4000 } },
  },
  sword: {
    kind: 'sword',
    name: 'Espada',
    row: 'front',
    hp: 52,
    hpPerLevel: 10,
    atk: 11,
    atkPerLevel: 2.4,
    def: 16,
    defPerLevel: 2,
    swingMs: 1200,
    crit: 0.1,
    dodge: 0.05,
    skill: { key: 'rising_edge', name: 'Tajo ascendente', charge: 4, effect: { kind: 'strike', mult: 2.6 } },
  },
  rapier: {
    kind: 'rapier',
    name: 'Estoque',
    row: 'front',
    hp: 44,
    hpPerLevel: 8,
    atk: 9,
    atkPerLevel: 2,
    def: 10,
    defPerLevel: 1.4,
    swingMs: 850,
    crit: 0.18,
    dodge: 0.12,
    skill: { key: 'needle_rain', name: 'Lluvia de estocadas', charge: 6, effect: { kind: 'flurry', hits: 4, mult: 0.9 } },
  },
  daggers: {
    kind: 'daggers',
    name: 'Dagas',
    row: 'back',
    hp: 40,
    hpPerLevel: 7,
    atk: 8,
    atkPerLevel: 1.9,
    def: 8,
    defPerLevel: 1.2,
    swingMs: 700,
    crit: 0.22,
    dodge: 0.15,
    skill: { key: 'twin_fang', name: 'Colmillo doble', charge: 6, effect: { kind: 'flurry', hits: 2, mult: 1.6 } },
  },
  mace: {
    kind: 'mace',
    name: 'Maza',
    row: 'back',
    hp: 48,
    hpPerLevel: 9,
    atk: 6,
    atkPerLevel: 1.3,
    def: 14,
    defPerLevel: 1.8,
    swingMs: 1400,
    crit: 0.05,
    dodge: 0.05,
    skill: { key: 'second_wind', name: 'Segundo aliento', charge: 3, effect: { kind: 'mend', share: 0.35 } },
  },
};

export const WEAPON_KINDS = Object.keys(WEAPONS) as WeaponKind[];
