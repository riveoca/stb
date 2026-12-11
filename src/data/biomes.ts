import type { FoeKind } from './foes';
import { FIELD_FOES } from './foes';

// Where the fields of a floor lie (docs/DISENO.md, "Dónde pasa cada cosa"): every outing from town goes out into one
// of the floor's biomes. A biome sets the scene (src/assets/backdrops/<biome>.png), its monsters and which
// encounters fit there (data/encounters `biomes` / `avoid`). The town has its own scene ('ciudad').
// Temporary art from taskbar-legion (see CREDITOS.md).

export type Biome = 'pradera' | 'bosque' | 'humedal' | 'desierto' | 'nieve' | 'ruinas' | 'cueva' | 'volcan' | 'vacio';
/** What the strip shows: a biome, or the town. */
export type Scene = Biome | 'ciudad';

/** Where the aspirants wait in each zone (docs/DISENO.md §4b-bis): the town itself, a village, or a camp. */
export type RestKind = 'ciudad' | 'pueblo' | 'campamento';
export const REST_PLACE: Record<Scene, RestKind> = {
  ciudad: 'ciudad',
  pradera: 'pueblo',
  humedal: 'pueblo',
  bosque: 'campamento',
  desierto: 'campamento',
  nieve: 'campamento',
  ruinas: 'campamento',
  cueva: 'campamento',
  volcan: 'campamento',
  vacio: 'campamento',
};
export const REST_NAME: Record<RestKind, string> = { ciudad: 'la ciudad', pueblo: 'el pueblo', campamento: 'el campamento' };

export const SCENE_NAME: Record<Scene, string> = {
  pradera: 'Pradera',
  bosque: 'Bosque',
  humedal: 'Humedal',
  desierto: 'Desierto',
  nieve: 'Nieve',
  ruinas: 'Ruinas anegadas',
  cueva: 'Cavernas',
  volcan: 'Forjas volcánicas',
  vacio: 'El Vacío',
  ciudad: 'Ciudad',
};

/** The biomes of each floor, in a cycle of ten (the tower has a hundred). */
const FLOORS: Biome[][] = [
  ['pradera', 'bosque'],
  ['bosque', 'humedal'],
  ['desierto', 'ruinas'],
  ['nieve', 'cueva'],
  ['volcan', 'ruinas'],
  ['humedal', 'cueva'],
  ['desierto', 'volcan'],
  ['vacio', 'ruinas'],
  ['nieve', 'bosque'],
  ['vacio', 'volcan'],
];

export function biomesOf(floor: number): Biome[] {
  return FLOORS[(Math.max(1, floor) - 1) % FLOORS.length] ?? ['pradera'];
}

const foe = (key: string, name: string, sprite: string, hp: number, atk: number, def: number, swingMs: number): FoeKind => ({
  key,
  name,
  sprite,
  hp,
  atk,
  def,
  swingMs,
});

/** Each biome's monsters: a beast, a fighter, one that strikes from afar and a hanger-on. */
export const BIOME_FOES: Record<Biome, readonly FoeKind[]> = {
  pradera: [...FIELD_FOES, foe('scarecrow', 'Espantapájaros hueco', 'scarecrow', 1.1, 1.0, 1.1, 1500)],
  bosque: [
    FIELD_FOES[4] ?? foe('webber', 'Tejedora', 'spider', 0.8, 1.2, 0.7, 1200),
    foe('revenant', 'Aparecido del musgo', 'revenant', 1.3, 1.0, 1.1, 1700),
    foe('sporecaller', 'Sembrador de esporas', 'sporecaller', 0.8, 1.2, 0.7, 1300),
    foe('bellringer', 'Campanero del musgo', 'bellringer', 0.9, 0.9, 0.9, 1400),
  ],
  humedal: [
    FIELD_FOES[2] ?? foe('mire_toad', 'Sapo de charca', 'toad', 0.9, 1.1, 0.8, 1400),
    foe('drowned', 'Pescador ahogado', 'drowned', 1.2, 1.0, 1.0, 1600),
    foe('bogwitch', 'Bruja de la ciénaga', 'bogwitch', 0.8, 1.3, 0.6, 1300),
    foe('stiltwalker', 'Zancudo del pantano', 'stiltwalker', 1.0, 0.9, 0.9, 1500),
  ],
  desierto: [
    foe('scorpion', 'Escorpión de las dunas', 'scorpion', 1.0, 1.2, 1.2, 1300),
    foe('raider', 'Saqueador del cañón', 'raider', 1.1, 1.1, 1.0, 1400),
    foe('vulture', 'Buitre carroñero', 'vulture', 0.7, 1.0, 0.6, 1000),
    foe('hornblower', 'Portador del cuerno', 'hornblower', 1.0, 0.9, 1.0, 1600),
  ],
  nieve: [
    foe('frostwolf', 'Lobo de escarcha', 'frostwolf', 1.0, 1.2, 0.8, 1100),
    foe('monk', 'Monje caído', 'monk', 1.2, 1.0, 1.1, 1500),
    foe('rimewraith', 'Espectro de hielo', 'rimewraith', 0.8, 1.3, 0.7, 1300),
    foe('wheelturner', 'Giraruedas', 'wheelturner', 1.1, 0.9, 1.2, 1700),
  ],
  ruinas: [
    foe('crab', 'Cangrejo de marea', 'crab', 1.1, 0.9, 1.6, 1700),
    foe('legionary', 'Legionario percebe', 'legionary', 1.3, 1.0, 1.2, 1600),
    foe('siren', 'Sirena', 'siren', 0.8, 1.3, 0.6, 1200),
    foe('tideaugur', 'Augur de las mareas', 'tideaugur', 0.9, 1.1, 0.8, 1400),
  ],
  cueva: [
    FIELD_FOES[1] ?? foe('shellback', 'Escarabajo coraza', 'beetle', 1.0, 0.8, 1.6, 1800),
    FIELD_FOES[3] ?? foe('dusk_bat', 'Murciélago del ocaso', 'bat', 0.6, 0.9, 0.5, 900),
    foe('shardling', 'Esquirla viva', 'shardling', 1.0, 1.1, 1.4, 1500),
    foe('lightangler', 'Pescador de luz', 'lightangler', 0.9, 1.2, 0.7, 1300),
  ],
  volcan: [
    foe('salamander', 'Salamandra de magma', 'salamander', 1.0, 1.3, 1.0, 1300),
    foe('forgebrute', 'Bruto de la forja', 'smith', 1.4, 1.1, 1.2, 1800),
    foe('slagimp', 'Diablillo de escoria', 'slagimp', 0.7, 1.1, 0.6, 900),
    foe('stoker', 'Fogonero', 'stoker', 1.0, 1.0, 1.0, 1500),
  ],
  vacio: [
    foe('voidmaw', 'Fauces del vacío', 'voidmaw', 1.2, 1.3, 1.0, 1400),
    foe('echo', 'Eco de la grieta', 'echo', 1.0, 1.2, 1.0, 1300),
    foe('weaver', 'Tejedora de estrellas', 'weaver', 0.8, 1.4, 0.7, 1200),
    foe('hourbearer', 'Portador de horas', 'hourbearer', 1.1, 1.0, 1.2, 1600),
  ],
};

/** Every monster kind there is (for the renderer's sprite lookup). */
export const ALL_FOES: readonly FoeKind[] = [...new Map(Object.values(BIOME_FOES).flat().map((f) => [f.key, f])).values()];
