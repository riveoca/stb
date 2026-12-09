import { makeAdventurer } from '@/sim/party';
import { chance, pick, type Rng } from '@/sim/rng';
import type { Adventurer, TraitKey } from '@/sim/types';
import { WEAPON_KINDS } from './weapons';

// Generated names (docs/DISENO.md §9): people, places, things. Built from parts so the same few lists give many
// combinations; everything is drawn from the battle's seeded rng (deterministic).

const START = ['Al', 'Bran', 'Cor', 'Da', 'Ed', 'Fen', 'Gar', 'Hel', 'Is', 'Jor', 'Ka', 'Lor', 'Mar', 'Ne', 'Or', 'Pe', 'Ri', 'Sel', 'Tor', 'Ul', 'Va', 'Yse', 'Zor'];
const END = ['an', 'ek', 'ia', 'ion', 'or', 'ra', 'wen', 'is', 'ur', 'eth', 'ina', 'o', 'ard', 'el', 'a', 'us', 'mir'];
const EPITHET = ['el Tuerto', 'la Roja', 'Mano de Hierro', 'el Viejo', 'la Silenciosa', 'Dos Monedas', 'el Manco', 'la Zorra'];

const PLACE = ['el Robledal', 'la Colina', 'el Paso', 'la Hondonada', 'el Vado', 'la Atalaya', 'el Molino', 'la Cantera', 'el Pantano', 'la Ermita'];
const OF = ['del Cuervo', 'de los Susurros', 'del Alba', 'de Ceniza', 'de las Brumas', 'del Ahorcado', 'de Piedra', 'del Viejo Rey', 'de las Polillas', 'sin Nombre'];

const TRINKET = ['un amuleto de hueso', 'una brújula que no apunta al norte', 'un mapa a medio quemar', 'una llave oxidada', 'un anillo con un escudo borrado', 'una flauta de caña', 'un frasco de luz'];

export function personName(rng: Rng): string {
  return pick(rng, START) + pick(rng, END);
}

/** A name with a nickname now and then ("Garion el Tuerto"). */
export function characterName(rng: Rng): string {
  const name = personName(rng);
  return chance(rng, 0.3) ? `${name} ${pick(rng, EPITHET)}` : name;
}

export function placeName(rng: Rng): string {
  return `${pick(rng, PLACE)} ${pick(rng, OF)}`;
}

export function trinket(rng: Rng): string {
  return pick(rng, TRINKET);
}

const TRAITS: TraitKey[] = ['coward', 'reckless', 'sturdy', 'quick'];

/** A random adventurer: any weapon, maybe a trait, at `level`. */
export function randomRecruit(rng: Rng, id: string, level: number, name?: string, given?: TraitKey[]): Adventurer {
  const weapon = pick(rng, WEAPON_KINDS);
  const traits = given ?? (chance(rng, 0.6) ? [pick(rng, TRAITS)] : []);
  return makeAdventurer({ id, name: name ?? personName(rng), weapon, level, traits });
}
