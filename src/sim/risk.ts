import { FIELD_FOES, FOE_BASE, FOE_GROWTH } from '@/data/foes';
import { mitigate, statsOf } from './stats';
import type { Adventurer, RetreatPolicy } from './types';

// How dangerous a fight is for the party as it stands right now (docs/DISENO.md §4d): its level, gear and the
// gear's wear (through statsOf), its current life and its make-up, against a typical wave of the zone. Shown to
// the player and used to decide whether a retreat gets away.

export type RiskLabel = 'seguro' | 'bajo' | 'medio' | 'alto' | 'mortal';

export interface Risk {
  /** 0 (no danger) … 1 (deadly). */
  danger: number;
  label: RiskLabel;
  /** How many times longer the party lasts than the wave (≥ 1 means the party should win). */
  ratio: number;
}

/** A typical wave: two average field foes of the zone's level. */
const TYPICAL_WAVE = 2;

export function assessRisk(party: readonly Adventurer[], zoneLevel: number): Risk {
  const alive = party.filter((a) => a.alive && a.hp > 0);
  if (alive.length === 0) return { danger: 1, label: 'mortal', ratio: 0 };
  const lv = zoneLevel - 1;
  const avg = (k: 'hp' | 'atk' | 'def' | 'swingMs'): number => FIELD_FOES.reduce((s, f) => s + f[k], 0) / FIELD_FOES.length;
  const foeHp = FOE_BASE.hp * Math.pow(FOE_GROWTH.hp, lv) * avg('hp');
  const foeAtk = FOE_BASE.atk * Math.pow(FOE_GROWTH.atk, lv) * avg('atk');
  const foeDef = FOE_BASE.def * Math.pow(FOE_GROWTH.def, lv) * avg('def');
  const foeSwing = avg('swingMs');

  let partyDps = 0;
  let partyLife = 0;
  let defSum = 0;
  for (const a of alive) {
    const s = statsOf(a);
    partyDps += (mitigate(s.atk, foeDef) * (1 + s.crit * 0.6) * 1000) / s.swingMs;
    partyLife += a.hp;
    defSum += s.def;
  }
  const waveDps = (TYPICAL_WAVE * mitigate(foeAtk, defSum / alive.length) * 1000) / foeSwing;
  let ratio = partyLife / waveDps / ((TYPICAL_WAVE * foeHp) / partyDps);
  if (!alive.some((a) => a.weapon === 'shield')) ratio *= 0.8;
  if (!alive.some((a) => a.weapon === 'mace')) ratio *= 0.85;

  const danger = Math.max(0, Math.min(1, (6 - ratio) / 5));
  const label: RiskLabel = ratio >= 6 ? 'seguro' : ratio >= 3 ? 'bajo' : ratio >= 1.6 ? 'medio' : ratio >= 1 ? 'alto' : 'mortal';
  return { danger, label, ratio };
}

/** Life share under which someone calls the retreat, by policy. */
export const RETREAT_AT: Record<RetreatPolicy, number> = { prudent: 0.5, normal: 0.3, reckless: 0.12 };

/** Chance a retreat gets away, given how dangerous the fight is and who is running. */
export function retreatChance(danger: number, party: readonly Adventurer[]): number {
  const cowards = party.some((a) => a.alive && a.traits.includes('coward')) ? 0.1 : 0;
  return Math.max(0.2, Math.min(0.85, 0.85 - 0.6 * danger + cowards));
}
