import type { Mood } from './moods';

// Aspirants (docs/DISENO.md §4b-bis): adventurers waiting at the rest spot on the left of the strip for the party to
// meet their request. Data only: what they ask, the stories they tell, and how long each character waits.
// `{foe}` is a monster of the zone, `{n}` the number asked, `{lvl}` a level.

export type RequestKind = 'kills' | 'waves' | 'elite' | 'gold' | 'favor' | 'healer' | 'noCoward' | 'leader';

export interface RequestDef {
  /** How often it comes up, against the others. */
  weight: number;
  /** Minutes of patience before the character's own factor (TESTING PACE: short). */
  minutes: number;
  /** What they ask, as they say it. */
  says: readonly string[];
}

export const REQUESTS: Record<RequestKind, RequestDef> = {
  kills: { weight: 3, minutes: 6, says: ['Demostrad lo que valéis: acabad con {n} monstruos.', 'Quiero ver cómo pelea este grupo: {n} monstruos.'] },
  waves: { weight: 2, minutes: 6, says: ['Aguantad {n} oleadas seguidas sin retiraros.', 'Un grupo que no huye: {n} oleadas sin retirada.'] },
  elite: { weight: 1, minutes: 8, says: ['Tumbad a una de esas bestias raras y os sigo.', 'Solo sigo a quien ha vencido a un monstruo raro.'] },
  gold: { weight: 2, minutes: 4, says: ['Mis servicios cuestan {n} de oro.', 'Por {n} de oro soy vuestro.'] },
  favor: { weight: 3, minutes: 8, says: ['Acabad con {n} «{foe}» y os debo la vida.', 'Matad {n} «{foe}» y mi espada es vuestra.'] },
  healer: { weight: 1, minutes: 5, says: ['No voy a ningún sitio sin alguien que cure (una maza en el grupo).'] },
  noCoward: { weight: 1, minutes: 5, says: ['No viajo con cobardes.'] },
  leader: { weight: 1, minutes: 5, says: ['Solo sigo a un líder de nivel {lvl} o más.'] },
};

/** The stories behind a favour: what the zone's monsters did to them. */
export const FAVOR_STORIES: readonly string[] = [
  '«{foe}»: así llaman a lo que arrasó la granja de su familia.',
  'Unos «{foe}» se llevaron a su hermano al bosque.',
  'Desde que llegaron los «{foe}», nadie de su aldea sale de noche.',
  'Vio a unos «{foe}» matar a su maestro.',
  'Juró no dormir tranquilo mientras queden «{foe}» cerca del camino.',
];

/** Who they are, for every other request. */
export const STORIES: readonly string[] = [
  'Fue soldado de la guardia hasta que la ciudad cerró sus puertas.',
  'Perdió a su grupo en el piso de abajo y busca uno nuevo.',
  'Dice que quiere llegar a la cima antes que nadie.',
  'Lleva semanas en la fogata esperando a un grupo que valga la pena.',
  'Era cazador de recompensas; ahora caza una salida.',
  'Huyó de su gremio y no quiere hablar de ello.',
  'Busca a alguien que subió a la torre hace años.',
  'Vendió todo lo que tenía para comprar su arma.',
];

/** How long each character waits (times the request's minutes), and what makes them leave on their own. */
export const PATIENCE: Record<Mood, number> = {
  amable: 1.5,
  astuto: 1.1,
  cobarde: 1,
  codicioso: 0.9,
  orgulloso: 0.7,
  violento: 0.6,
};

/** A greedy one asks for more gold. */
export const GREED = 1.6;
