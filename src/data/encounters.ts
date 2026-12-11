import { next, pick } from '@/sim/rng';
import type { Check, Kit } from '@/sim/encounters';
import { zoneGold } from '@/sim/encounters';
import { potionRoom } from '@/sim/survival';
import { BASE_PRICE, bought, priceOf } from '@/sim/market';
import type { Adventurer, Battle, PlaceKind, Setting, Vars } from '@/sim/types';
import type { Biome } from './biomes';
import { looks, moodOf, MOODS, rollMood, talkMod, type Mood } from './moods';
import { characterName, personName, placeName, trinket } from './names';

// What can happen on the way (docs/DISENO.md §2, active mode). Each encounter is data:
// - weight / when: how often and when it comes up (weight 0: only reached by a chain, the queue or a revisit);
// - where / biomes / avoid / time: where and when it can come up on its own (default: the fields, any biome, any
//   hour). The town is safe: only people and errands there,
//   nothing that ambushes or brings monsters (Kit.ambush refuses in town anyway);
// - road: it can also happen on the way back to a place;
// - vars: what it rolls when it comes up — names, places, prices and, for people, a MOOD (data/moods.ts);
// - options: the buttons; one with a `check` is a gamble (ok / fail), its odds shown on the button;
// - onTimeout: what happens when nobody answers in time (every encounter has a clock). People react by mood: a
//   violent challenger attacks, a coward leaves, a greedy bandit takes more, a kind stranger helps anyway.
// Places (chests, ruins, caves, dungeons) can be left for later with `k.mark(...)`: they stay on the map and the
// party can go back (sim/encounters travelTo → 'revisit'), and things may have changed by then.
// Add encounters freely: nothing else needs to change.

export interface OptionDef {
  key: string;
  label: string | ((v: Vars, b: Battle) => string);
  hint: string | ((v: Vars, b: Battle) => string);
  /** Offered only when this holds. */
  when?: (b: Battle, v: Vars) => boolean;
  check?: Check | ((v: Vars, b: Battle) => Check);
  ok: (k: Kit) => void;
  fail?: (k: Kit) => void;
}

export interface EncounterDef {
  key: string;
  weight: number;
  /** Where it can come up on its own (default ['campo']). Chains and revisits ignore it. */
  where?: Setting[];
  /** Out in the fields: only in these biomes / never in these (data/biomes). */
  biomes?: Biome[];
  avoid?: Biome[];
  /** Only by day / only at night. */
  time?: 'day' | 'night';
  when?: (b: Battle) => boolean;
  /** Can also happen on the way back to a place. */
  road?: boolean;
  /** Rolled when it comes up (`carried`: what a chain or the queue passed on, plus `variant`). Use b.rng only. */
  vars?: (b: Battle, carried: Vars) => Vars;
  title: (v: Vars, b: Battle) => string;
  options: OptionDef[];
  /** The prudent option (farm mode; and the timeout when there is no onTimeout). */
  auto: string;
  /** Ms to answer (default sim/encounters DEFAULT_CLOCK_MS). */
  clockMs?: number;
  /** What happens when nobody answers in time. */
  onTimeout?: (k: Kit) => void;
}

// ── Helpers ─────────────────────────────────────────────────────────────────────────────────────────────────────

const alive = (b: Battle): Adventurer[] => b.party.filter((a) => a.alive);
const has = (b: Battle, w: Adventurer['weapon']): boolean => alive(b).some((a) => a.weapon === w);
const price = (b: Battle, mult: number): number => Math.max(1, Math.round(zoneGold(b) * mult));
const afford = (key: string) => (b: Battle, v: Vars) => b.gold >= Number(v[key] ?? Infinity);
const worn = (b: Battle): boolean => alive(b).some((a) => a.gear.durability < a.gear.maxDurability * 0.7);
const room = (b: Battle): boolean => alive(b).length < 5;
const s = (v: Vars, k: string): string => String(v[k] ?? '');
const n = (v: Vars, k: string): number => Number(v[k] ?? 0);
/** One of several ways to say the same thing, fixed per encounter (vars.variant). */
const vary = (v: Vars, ways: string[]): string => ways[n(v, 'variant') % ways.length] ?? ways[0] ?? '';
const you = (k: Kit): Adventurer | undefined => k.alive.find((a) => a.isPlayer);
const is = (v: Vars, ...moods: Mood[]): boolean => moods.includes(moodOf(v));
/** A person: a name and a mood from `weights`. */
const npc = (b: Battle, weights: Partial<Record<Mood, number>>, full = false): Vars => ({
  name: full ? characterName(b.rng) : personName(b.rng),
  mood: rollMood(b.rng, weights),
});
const who = (v: Vars): string => `${s(v, 'name')}, ${looks(v)}`;
const talk = (mod = 0) => (v: Vars): Check => ({ stat: 'carisma', mod: talkMod(v) + mod });
const leave = { key: 'leave', label: 'Seguir', hint: 'Seguir adelante sin más.', ok: (k: Kit) => void k.say('Seguís adelante.') };
/** "Leave it for later": the place goes on the map (only offered if it is not there yet). */
const later = (kind: PlaceKind, name: (v: Vars) => string, nextKey: string): OptionDef => ({
  key: 'mark',
  label: 'Volver luego',
  hint: 'Apuntarlo en el mapa para volver otro día (puede cambiar mientras tanto).',
  when: (_b, v) => v.place === undefined,
  ok: (k) => void k.mark(kind, name(k.v), { next: nextKey }),
});
/** Where a place picks up again: its encounter, with what it had rolled. */
const resumeAt = (k: Kit): { key: string; vars: Vars } | null => {
  const p = k.place;
  return p === undefined ? null : { key: String(p.vars.next ?? 'chest'), vars: { ...p.vars, place: p.id, depth: Math.max(1, p.depth) } };
};

/** What a rumour in town can point to: the place kind, how it is named on the map, and where it picks up. */
const RUMOURS: Record<'ruins' | 'cave' | 'dungeon' | 'chest', { of: string; name: string; next: string }> = {
  ruins: { of: 'unas ruinas olvidadas', name: 'Ruinas', next: 'ruins' },
  cave: { of: 'una cueva que nadie ha bajado', name: 'Cueva', next: 'cave' },
  dungeon: { of: 'una mazmorra sin saquear', name: 'Mazmorra', next: 'dungeon_room' },
  chest: { of: 'un cofre escondido', name: 'Cofre', next: 'chest' },
};
const rumour = (v: Vars) => RUMOURS[s(v, 'kind') as keyof typeof RUMOURS] ?? RUMOURS.ruins;
/** The rumoured place goes on the map, to go to once out of town. */
const markRumour = (k: Kit): void => {
  const r = rumour(k.v);
  k.mark(s(k.v, 'kind') as PlaceKind, `${r.name} en ${s(k.v, 'spot')}`, { next: r.next, spot: s(k.v, 'spot') });
};

const LORE = [
  'Dice que cada piso guarda a un guardián que nunca duerme.',
  'Habla de una escalera que solo aparece cuando cae el jefe.',
  'Asegura que en el piso 10 un muro de hierro detuvo a cien aventureros.',
  'Murmura que la cima no es el final, sino una puerta.',
  'Cuenta que los monstruos raros llevan oro en el estómago.',
  'Jura que hay mazmorras que cambian de forma cuando nadie mira.',
];

// ── The encounters ──────────────────────────────────────────────────────────────────────────────────────────────

export const ENCOUNTERS: EncounterDef[] = [
  // ── Routes ──────────────────────────────────────────────────────────────────────────────────────────────────
  {
    key: 'crossroads',
    weight: 3,
    vars: (b) => ({ a: placeName(b.rng), b: placeName(b.rng) }),
    title: (v) => vary(v, ['Una bifurcación en el camino', 'El sendero se divide', 'Tres caminos, ningún cartel']),
    options: [
      {
        key: 'wild',
        label: (v) => `Por ${s(v, 'a')}`,
        hint: 'Una ruta salvaje: monstruos más duros y más botín durante 4 oleadas.',
        ok: (k) => k.effect({ key: 'route', label: `Ruta: ${s(k.v, 'a')}`, waves: 4, foes: 1.25, gold: 1.6 }),
      },
      {
        key: 'road',
        label: 'Camino principal',
        hint: 'El camino de siempre. A veces se cruza gente.',
        ok: (k) => {
          k.say('Seguís por el camino principal.');
          if (k.roll() < 0.4) k.then(pick(k.b.rng, ['merchant', 'bard', 'smith', 'volunteer', 'pilgrims', 'knight']));
        },
      },
      {
        key: 'shortcut',
        label: (v) => `Atajo por ${s(v, 'b')}`,
        hint: 'Un barranco empinado: experiencia si sale bien, golpes y equipo dañado si no.',
        check: { stat: 'agilidad', mod: -0.05 },
        ok: (k) => k.say('El atajo funciona.').xp(3),
        fail: (k) => {
          k.say('Resbaláis por el barranco.');
          k.hurt(0.2, 'random', 'Caída en un barranco');
          k.gear(-8);
        },
      },
    ],
    auto: 'road',
    onTimeout: (k) => void k.say('El grupo sigue por el camino principal.'),
  },
  {
    key: 'fog',
    avoid: ['desierto', 'volcan', 'cueva'],
    weight: 1.5,
    road: true,
    title: (v) => vary(v, ['Una niebla espesa cubre el camino', 'La bruma no deja ver ni las manos', 'Niebla, y algo se mueve en ella']),
    options: [
      {
        key: 'push',
        label: 'Avanzar a ciegas',
        hint: 'Cruzarla ya: experiencia, o meterse de lleno en una emboscada.',
        check: { stat: 'agilidad' },
        ok: (k) => k.say('Atravesáis la niebla.').xp(1.5),
        fail: (k) => k.ambush(1),
      },
      { key: 'wait', label: 'Esperar', hint: 'Descansar hasta que levante.', ok: (k) => k.heal(0.15) },
    ],
    auto: 'wait',
    onTimeout: (k) => {
      if (k.roll() < 0.4) k.say('La niebla se os echa encima.').ambush(0);
      else k.say('La niebla levanta sola.').heal(0.1);
    },
  },
  {
    key: 'tracks',
    weight: 1,
    road: true,
    title: (v) => vary(v, ['Huellas frescas de algo grande', 'Ramas rotas a la altura de un hombre', 'Un rastro de sangre que se aleja']),
    options: [
      {
        key: 'follow',
        label: 'Seguir el rastro',
        hint: 'Cazarlo: más oro durante 2 oleadas… o que os cace a vosotros.',
        check: { stat: 'saber' },
        ok: (k) => {
          k.effect({ key: 'hunt', label: 'Presa a la vista', waves: 2, gold: 1.8 });
          k.xp(1);
        },
        fail: (k) => k.ambush(0, true),
      },
      { ...leave, label: 'Evitarlo', hint: 'Dar un rodeo.' },
    ],
    auto: 'leave',
    onTimeout: (k) => {
      if (k.roll() < 0.4) k.say('Mientras dudáis, la bestia os encuentra a vosotros.').ambush(0, true);
      else k.say('El rastro se enfría.');
    },
  },

  // ── Places (can be left for later) ──────────────────────────────────────────────────────────────────────────
  {
    key: 'ruins',
    weight: 2,
    vars: (b, c): Vars => (c.spot !== undefined ? {} : { spot: placeName(b.rng) }),
    title: (v) => vary(v, [`Ruinas en ${s(v, 'spot')}`, `Muros caídos en ${s(v, 'spot')}`, `Un templo en ruinas en ${s(v, 'spot')}`]),
    options: [
      {
        key: 'explore',
        label: 'Explorarlas',
        hint: 'Buscar a fondo: buen botín y quizá algo más, o despertar a lo que vive dentro.',
        check: { stat: 'saber' },
        ok: (k) => {
          k.giveGold(5);
          if (k.roll() < 0.4) {
            const vars: Vars = { spot: s(k.v, 'spot') };
            if (k.v.place !== undefined) vars.place = s(k.v, 'place');
            k.then('ruins_vault', vars);
          } else k.forget('No queda nada más.');
        },
        fail: (k) => k.ambush(1),
      },
      { key: 'quick', label: 'Rebuscar en la entrada', hint: 'Poco, pero seguro.', ok: (k) => void k.giveGold(1.5) },
      later('ruins', (v) => `Ruinas en ${s(v, 'spot')}`, 'ruins'),
      leave,
    ],
    auto: 'leave',
    onTimeout: (k) => void k.mark('ruins', `Ruinas en ${s(k.v, 'spot')}`, { next: 'ruins' }),
  },
  {
    key: 'ruins_vault',
    weight: 0,
    title: (v) => `Una cripta sellada bajo ${s(v, 'spot')}`,
    options: [
      {
        key: 'force',
        label: 'Forzar la losa',
        hint: 'Un tesoro antiguo. Si cede mal, aplasta a quien empuja (puede matar).',
        check: { stat: 'fuerza', mod: -0.1 },
        ok: (k) => {
          k.giveGold(10);
          if (k.actor) k.sharpen(k.actor, 3);
          k.forget('La cripta queda vacía.');
        },
        fail: (k) => k.hurt(0.4, k.actor ?? 'front', 'Derrumbe en una cripta', true),
      },
      {
        key: 'mark',
        label: 'Volver luego',
        hint: 'Apuntarla en el mapa para volver mejor preparados.',
        ok: (k) => void k.mark('ruins', `Cripta en ${s(k.v, 'spot')}`, { next: 'ruins_vault' }),
      },
      { ...leave, label: 'Dejarla sellada' },
    ],
    auto: 'mark',
  },
  {
    key: 'cave',
    avoid: ['vacio'],
    weight: 1.5,
    vars: (b, c): Vars => (c.spot !== undefined ? {} : { spot: placeName(b.rng), trinket: trinket(b.rng) }),
    title: (v) => vary(v, [`Una cueva oscura en ${s(v, 'spot')}`, `Una grieta en la roca, en ${s(v, 'spot')}`, `Aire frío sale de una cueva en ${s(v, 'spot')}`]),
    options: [
      {
        key: 'sneak',
        label: 'Entrar con sigilo',
        hint: 'Llegar al fondo sin que nada despierte.',
        check: { stat: 'agilidad' },
        ok: (k) => k.say('Nada se mueve.').then('cave_depths', { ...k.v }),
        fail: (k) => k.ambush(1, true),
      },
      {
        key: 'torch',
        label: 'Con antorchas',
        hint: 'Alguien con maza conoce los rezos contra la oscuridad.',
        when: (b) => has(b, 'mace'),
        check: { stat: 'saber', mod: 0.1 },
        ok: (k) => k.say('La luz los mantiene a raya.').then('cave_depths', { ...k.v }),
        fail: (k) => k.hurt(0.15, 'random', 'Murciélagos de una cueva'),
      },
      later('cave', (v) => `Cueva en ${s(v, 'spot')}`, 'cave'),
      leave,
    ],
    auto: 'leave',
    onTimeout: (k) => void k.mark('cave', `Cueva en ${s(k.v, 'spot')}`, { next: 'cave' }),
  },
  {
    key: 'cave_depths',
    weight: 0,
    title: (v) => `Al fondo de la cueva brilla ${s(v, 'trinket')}`,
    options: [
      {
        key: 'take',
        label: 'Cogerlo',
        hint: 'El techo cruje. Si se viene abajo, puede matar a quien lo coja.',
        check: { stat: 'agilidad', mod: -0.05 },
        ok: (k) => {
          k.giveGold(8);
          k.xp(2);
          k.forget();
        },
        fail: (k) => k.hurt(0.35, k.actor ?? 'random', 'Derrumbe en una cueva', true),
      },
      {
        key: 'mark',
        label: 'Volver luego',
        hint: 'Salir y volver con más luz.',
        ok: (k) => void k.mark('cave', `Fondo de una cueva en ${s(k.v, 'spot')}`, { next: 'cave_depths' }),
      },
      { ...leave, label: 'Salir de ahí' },
    ],
    auto: 'mark',
  },
  {
    key: 'chest',
    weight: 2.5,
    vars: (b, c): Vars => (c.spot !== undefined ? {} : { spot: placeName(b.rng), mimic: next(b.rng) < 0.08 ? 1 : 0 }),
    title: (v) =>
      v.place !== undefined
        ? `El cofre de ${s(v, 'spot')} sigue ahí`
        : vary(v, ['Un cofre en el camino', 'Un cofre medio enterrado', 'Un cofre con un candado roto', 'Un cofre junto a unos huesos']),
    options: [
      {
        key: 'open',
        label: 'Abrir',
        hint: 'Oro dentro… o una trampa que puede matar.',
        check: { stat: 'fuerza', fixed: 0.6 },
        ok: (k) => {
          k.forget();
          if (n(k.v, 'mimic') === 1) {
            k.say('¡El cofre abre la boca: es un mímico!');
            k.ambush(0, true);
          } else k.giveGold(6);
        },
        fail: (k) => k.hurt(0.25, k.actor ?? 'front', 'Trampa de un cofre', true),
      },
      {
        key: 'disarm',
        label: 'Desactivar',
        hint: 'Alguien con dagas lo revisa antes.',
        when: (b) => has(b, 'daggers'),
        check: { stat: 'agilidad', mod: 0.25 },
        ok: (k) => {
          k.forget();
          if (n(k.v, 'mimic') === 1) k.say('Ese cofre respira: es un mímico. Lo dejáis dormir.').xp(1);
          else k.giveGold(6);
        },
        fail: (k) => k.hurt(0.25, k.actor ?? 'front', 'Trampa de un cofre', true),
      },
      later('chest', (v) => `Cofre en ${s(v, 'spot')}`, 'chest'),
      { ...leave, label: 'Ignorar' },
    ],
    auto: 'leave',
    onTimeout: (k) => void k.mark('chest', `Cofre en ${s(k.v, 'spot')}`, { next: 'chest' }),
  },
  {
    key: 'dungeon',
    weight: 1.2,
    vars: (b, c): Vars => (c.spot !== undefined ? {} : { spot: placeName(b.rng) }),
    title: (v) => vary(v, [`La entrada de una mazmorra en ${s(v, 'spot')}`, `Escaleras que bajan a la oscuridad en ${s(v, 'spot')}`]),
    options: [
      {
        key: 'enter',
        label: 'Entrar',
        hint: 'Sala a sala, cada vez más hondo; al fondo, un guardián y su tesoro. Podéis salir y volver por donde lo dejasteis.',
        ok: (k) => {
          const p = k.mark('dungeon', `Mazmorra en ${s(k.v, 'spot')}`, { next: 'dungeon_room' });
          k.then('dungeon_room', { place: p.id, spot: s(k.v, 'spot'), depth: 1 });
        },
      },
      later('dungeon', (v) => `Mazmorra en ${s(v, 'spot')}`, 'dungeon_room'),
      leave,
    ],
    auto: 'mark',
    onTimeout: (k) => void k.mark('dungeon', `Mazmorra en ${s(k.v, 'spot')}`, { next: 'dungeon_room' }),
  },
  {
    key: 'dungeon_room',
    weight: 0,
    vars: (b, c) => {
      const depth = Math.max(1, Number(c.depth ?? 1));
      const place = b.places.find((p) => p.id === c.place);
      if (place !== undefined) place.depth = Math.max(place.depth, depth);
      const room = depth >= 5 ? 'guardian' : pick(b.rng, ['monsters', 'traps', 'treasure', 'shrine', 'monsters', 'fork']);
      return { depth, room };
    },
    title: (v) => {
      const d = `Sala ${n(v, 'depth')}`;
      switch (s(v, 'room')) {
        case 'monsters':
          return `${d}: algo se mueve en la oscuridad`;
        case 'traps':
          return `${d}: un pasillo lleno de losas sueltas`;
        case 'treasure':
          return `${d}: monedas esparcidas por el suelo`;
        case 'shrine':
          return `${d}: un altar con agua clara`;
        case 'fork':
          return `${d}: el pasillo se divide`;
        default:
          return `${d}: el guardián de la mazmorra`;
      }
    },
    options: [
      {
        key: 'fight',
        label: 'Pelear',
        hint: 'Abrirse paso hasta la siguiente sala.',
        when: (_b, v) => v.room === 'monsters',
        ok: (k) => {
          const depth = n(k.v, 'depth');
          k.ambush(Math.floor(depth / 3), depth >= 3);
          k.enqueue('dungeon_room', deeper(k));
        },
      },
      {
        key: 'cross',
        label: 'Cruzar',
        hint: 'Con cuidado: cada sala más honda es más traicionera.',
        when: (_b, v) => v.room === 'traps',
        check: (v) => ({ stat: 'agilidad', mod: -0.04 * n(v, 'depth') }),
        ok: (k) => k.say('Ni una losa se mueve.').then('dungeon_room', deeper(k)),
        fail: (k) => {
          k.hurt(0.2, 'random', 'Una trampa de mazmorra');
          k.then('dungeon_room', deeper(k));
        },
      },
      {
        key: 'grab_on',
        label: 'Coger y seguir',
        hint: 'El oro y más abajo.',
        when: (_b, v) => v.room === 'treasure',
        ok: (k) => {
          k.giveGold(3 + n(k.v, 'depth') * 1.5);
          k.then('dungeon_room', deeper(k));
        },
      },
      {
        key: 'grab_out',
        label: 'Coger y salir',
        hint: 'El oro y a la superficie (la mazmorra sigue en el mapa).',
        when: (_b, v) => v.room === 'treasure',
        ok: (k) => void k.giveGold(3 + n(k.v, 'depth') * 1.5),
      },
      {
        key: 'drink',
        label: 'Beber y seguir',
        hint: 'Descansar junto al altar.',
        when: (_b, v) => v.room === 'shrine',
        ok: (k) => {
          k.heal(0.35);
          k.then('dungeon_room', deeper(k));
        },
      },
      {
        key: 'left',
        label: 'Izquierda',
        hint: 'Quién sabe.',
        when: (_b, v) => v.room === 'fork',
        ok: (k) => k.then('dungeon_room', deeper(k)),
      },
      {
        key: 'right',
        label: 'Derecha',
        hint: 'Quién sabe.',
        when: (_b, v) => v.room === 'fork',
        ok: (k) => {
          if (k.roll() < 0.5) k.giveGold(2);
          k.then('dungeon_room', deeper(k));
        },
      },
      {
        key: 'guardian',
        label: 'Desafiarlo',
        hint: 'El guardián y los suyos. Si cae, el tesoro de la mazmorra es vuestro.',
        when: (_b, v) => v.room === 'guardian',
        ok: (k) => {
          k.ambush(2, true);
          k.enqueue('dungeon_reward', { place: s(k.v, 'place'), spot: s(k.v, 'spot') });
        },
      },
      {
        key: 'out',
        label: 'Salir',
        hint: 'Volver a la superficie. La mazmorra sigue en el mapa, con lo que habéis avanzado.',
        ok: (k) => void k.say(`Salís de la mazmorra (sala ${n(k.v, 'depth')}).`),
      },
    ],
    auto: 'out',
    onTimeout: (k) => {
      const room = s(k.v, 'room');
      if (room === 'monsters' || room === 'guardian') {
        k.say('No os dan tiempo a pensar: atacan.');
        k.ambush(Math.floor(n(k.v, 'depth') / 3), true);
        if (room === 'monsters') k.enqueue('dungeon_room', deeper(k));
        else k.enqueue('dungeon_reward', { place: s(k.v, 'place'), spot: s(k.v, 'spot') });
      } else k.say('El grupo decide salir a la superficie.');
    },
  },
  {
    key: 'dungeon_reward',
    weight: 0,
    title: (v) => `El guardián cae: el tesoro de ${s(v, 'spot')}`,
    options: [
      {
        key: 'take',
        label: 'Llevároslo todo',
        hint: 'Oro, pociones y un arma mejor para tu personaje.',
        ok: (k) => {
          k.giveGold(15);
          k.potions(1);
          const me = you(k);
          if (me) k.sharpen(me, 4);
          k.xp(4);
          k.forget('La mazmorra queda limpia.');
        },
      },
    ],
    auto: 'take',
  },
  {
    key: 'shrine',
    weight: 1.5,
    vars: (b) => ({ price: price(b, 5) }),
    title: (v) => vary(v, ['Un santuario olvidado', 'Una estatua cubierta de musgo y ofrendas', 'Un altar en un claro']),
    options: [
      {
        key: 'pray',
        label: 'Rezar',
        hint: 'Bendición (más ataque y defensa) o maldición (menos defensa).',
        check: { stat: 'saber' },
        ok: (k) => k.effect({ key: 'blessing', label: 'Bendición', waves: 5, atk: 1.2, def: 1.1 }),
        fail: (k) => k.effect({ key: 'curse', label: 'Maldición', waves: 3, def: 0.85 }),
      },
      {
        key: 'offer',
        label: (v) => `Ofrenda (${s(v, 'price')} oro)`,
        hint: 'Pagar por una bendición segura.',
        when: afford('price'),
        ok: (k) => {
          k.takeGold(n(k.v, 'price'));
          k.effect({ key: 'blessing', label: 'Bendición', waves: 5, atk: 1.2, def: 1.15 });
        },
      },
      leave,
    ],
    auto: 'leave',
    onTimeout: (k) => void k.say('La llama del altar se apaga.'),
  },
  {
    key: 'well',
    avoid: ['humedal', 'cueva', 'vacio', 'volcan'],
    weight: 1,
    title: (v) => vary(v, ['Un pozo antiguo junto al camino', 'Un pozo del que sale un murmullo']),
    options: [
      {
        key: 'coin',
        label: 'Tirar una moneda',
        hint: 'Dicen que da suerte.',
        when: (b) => b.gold >= 1,
        ok: (k) => {
          k.takeGold(1);
          if (k.roll() < 0.5) k.effect({ key: 'luck', label: 'Suerte', waves: 4, gold: 1.3 });
          else k.say('No pasa nada.');
        },
      },
      {
        key: 'climb',
        label: 'Bajar al pozo',
        hint: 'Siglos de monedas en el fondo.',
        check: { stat: 'agilidad', mod: -0.1 },
        ok: (k) => void k.giveGold(7),
        fail: (k) => k.hurt(0.25, k.actor ?? 'random', 'Caída en un pozo'),
      },
      leave,
    ],
    auto: 'leave',
  },

  // ── Nature ──────────────────────────────────────────────────────────────────────────────────────────────────
  {
    key: 'river',
    avoid: ['desierto', 'volcan', 'cueva', 'vacio'],
    weight: 2,
    road: true,
    title: (v) => vary(v, ['Un río crecido corta el paso', 'El puente se lo llevó la riada', 'Aguas rápidas y piedras resbaladizas']),
    options: [
      {
        key: 'ford',
        label: 'Vadearlo',
        hint: 'Cruzar a la fuerza: si sale mal, todos se llevan golpes y el equipo se moja.',
        check: { stat: 'fuerza' },
        ok: (k) => k.say('Cruzáis sin problemas.').xp(1),
        fail: (k) => {
          k.hurt(0.12, 'all', 'La corriente de un río');
          k.gear(-10);
        },
      },
      {
        key: 'bridge',
        label: 'Buscar un puente',
        hint: 'Más largo. Por el camino puede haber de todo.',
        ok: (k) => {
          k.say('Dais un rodeo.');
          if (k.roll() < 0.35) k.then(pick(k.b.rng, ['bandits', 'knight']));
        },
      },
      {
        key: 'camp',
        label: 'Acampar',
        hint: 'Descansar mientras baja el agua. Puede venir alguien.',
        ok: (k) => {
          k.heal(0.3);
          if (k.roll() < 0.3) k.ambush(0);
        },
      },
    ],
    auto: 'bridge',
    onTimeout: (k) => {
      k.say('Os quedáis en la orilla hasta que baja el agua.');
      k.heal(0.2);
      if (k.roll() < 0.3) k.ambush(0);
    },
  },
  {
    key: 'herbs',
    avoid: ['desierto', 'nieve', 'volcan', 'vacio', 'cueva'],
    weight: 1.5,
    title: (v) => vary(v, ['Hierbas medicinales junto al sendero', 'Un claro lleno de flores raras']),
    options: [
      {
        key: 'gather',
        label: 'Recogerlas',
        hint: 'Una poción si se reconocen bien; veneno si no.',
        check: { stat: 'saber', mod: 0.1 },
        ok: (k) => k.potions(1),
        fail: (k) => k.hurt(0.15, k.actor ?? 'random', 'Una hierba venenosa'),
      },
      leave,
    ],
    auto: 'leave',
  },
  {
    key: 'campfire',
    weight: 1.5,
    road: true,
    title: (v) => vary(v, ['Una fogata aún caliente', 'Un campamento abandonado a toda prisa']),
    options: [
      {
        key: 'rest',
        label: 'Descansar',
        hint: 'Recuperar vida. Sus dueños pueden volver.',
        ok: (k) => {
          k.heal(0.4);
          if (k.roll() < 0.3) k.say('Vuelven sus dueños.').then('rivals');
        },
      },
      {
        key: 'search',
        label: 'Registrarlo',
        hint: 'Lo que dejaron atrás.',
        check: { stat: 'agilidad' },
        ok: (k) => {
          k.giveGold(2.5);
          if (k.roll() < 0.3) k.potions(1);
        },
        fail: (k) => k.say('Os pillan registrando.').then('rivals'),
      },
      leave,
    ],
    auto: 'leave',
    onTimeout: (k) => {
      if (k.roll() < 0.5) k.say('Mientras dudáis, vuelven sus dueños.').then('rivals');
      else k.say('Nadie vuelve.').heal(0.15);
    },
  },

  // ── Biomes and the night ────────────────────────────────────────────────────────────────────────────────────
  {
    key: 'wisps',
    weight: 1.5,
    time: 'night',
    avoid: ['desierto', 'volcan'],
    title: (v) => vary(v, ['Luces que flotan entre la niebla y se alejan', 'Fuegos fatuos bailan fuera del camino']),
    options: [
      {
        key: 'follow',
        label: 'Seguirlas',
        hint: 'Dicen que llevan a tesoros… o a una trampa.',
        check: { stat: 'saber' },
        ok: (k) => {
          k.say('Os llevan a un escondite olvidado.');
          k.giveGold(4);
        },
        fail: (k) => k.say('Os pierden en la oscuridad.').ambush(1),
      },
      { ...leave, hint: 'Ni mirarlas.' },
    ],
    auto: 'leave',
    onTimeout: (k) => {
      if (k.roll() < 0.3) k.say('Alguien del grupo las sigue sin pensar.').ambush(0);
      else k.say('Se apagan solas.');
    },
  },
  {
    key: 'oasis',
    weight: 2,
    biomes: ['desierto'],
    title: (v) => vary(v, ['Palmeras y agua al pie de una duna', 'Un oasis brilla a lo lejos']),
    options: [
      {
        key: 'drink',
        label: 'Ir a beber',
        hint: 'Si es de verdad, descanso y vida. Si es un espejismo, horas al sol.',
        check: { stat: 'saber', mod: 0.1 },
        ok: (k) => k.say('Agua fresca.').heal(0.4),
        fail: (k) => k.say('Un espejismo.').hurt(0.12, 'all', 'El sol del desierto'),
      },
      { ...leave, hint: 'No fiarse del desierto.' },
    ],
    auto: 'leave',
  },
  {
    key: 'blizzard',
    weight: 2,
    biomes: ['nieve'],
    clockMs: 12_000,
    title: (v) => vary(v, ['Se levanta una ventisca', 'La ladera cruje: puede venirse abajo la nieve']),
    options: [
      {
        key: 'push',
        label: 'Seguir adelante',
        hint: 'Atravesarla rápido.',
        check: { stat: 'agilidad' },
        ok: (k) => k.say('La cruzáis sin perder a nadie.').xp(1.5),
        fail: (k) => k.hurt(0.2, 'all', 'La ventisca'),
      },
      {
        key: 'shelter',
        label: 'Refugiarse',
        hint: 'Esperar en una grieta: se pierde tiempo y algo de ánimo.',
        ok: (k) => k.effect({ key: 'cold', label: 'Entumecidos', waves: 2, atk: 0.9 }),
      },
    ],
    auto: 'shelter',
    onTimeout: (k) => void k.say('La ventisca os alcanza.').hurt(0.15, 'all', 'La ventisca'),
  },
  {
    key: 'lava',
    weight: 2,
    biomes: ['volcan'],
    title: (v) => vary(v, ['Un río de lava corta el paso', 'Un puente de hierro al rojo sobre la escoria']),
    options: [
      {
        key: 'jump',
        label: 'Saltar las piedras',
        hint: 'El atajo: al otro lado hay vetas de oro.',
        check: { stat: 'agilidad', mod: -0.05 },
        ok: (k) => k.giveGold(5),
        fail: (k) => k.hurt(0.25, k.actor ?? 'random', 'La lava'),
      },
      {
        key: 'around',
        label: 'Rodear',
        hint: 'Largo y seguro… por territorio de los diablillos.',
        ok: (k) => {
          if (k.roll() < 0.4) k.ambush(0);
          else k.say('Rodeáis sin problemas.');
        },
      },
    ],
    auto: 'around',
  },
  {
    key: 'mushrooms',
    weight: 1.5,
    biomes: ['bosque', 'cueva', 'humedal'],
    title: (v) => vary(v, ['Setas que brillan en la penumbra', 'Un corro de hongos azules']),
    options: [
      {
        key: 'eat',
        label: 'Probarlas',
        hint: 'Unas curan, otras… no.',
        check: { stat: 'saber' },
        ok: (k) => k.say('Reconfortan.').heal(0.3),
        fail: (k) => k.say('Todo da vueltas.').effect({ key: 'dizzy', label: 'Mareados', waves: 2, def: 0.85 }),
      },
      {
        key: 'sell',
        label: 'Recogerlas para vender',
        hint: 'Algún alquimista las pagará.',
        ok: (k) => k.giveGold(1.5),
      },
      leave,
    ],
    auto: 'leave',
  },
  {
    key: 'rift',
    weight: 2,
    biomes: ['vacio'],
    title: (v) => vary(v, ['Una grieta en el aire deja ver estrellas', 'El suelo flota: una isla de piedra se acerca']),
    options: [
      {
        key: 'reach',
        label: 'Meter la mano',
        hint: 'Lo que hay al otro lado vale una fortuna… o muerde.',
        check: { stat: 'saber', mod: -0.1 },
        ok: (k) => {
          k.giveGold(6);
          k.xp(2);
        },
        fail: (k) => k.say('Algo sale de la grieta.').ambush(1, true),
      },
      leave,
    ],
    auto: 'leave',
    onTimeout: (k) => {
      if (k.roll() < 0.4) k.say('La grieta se abre más.').ambush(0);
      else k.say('Se cierra.');
    },
  },

  // ── People ──────────────────────────────────────────────────────────────────────────────────────────────────
  {
    key: 'merchant',
    where: ['campo', 'ciudad'],
    weight: 2,
    road: true,
    vars: (b, c) =>
      c.name !== undefined ? {} : { ...npc(b, { amable: 3, codicioso: 3, astuto: 2, cobarde: 1 }, true), potion: price(b, 6), repair: price(b, 5) },
    title: (v) => `${who(v)}: mercader ambulante`,
    options: [
      {
        key: 'buy',
        label: (v) => `Poción (${s(v, 'potion')} oro)`,
        hint: 'Comprar una poción (podéis seguir comprando).',
        // only with gold to pay and room in the bag
        when: (b, v) => afford('potion')(b, v) && potionRoom(b) > 0,
        ok: (k) => {
          k.takeGold(n(k.v, 'potion'));
          k.potions(1);
          k.then('merchant', { ...k.v });
        },
      },
      {
        key: 'haggle',
        label: 'Regatear',
        hint: (v) => (is(v, 'codicioso') ? 'Difícil: no suelta una moneda.' : 'Pociones a mitad de precio si cede.'),
        when: (b, v) => b.gold >= Math.ceil(n(v, 'potion') / 2) && v.haggled === undefined,
        check: talk(),
        ok: (k) => {
          k.say('Cede.');
          k.then('merchant', { ...k.v, potion: Math.ceil(n(k.v, 'potion') / 2), haggled: 1 });
        },
        fail: (k) => {
          if (is(k.v, 'codicioso', 'astuto')) {
            k.say('Sube el precio por la ofensa.');
            k.then('merchant', { ...k.v, potion: Math.round(n(k.v, 'potion') * 1.5), haggled: 1 });
          } else k.say('No cede.').then('merchant', { ...k.v, haggled: 1 });
        },
      },
      {
        key: 'repair',
        label: (v) => `Reparar (${s(v, 'repair')} oro)`,
        hint: 'Arreglar el equipo de todo el grupo.',
        when: (b, v) => afford('repair')(b, v) && worn(b),
        ok: (k) => {
          k.takeGold(n(k.v, 'repair'));
          k.gear(40);
        },
      },
      {
        key: 'steal',
        label: 'Robarle',
        hint: 'Su bolsa es pesada. Sus guardias, también.',
        check: (v) => ({ stat: 'agilidad', mod: -0.15 + (is(v, 'cobarde') ? 0.15 : 0) - (is(v, 'astuto') ? 0.1 : 0) }),
        ok: (k) => void k.giveGold(6),
        fail: (k) => {
          k.say('Os pillan.');
          k.takeGold(k.gold * 0.3);
          k.hurt(0.15, 'random', 'Los guardias de un mercader');
        },
      },
      { ...leave, label: 'Despedirse' },
    ],
    auto: 'leave',
    onTimeout: (k) => {
      if (is(k.v, 'amable') && k.roll() < 0.4) k.say(`${s(k.v, 'name')} os regala una poción y sigue su camino.`).potions(1);
      else if (is(k.v, 'astuto')) k.say(`${s(k.v, 'name')} aprovecha vuestro despiste: os falta oro.`).takeGold(n(k.v, 'potion'));
      else k.say(`${s(k.v, 'name')} se cansa de esperar y se va.`);
    },
  },
  {
    key: 'smith',
    time: 'day',
    where: ['campo', 'ciudad'],
    weight: 1,
    road: true,
    vars: (b) => ({ ...npc(b, { amable: 2, orgulloso: 2, codicioso: 2 }), sharpen: price(b, 8), repair: price(b, 4) }),
    title: (v) => `${who(v)}: herrera errante`,
    options: [
      {
        key: 'sharpen',
        label: (v) => `Mejorar armas (${s(v, 'sharpen')} oro)`,
        hint: 'Más poder para el equipo de todo el grupo, para siempre.',
        when: afford('sharpen'),
        ok: (k) => {
          k.takeGold(n(k.v, 'sharpen'));
          for (const a of k.alive) k.sharpen(a, 2);
        },
      },
      {
        key: 'repair',
        label: (v) => `Reparar (${s(v, 'repair')} oro)`,
        hint: 'Dejar el equipo como nuevo.',
        when: (b, v) => afford('repair')(b, v) && worn(b),
        ok: (k) => {
          k.takeGold(n(k.v, 'repair'));
          k.gear(100);
        },
      },
      leave,
    ],
    auto: 'leave',
    onTimeout: (k) => {
      const me = you(k);
      if (is(k.v, 'amable') && me) k.say(`${s(k.v, 'name')} repasa gratis el arma de tu personaje.`).gear(30, me);
      else if (is(k.v, 'orgulloso')) k.say(`${s(k.v, 'name')} no espera a nadie.`);
      else k.say(`${s(k.v, 'name')} se va a buscar clientes.`);
    },
  },
  {
    key: 'bandits',
    weight: 2,
    road: true,
    clockMs: 15_000,
    vars: (b) => ({ ...npc(b, { violento: 4, codicioso: 3, cobarde: 2, astuto: 1 }, true), toll: Math.max(price(b, 4), Math.round(b.gold * 0.3)) }),
    title: (v) =>
      vary(v, [`Los bandidos de ${s(v, 'name')} exigen peaje`, `${s(v, 'name')} y su banda os cortan el paso`, `Unos bandidos ${looks(v)} salen de los árboles`]),
    options: [
      { key: 'pay', label: (v) => `Pagar (${s(v, 'toll')} oro)`, hint: 'Lo más seguro.', ok: (k) => void k.takeGold(n(k.v, 'toll')) },
      { key: 'fight', label: 'Pelear', hint: 'Su jefe es duro, pero lleva oro encima.', ok: (k) => k.ambush(1, true) },
      {
        key: 'scare',
        label: 'Intimidar',
        hint: (v) => (is(v, 'cobarde') ? 'Parecen nerviosos.' : 'Que vean con quién se meten.'),
        check: (v) => ({ stat: 'fuerza', mod: is(v, 'cobarde') ? 0.15 : is(v, 'violento') ? -0.15 : -0.05 }),
        ok: (k) => k.say('Se lo piensan mejor y se van.').xp(1),
        fail: (k) => k.ambush(1, true),
      },
      {
        key: 'talk',
        label: 'Negociar',
        hint: 'Tu personaje habla por el grupo: la mitad si sale bien, más si no.',
        check: talk(),
        ok: (k) => void k.takeGold(n(k.v, 'toll') / 2),
        fail: (k) => {
          if (is(k.v, 'violento')) k.say('No les gusta tu tono.').ambush(1, true);
          else k.takeGold(n(k.v, 'toll') * 1.5);
        },
      },
    ],
    auto: 'pay',
    onTimeout: (k) => {
      switch (moodOf(k.v)) {
        case 'violento':
          k.say('Se acabó la paciencia: atacan.').ambush(1, true);
          break;
        case 'codicioso':
          k.say('Se cobran el doble por la espera.').takeGold(n(k.v, 'toll') * 2);
          break;
        case 'cobarde':
          k.say('Se ponen nerviosos y se marchan.');
          break;
        default:
          if (k.b.potions > 0) k.say('Mientras dudáis, os roban una poción.').potions(-1);
          else k.say('Mientras dudáis, os aligeran la bolsa.').takeGold(n(k.v, 'toll'));
      }
    },
  },
  {
    key: 'knight',
    weight: 1.2,
    road: true,
    vars: (b) => ({ ...npc(b, { orgulloso: 4, violento: 2, amable: 2, codicioso: 2 }, true), toll: price(b, 3) }),
    title: (v) => `${who(v)}, caballero, bloquea el puente`,
    options: [
      { key: 'pay', label: (v) => `Pagar el paso (${s(v, 'toll')})`, hint: 'Sin más.', when: afford('toll'), ok: (k) => void k.takeGold(n(k.v, 'toll')) },
      {
        key: 'joust',
        label: 'Batirse',
        hint: 'Quien caiga, pierde. Ganar da oro y fama.',
        check: (v) => ({ stat: 'fuerza', mod: is(v, 'orgulloso') ? -0.1 : 0 }),
        ok: (k) => {
          k.giveGold(5);
          k.effect({ key: 'fame', label: 'Buena fama', waves: 4, gold: 1.2 });
        },
        fail: (k) => k.hurt(0.3, k.actor ?? 'front', 'Un caballero'),
      },
      {
        key: 'talk',
        label: 'Convencerle',
        hint: (v) => (is(v, 'amable') ? 'Parece razonable.' : 'Duro de convencer.'),
        check: talk(),
        ok: (k) => void k.say('Os deja pasar.'),
        fail: (k) => k.say('Ni caso.').takeGold(n(k.v, 'toll')),
      },
      {
        key: 'around',
        label: 'Dar un rodeo',
        hint: 'Por el bosque: monstruos algo más duros 2 oleadas.',
        ok: (k) => k.effect({ key: 'detour', label: 'Rodeo por el bosque', waves: 2, foes: 1.15 }),
      },
    ],
    auto: 'around',
    onTimeout: (k) => {
      if (is(k.v, 'orgulloso', 'violento')) {
        k.say(`${s(k.v, 'name')} toma el silencio por un desafío.`);
        if (k.test({ stat: 'fuerza', mod: -0.1 })) k.giveGold(5);
        else k.hurt(0.3, 'front', 'Un caballero');
      } else if (is(k.v, 'amable')) k.say('Se aparta y os desea suerte.');
      else k.say('Se cobra el paso sin preguntar.').takeGold(n(k.v, 'toll'));
    },
  },
  {
    key: 'duel',
    weight: 1,
    vars: (b) => ({ ...npc(b, { violento: 3, orgulloso: 4, astuto: 2, cobarde: 1 }, true), bribe: price(b, 6) }),
    title: (v) =>
      vary(v, [`${who(v)}, reta a tu personaje a un duelo`, `${s(v, 'name')} desenvaina y señala a tu personaje`, `${who(v)}, quiere medirse con tu personaje`]),
    options: [
      {
        key: 'accept',
        label: 'Aceptar',
        hint: 'A primera sangre: oro y fama si ganas; una buena herida si no.',
        check: (v) => ({ stat: 'carisma', mod: is(v, 'cobarde') ? 0.15 : is(v, 'violento') ? -0.1 : 0 }),
        ok: (k) => {
          k.giveGold(6);
          k.xp(2);
        },
        fail: (k) => {
          const me = you(k);
          if (me) k.hurt(is(k.v, 'violento') ? 0.6 : 0.45, me, 'Un duelo');
        },
      },
      {
        key: 'bribe',
        label: (v) => `Comprar la paz (${s(v, 'bribe')})`,
        hint: (v) => (is(v, 'orgulloso') ? 'Ofrecerle oro a alguien así puede salir caro.' : 'Que se vaya con algo en el bolsillo.'),
        when: afford('bribe'),
        ok: (k) => {
          if (is(k.v, 'orgulloso')) {
            k.say('Se siente insultado y ataca.');
            const me = you(k);
            if (!k.test({ stat: 'carisma', mod: -0.1 }) && me) k.hurt(0.45, me, 'Un duelo');
          } else k.takeGold(n(k.v, 'bribe'));
        },
      },
      {
        key: 'refuse',
        label: 'Rechazar',
        hint: 'Os llamarán cobardes: menos oro durante 3 oleadas.',
        ok: (k) => {
          const me = you(k);
          if (is(k.v, 'violento') && k.roll() < 0.5 && me) {
            k.say('No acepta un no.');
            k.hurt(0.25, me, 'Un duelo');
          } else k.effect({ key: 'shame', label: 'Mala fama', waves: 3, gold: 0.85 });
        },
      },
    ],
    auto: 'refuse',
    onTimeout: (k) => {
      const me = you(k);
      switch (moodOf(k.v)) {
        case 'violento':
          k.say(`${s(k.v, 'name')} no espera: ataca a tu personaje.`);
          if (k.test({ stat: 'carisma', mod: -0.15 })) k.say('Le desarmas y huye.').giveGold(4);
          else if (me) k.hurt(0.4, me, 'Un duelo');
          break;
        case 'orgulloso':
          k.say(`${s(k.v, 'name')} se ríe de tu personaje delante de todos.`);
          k.effect({ key: 'shame', label: 'Mala fama', waves: 4, gold: 0.8 });
          break;
        case 'cobarde':
          k.say(`${s(k.v, 'name')} se lo piensa mejor y se va.`);
          break;
        default:
          k.say('Mientras os mira, su compinche os roba.');
          k.takeGold(n(k.v, 'bribe'));
      }
    },
  },
  {
    key: 'wounded',
    weight: 1.5,
    road: true,
    vars: (b) => npc(b, { amable: 3, cobarde: 2, astuto: 2, violento: 1 }),
    title: (v) => vary(v, [`${s(v, 'name')}, aventurero herido`, `${s(v, 'name')} se arrastra junto al camino`, `Alguien pide ayuda: ${s(v, 'name')}`]),
    options: [
      {
        key: 'potion',
        label: 'Darle una poción',
        hint: 'Se unirá al grupo si hay sitio; si no, os pagará.',
        when: (b) => b.potions > 0,
        ok: (k) => {
          k.potions(-1);
          if (is(k.v, 'astuto') && k.roll() < 0.6) k.say(`${s(k.v, 'name')} se la bebe y sale corriendo. Fingía.`);
          else if (k.recruit(s(k.v, 'name'), traitFor(k.v)) === null) k.giveGold(4);
        },
      },
      {
        key: 'carry',
        label: 'Llevarlo a cuestas',
        hint: 'Sin gastar nada, si aguanta el camino.',
        check: { stat: 'fuerza' },
        ok: (k) => {
          if (k.recruit(s(k.v, 'name'), traitFor(k.v)) === null) k.giveGold(3);
        },
        fail: (k) => void k.say(`${s(k.v, 'name')} no sobrevive al camino.`),
      },
      {
        key: 'loot',
        label: 'Registrar sus cosas',
        hint: 'No es noble. Puede que tenga amigos cerca.',
        ok: (k) => {
          k.giveGold(3);
          if (k.roll() < 0.35 || is(k.v, 'violento')) k.say('Sus compañeros lo ven.').ambush(1);
        },
      },
      leave,
    ],
    auto: 'leave',
    onTimeout: (k) => {
      switch (moodOf(k.v)) {
        case 'astuto':
          k.say(`${s(k.v, 'name')} se hacía el herido: os roba y desaparece.`).takeGold(k.gold * 0.2);
          break;
        case 'violento':
          k.say(`${s(k.v, 'name')} delira y ataca a quien tiene cerca.`).hurt(0.15, 'random', 'Un herido delirante');
          break;
        case 'amable':
          if (k.roll() < 0.5) k.say(`${s(k.v, 'name')} no aguanta más.`);
          else k.say(`${s(k.v, 'name')} se levanta y os sigue.`).recruit(s(k.v, 'name'), traitFor(k.v));
          break;
        default:
          k.say(`${s(k.v, 'name')} se aleja arrastrándose.`);
      }
    },
  },
  {
    key: 'volunteer',
    where: ['campo', 'ciudad'],
    weight: 1,
    when: room,
    vars: (b) => npc(b, { amable: 3, orgulloso: 2, violento: 2, cobarde: 2, astuto: 1 }),
    title: (v) => vary(v, [`${who(v)}, quiere unirse al grupo`, `${s(v, 'name')} os sigue desde hace rato`]),
    options: [
      {
        key: 'accept',
        label: 'Aceptar',
        hint: (v) => `Su carácter se nota (${looks(v)}); el arma es una sorpresa.`,
        ok: (k) => {
          if (is(k.v, 'astuto') && k.roll() < 0.3) k.say(`${s(k.v, 'name')} desaparece esa noche con parte del oro.`).takeGold(k.gold * 0.25);
          else k.recruit(s(k.v, 'name'), traitFor(k.v));
        },
      },
      {
        key: 'test',
        label: 'Ponerle a prueba',
        hint: 'Si la supera, llega con experiencia; si no, se va.',
        check: { stat: 'fuerza' },
        ok: (k) => {
          const a = k.recruit(s(k.v, 'name'), traitFor(k.v));
          if (a) k.levelUp(a);
        },
        fail: (k) => {
          if (is(k.v, 'violento')) k.say(`${s(k.v, 'name')} no encaja bien la derrota.`).hurt(0.15, k.actor ?? 'front', 'Un aspirante resentido');
          else k.say(`${s(k.v, 'name')} no da la talla.`);
        },
      },
      { ...leave, label: 'Rechazar' },
    ],
    auto: 'leave',
    onTimeout: (k) => {
      switch (moodOf(k.v)) {
        case 'amable':
        case 'cobarde':
          k.say(`${s(k.v, 'name')} se une sin esperar respuesta.`).recruit(s(k.v, 'name'), traitFor(k.v));
          break;
        case 'violento':
          k.say(`${s(k.v, 'name')} se lo toma como un insulto.`).hurt(0.15, 'front', 'Un aspirante ofendido');
          break;
        case 'astuto':
          k.say(`${s(k.v, 'name')} se va… con algo de vuestro oro.`).takeGold(k.gold * 0.15);
          break;
        default:
          k.say(`${s(k.v, 'name')} se marcha, ofendido.`);
      }
    },
  },
  {
    key: 'hermit',
    avoid: ['vacio'],
    weight: 1,
    vars: (b) => ({ ...npc(b, { amable: 3, astuto: 1, orgulloso: 1 }), price: price(b, 10) }),
    title: (v) => `${who(v)}: un ermitaño`,
    options: [
      { key: 'listen', label: 'Escuchar', hint: 'Sus historias enseñan algo.', ok: (k) => k.xp(2) },
      {
        key: 'train',
        label: (v) => `Entrenar (${s(v, 'price')} oro)`,
        hint: 'El más flojo del grupo sube un nivel.',
        when: afford('price'),
        ok: (k) => {
          k.takeGold(n(k.v, 'price'));
          const weakest = [...k.alive].sort((x, y) => x.level - y.level)[0];
          if (weakest) k.levelUp(weakest);
        },
      },
      {
        key: 'ask',
        label: 'Preguntar por la torre',
        hint: 'Sabe cosas… y sitios.',
        ok: (k) => {
          k.say(pick(k.b.rng, LORE));
          if (k.roll() < 0.3) k.potions(1);
          if (k.roll() < 0.3) k.then(pick(k.b.rng, ['dungeon', 'ruins', 'cave']));
        },
      },
      leave,
    ],
    auto: 'leave',
    onTimeout: (k) => {
      if (is(k.v, 'amable')) k.say(`${s(k.v, 'name')} os deja un frasco antes de irse.`).potions(1);
      else k.say(`${s(k.v, 'name')} vuelve a su cabaña.`);
    },
  },
  {
    key: 'bard',
    where: ['campo', 'ciudad'],
    weight: 1,
    road: true,
    vars: (b) => ({ ...npc(b, { amable: 3, codicioso: 2, orgulloso: 1, cobarde: 1 }), price: price(b, 3) }),
    title: (v) => `${who(v)}: un juglar`,
    options: [
      {
        key: 'song',
        label: (v) => `Una canción (${s(v, 'price')} oro)`,
        hint: 'Una gesta que da ánimos: más ataque durante 4 oleadas.',
        when: afford('price'),
        ok: (k) => {
          k.takeGold(n(k.v, 'price'));
          k.effect({ key: 'song', label: 'Canción de gesta', waves: 4, atk: 1.15 });
        },
      },
      {
        key: 'join',
        label: 'Invitarle',
        hint: 'Tu personaje intenta que se una al grupo.',
        when: room,
        check: talk(-0.1),
        ok: (k) => void k.recruit(s(k.v, 'name'), traitFor(k.v)),
        fail: (k) => void k.say('Se ríe y sigue su camino.'),
      },
      leave,
    ],
    auto: 'leave',
    onTimeout: (k) => {
      if (is(k.v, 'codicioso')) {
        k.say('Toca de todas formas… y pasa el sombrero con insistencia.');
        k.takeGold(n(k.v, 'price'));
        k.effect({ key: 'song', label: 'Canción de gesta', waves: 3, atk: 1.1 });
      } else if (is(k.v, 'amable')) k.say('Os regala una canción.').effect({ key: 'song', label: 'Canción de gesta', waves: 3, atk: 1.1 });
      else k.say('Se aleja tarareando.');
    },
  },
  {
    key: 'witch',
    weight: 1,
    vars: (b) => ({ ...npc(b, { astuto: 3, amable: 2, codicioso: 2 }), price: price(b, 10) }),
    title: (v) => `${who(v)}: una bruja os ofrece un trato`,
    options: [
      {
        key: 'blood',
        label: 'Pacto de sangre',
        hint: 'Tu personaje sangra un poco; el grupo pega mucho más durante 4 oleadas.',
        ok: (k) => {
          const me = you(k);
          if (me) k.hurt(0.2, me, 'Un pacto de sangre');
          if (is(k.v, 'astuto') && k.roll() < 0.3) k.say('La bruja ríe: el pacto era otro.').effect({ key: 'curse', label: 'Maldición', waves: 3, def: 0.85 });
          else k.effect({ key: 'pact', label: 'Pacto de sangre', waves: 4, atk: 1.3 });
        },
      },
      {
        key: 'brew',
        label: (v) => `Dos pociones (${s(v, 'price')})`,
        hint: 'Sus brebajes funcionan… casi siempre.',
        when: afford('price'),
        ok: (k) => {
          k.takeGold(n(k.v, 'price'));
          k.potions(is(k.v, 'astuto') && k.roll() < 0.3 ? 1 : 2);
        },
      },
      {
        key: 'fortune',
        label: 'Que lea el futuro',
        hint: 'Buena suerte (más oro) o mal agüero.',
        check: { stat: 'saber' },
        ok: (k) => k.effect({ key: 'luck', label: 'Suerte', waves: 5, gold: 1.35 }),
        fail: (k) => k.effect({ key: 'omen', label: 'Mal agüero', waves: 3, foes: 1.1 }),
      },
      leave,
    ],
    auto: 'leave',
    onTimeout: (k) => {
      if (is(k.v, 'astuto')) k.say('Os echa un mal de ojo por hacerla esperar.').effect({ key: 'omen', label: 'Mal agüero', waves: 3, foes: 1.1 });
      else if (is(k.v, 'amable')) k.say('Os deja un brebaje y desaparece.').potions(1);
      else k.say('Se esfuma en una nube de humo.');
    },
  },
  {
    key: 'pilgrims',
    avoid: ['cueva', 'vacio', 'volcan'],
    weight: 1,
    road: true,
    title: (v) => vary(v, ['Unos peregrinos piden escolta', 'Una caravana pequeña busca protección']),
    options: [
      {
        key: 'escort',
        label: 'Escoltarlos',
        hint: 'El grupo pelea algo peor 2 oleadas (cuidando de ellos); al llegar, recompensa.',
        ok: (k) => {
          k.effect({ key: 'escort', label: 'Escoltando', waves: 2, atk: 0.9 });
          k.enqueue('pilgrims_reward');
        },
      },
      { ...leave, label: 'Seguir solos' },
    ],
    auto: 'leave',
    onTimeout: (k) => {
      k.say('Os siguen igualmente.');
      k.effect({ key: 'escort', label: 'Escoltando', waves: 2, atk: 0.9 });
      k.enqueue('pilgrims_reward');
    },
  },
  {
    key: 'pilgrims_reward',
    weight: 0,
    title: () => 'Los peregrinos llegan a salvo',
    options: [
      {
        key: 'gift',
        label: 'Aceptar su regalo',
        hint: 'Oro y una poción.',
        ok: (k) => {
          k.giveGold(5);
          k.potions(1);
        },
      },
      {
        key: 'fame',
        label: 'Que lo cuenten',
        hint: 'Buena fama: más oro durante 6 oleadas.',
        ok: (k) => k.effect({ key: 'fame', label: 'Buena fama', waves: 6, gold: 1.25 }),
      },
    ],
    auto: 'gift',
  },
  {
    key: 'rivals',
    weight: 1,
    road: true,
    vars: (b, c) => (c.name !== undefined ? {} : npc(b, { violento: 2, codicioso: 2, amable: 2, cobarde: 1, astuto: 2, orgulloso: 1 }, true)),
    title: (v) => (v.place !== undefined ? `Otro grupo ha llegado antes: los de ${who(v)}` : `Otro grupo de aventureros: los de ${who(v)}`),
    options: [
      {
        key: 'share',
        label: 'Repartir',
        hint: (v) => (v.place !== undefined ? 'Compartir el sitio y lo que haya.' : 'Intercambiar noticias y provisiones.'),
        ok: (k) => {
          if (is(k.v, 'codicioso', 'violento') && k.roll() < 0.5) {
            k.say('No quieren repartir.');
            if (is(k.v, 'violento')) k.ambush(1, true);
            else k.forget('Se quedan con todo.');
            return;
          }
          k.giveGold(2);
          k.xp(1);
          if (k.roll() < 0.3) k.potions(1);
          if (k.place !== undefined) k.forget('Os repartís lo que había.');
        },
      },
      {
        key: 'challenge',
        label: 'Echarlos',
        hint: 'A la fuerza. Si ganáis, el sitio (o sus cosas) es vuestro.',
        ok: (k) => {
          k.ambush(1, true);
          const at = resumeAt(k);
          if (at !== null) k.enqueue(at.key, at.vars);
          else k.enqueue('rivals_loot');
        },
      },
      {
        key: 'talk',
        label: 'Hablar',
        hint: 'Tu personaje intenta que os cedan el paso (o el sitio).',
        check: talk(),
        ok: (k) => {
          k.say('Os ceden el paso.');
          const at = resumeAt(k);
          if (at !== null) k.then(at.key, at.vars);
        },
        fail: (k) => {
          if (is(k.v, 'violento', 'orgulloso')) k.say('Acaba a golpes.').ambush(1, true);
          else if (k.place !== undefined) k.forget('Se quedan con el sitio.');
          else k.say('Ni caso.');
        },
      },
      {
        key: 'leave',
        label: 'Irse',
        hint: (v) => (v.place !== undefined ? 'El sitio será suyo.' : 'Cada uno por su lado.'),
        ok: (k) => {
          if (k.place !== undefined) k.forget('Se lo dejáis.');
          else k.say('Cada uno por su lado.');
        },
      },
    ],
    auto: 'leave',
    onTimeout: (k) => {
      switch (moodOf(k.v)) {
        case 'violento':
          k.say('Os ven dudar y atacan.').ambush(1, true);
          break;
        case 'codicioso':
        case 'astuto':
          if (k.place !== undefined) k.forget('Se os adelantan y se lo llevan todo.');
          else k.say('Se van… con alguna de vuestras cosas.').takeGold(k.gold * 0.1);
          break;
        case 'amable':
          k.say('Os ofrecen compartir.').giveGold(2);
          if (k.place !== undefined) k.forget();
          break;
        case 'cobarde': {
          k.say('Se asustan y huyen.');
          const at = resumeAt(k);
          if (at !== null) k.then(at.key, at.vars);
          break;
        }
        default:
          k.say('Os ignoran y siguen a lo suyo.');
      }
    },
  },
  {
    key: 'rivals_loot',
    weight: 0,
    title: () => 'Los rivales huyen y dejan sus cosas',
    options: [
      {
        key: 'take',
        label: 'Recogerlas',
        hint: 'Lo que hayan dejado.',
        ok: (k) => {
          k.giveGold(4);
          if (k.roll() < 0.4) k.potions(1);
        },
      },
    ],
    auto: 'take',
  },
  {
    key: 'lost_child',
    avoid: ['cueva', 'vacio', 'volcan'],
    weight: 1,
    title: (v) => vary(v, ['Un niño perdido llora en el camino', 'Una niña pregunta por su aldea']),
    options: [
      {
        key: 'escort',
        label: 'Llevarlo a su aldea',
        hint: 'Un desvío. Quizá os lo agradezcan.',
        ok: (k) => k.say('Llega sano y salvo.').then('village_thanks'),
      },
      { key: 'point', label: 'Indicarle el camino', hint: 'Que se apañe.', ok: (k) => void k.say('Se va corriendo.') },
      leave,
    ],
    auto: 'point',
    onTimeout: (k) => k.say('Os sigue hasta su aldea sin preguntar.').then('village_thanks'),
  },
  {
    key: 'village_thanks',
    weight: 0,
    title: () => 'La aldea os da las gracias',
    options: [
      {
        key: 'gift',
        label: 'Aceptar un regalo',
        hint: 'Lo que puedan daros.',
        ok: (k) => {
          k.potions(1);
          k.giveGold(3);
        },
      },
      {
        key: 'decline',
        label: 'No aceptar nada',
        hint: 'La fama corre: más oro durante 6 oleadas.',
        ok: (k) => k.effect({ key: 'fame', label: 'Buena fama', waves: 6, gold: 1.25 }),
      },
    ],
    auto: 'gift',
  },

  // ── The party ───────────────────────────────────────────────────────────────────────────────────────────────
  {
    key: 'quarrel',
    where: ['campo', 'ciudad'],
    weight: 1,
    when: (b) => alive(b).filter((a) => !a.isPlayer).length >= 2,
    vars: (b) => {
      const list = alive(b).filter((a) => !a.isPlayer);
      const a = pick(b.rng, list);
      const c = pick(b.rng, list.filter((m) => m.id !== a.id));
      return { a: a.id, an: a.name, b: c.id, bn: c.name };
    },
    title: (v) =>
      vary(v, [`${s(v, 'an')} y ${s(v, 'bn')} discuten por el reparto`, `${s(v, 'an')} acusa a ${s(v, 'bn')} de cobarde`, `${s(v, 'an')} y ${s(v, 'bn')} no se hablan`]),
    options: [
      {
        key: 'sideA',
        label: (v) => `Con ${s(v, 'an')}`,
        hint: (v) => `Dar la razón a ${s(v, 'an')}. ${s(v, 'bn')} puede tomárselo mal… y marcharse.`,
        ok: (k) => sidetake(k, 'a', 'b'),
      },
      {
        key: 'sideB',
        label: (v) => `Con ${s(v, 'bn')}`,
        hint: (v) => `Dar la razón a ${s(v, 'bn')}. ${s(v, 'an')} puede tomárselo mal… y marcharse.`,
        ok: (k) => sidetake(k, 'b', 'a'),
      },
      {
        key: 'split',
        label: 'Mediar',
        hint: 'Cuesta oro, pero todos contentos: más ataque durante 3 oleadas.',
        ok: (k) => {
          k.takeGold(k.gold * 0.2);
          k.effect({ key: 'morale', label: 'Buen ánimo', waves: 3, atk: 1.1 });
        },
      },
    ],
    auto: 'split',
    onTimeout: (k) => {
      const a = k.member(s(k.v, 'a'));
      const b = k.member(s(k.v, 'b'));
      if (a === undefined || b === undefined) return;
      k.say('Lo resuelven a golpes.');
      const loser = a.traits.includes('reckless') && !b.traits.includes('reckless') ? b : k.roll() < 0.5 ? a : b;
      k.hurt(0.25, loser, 'Una pelea entre compañeros');
      if (k.roll() < 0.25) k.leave(loser);
    },
  },

  // ── In town (safe: people and errands, nothing hostile) ─────────────────────────────────────────────────────
  {
    // On arriving: where to sleep. Only reached from sim/battle (arriving hurt), never on its own.
    key: 'lodging',
    weight: 0,
    where: ['ciudad'],
    vars: (b) => ({ price: priceOf(b, 'posada', BASE_PRICE.posada) * Math.max(1, b.party.filter((a) => a.alive).length) }),
    title: () => 'Llegáis a la ciudad. ¿Dónde dormís?',
    options: [
      {
        key: 'inn',
        label: (v) => `Posada (${s(v, 'price')} oro)`,
        hint: 'Cama y cena caliente: todo el grupo a tope de vida, descansado y más sereno.',
        when: afford('price'),
        ok: (k) => {
          k.takeGold(n(k.v, 'price'));
          bought(k.b, 'posada');
          k.heal(1);
          k.rest(1, 40);
        },
      },
      {
        key: 'outside',
        label: 'Dormir al raso',
        hint: 'Gratis, junto a la muralla: recuperáis la mitad de la vida y algo del cansancio; las noches pueden ser frías.',
        ok: (k) => {
          k.heal(0.5);
          k.rest(0.4, 10);
          if (k.roll() < 0.15) k.say('Una noche helada: apenas pegáis ojo.').hurt(0.1, 'all', 'El frío');
        },
      },
    ],
    auto: 'inn',
  },
  // ── In town: what may come up while there ───────────────────────────────────────────────────
  {
    key: 'rumor',
    weight: 2,
    where: ['ciudad'],
    vars: (b) => ({
      ...npc(b, { amable: 2, codicioso: 3, astuto: 2, orgulloso: 1 }),
      kind: pick(b.rng, Object.keys(RUMOURS)),
      spot: placeName(b.rng),
      trinket: trinket(b.rng),
      price: price(b, 3),
    }),
    title: (v) =>
      vary(v, [
        `En la taberna, ${who(v)}, habla de ${rumour(v).of} en ${s(v, 'spot')}`,
        `${s(v, 'name')} jura haber visto ${rumour(v).of} en ${s(v, 'spot')}`,
      ]),
    options: [
      {
        key: 'buy',
        label: (v) => `Pagar el mapa (${s(v, 'price')} oro)`,
        hint: 'Queda apuntado en el mapa para ir al salir de la ciudad.',
        when: afford('price'),
        ok: (k) => {
          k.takeGold(n(k.v, 'price'));
          if (is(k.v, 'astuto') && k.roll() < 0.3) k.say('El mapa es falso: no lleva a ninguna parte.');
          else markRumour(k);
        },
      },
      {
        key: 'drink',
        label: 'Invitar a una ronda',
        hint: 'Con suerte lo cuenta todo gratis.',
        check: talk(),
        ok: (k) => markRumour(k),
        fail: (k) => void k.say('Bebe a vuestra costa y no suelta prenda.').takeGold(n(k.v, 'price') / 2),
      },
      { ...leave, label: 'No hacer caso', hint: 'Habladurías de taberna.' },
    ],
    auto: 'leave',
    onTimeout: (k) => {
      if (is(k.v, 'amable')) {
        k.say('Os lo cuenta igualmente.');
        markRumour(k);
      } else k.say(`${s(k.v, 'name')} se va a contárselo a otra mesa.`);
    },
  },
  {
    key: 'board',
    time: 'day',
    weight: 1.5,
    where: ['ciudad'],
    // The clerk at the guild desk (the one to talk round for an advance).
    vars: (b) => ({ ...npc(b, { amable: 2, orgulloso: 2, codicioso: 2 }), bounty: pick(b.rng, ['lobos', 'jabalíes', 'bandidos', 'bestias del pantano', 'limos']), pay: price(b, 2) }),
    title: (v) => vary(v, [`Tablón de encargos: se paga por limpiar el campo de ${s(v, 'bounty')}`, `Un aviso del gremio: recompensa por ${s(v, 'bounty')}`]),
    options: [
      {
        key: 'take',
        label: 'Aceptar el encargo',
        hint: 'Durante 6 oleadas, más oro por cada monstruo… y algunos más de lo normal.',
        ok: (k) => k.effect({ key: 'bounty', label: 'Encargo', waves: 6, gold: 1.6, foes: 1.1 }),
      },
      {
        key: 'advance',
        label: (v) => `Pedir adelanto (${s(v, 'pay')} oro)`,
        hint: 'El gremio desconfía de los que piden por adelantado.',
        check: talk(-0.1),
        ok: (k) => {
          k.giveGold(2);
          k.effect({ key: 'bounty', label: 'Encargo', waves: 6, gold: 1.3, foes: 1.1 });
        },
        fail: (k) => void k.say('Os echan de la oficina.'),
      },
      { ...leave, label: 'Pasar de largo', hint: 'Hoy no.' },
    ],
    auto: 'leave',
    onTimeout: (k) => void k.say('Otro grupo se lleva el encargo.'),
  },
  {
    key: 'pickpocket',
    weight: 1,
    where: ['ciudad'],
    when: (b) => b.gold >= 2,
    title: (v) => vary(v, ['Alguien os roza en el mercado… y la bolsa pesa menos', 'Un crío sale corriendo con vuestra bolsa']),
    options: [
      {
        key: 'chase',
        label: 'Perseguirlo',
        hint: 'Entre los puestos y los callejones.',
        check: { stat: 'agilidad' },
        ok: (k) => {
          k.say('Lo alcanzáis: devuelve la bolsa y algo más para que no llaméis a la guardia.');
          k.giveGold(1);
        },
        fail: (k) => void k.say('Se pierde entre la gente.').takeGold(k.gold * 0.2),
      },
      {
        key: 'guard',
        label: 'Avisar a la guardia',
        hint: 'Lento pero seguro: recuperáis la mitad.',
        ok: (k) => void k.say('La guardia recupera parte.').takeGold(k.gold * 0.1),
      },
    ],
    auto: 'guard',
    clockMs: 12_000,
    onTimeout: (k) => void k.say('Cuando os dais cuenta, ya no está.').takeGold(k.gold * 0.2),
  },
  {
    key: 'sparring',
    time: 'day',
    weight: 1.2,
    where: ['ciudad'],
    vars: (b) => ({ ...npc(b, { orgulloso: 3, amable: 2, violento: 1 }), price: price(b, 4) }),
    title: (v) => `${who(v)}: maestra de armas en el patio de la guardia`,
    options: [
      {
        key: 'train',
        label: (v) => `Entrenar (${s(v, 'price')} oro)`,
        hint: 'Experiencia para todo el grupo, sin riesgo.',
        when: afford('price'),
        ok: (k) => {
          k.takeGold(n(k.v, 'price'));
          k.xp(4);
        },
      },
      {
        key: 'spar',
        label: 'Combate amistoso',
        hint: 'Gratis. Si ganas, aprendes mucho; si pierdes, unos moratones.',
        check: (v) => ({ stat: 'fuerza', mod: is(v, 'orgulloso') ? -0.1 : 0 }),
        ok: (k) => k.xp(6),
        fail: (k) => {
          k.xp(2);
          k.hurt(0.15, k.actor ?? 'front', 'Un combate de entrenamiento');
        },
      },
      leave,
    ],
    auto: 'leave',
    onTimeout: (k) => {
      if (is(k.v, 'violento')) k.say('Se lo toma como cobardía y os da una lección.').hurt(0.1, 'front', 'Una maestra de armas impaciente');
      else k.say('Vuelve a sus reclutas.');
    },
  },
  {
    key: 'temple',
    time: 'day',
    weight: 1,
    where: ['ciudad'],
    vars: (b) => ({ price: price(b, 3) }),
    title: (v) => vary(v, ['Las campanas del templo llaman a la bendición', 'Una sacerdotisa bendice a los que salen al campo']),
    options: [
      {
        key: 'bless',
        label: (v) => `Bendición (${s(v, 'price')} oro)`,
        hint: 'Más defensa durante 5 oleadas.',
        when: afford('price'),
        ok: (k) => {
          k.takeGold(n(k.v, 'price'));
          k.effect({ key: 'blessing', label: 'Bendición', waves: 5, def: 1.2 });
        },
      },
      {
        key: 'pray',
        label: 'Rezar',
        hint: 'Gratis; a veces alguien escucha.',
        check: { stat: 'saber', fixed: 0.35 },
        ok: (k) => k.effect({ key: 'blessing', label: 'Bendición', waves: 3, def: 1.15 }),
        fail: (k) => void k.say('Solo silencio.'),
      },
      leave,
    ],
    auto: 'leave',
  },

  // ── Going back to a place ───────────────────────────────────────────────────────────────────────────────────
  {
    key: 'revisit',
    weight: 0,
    vars: (b, c) => {
      const place = b.places.find((p) => p.id === c.place);
      if (place !== undefined) place.visits += 1;
      const r = next(b.rng);
      const change = r < 0.45 ? 'same' : r < 0.6 ? 'looted' : r < 0.8 ? 'monsters' : r < 0.95 ? 'rivals' : 'collapsed';
      return { change, pname: place?.name ?? 'el sitio' };
    },
    title: (v) => {
      const at = s(v, 'pname');
      switch (s(v, 'change')) {
        case 'looted':
          return `${at}: alguien ha pasado por aquí`;
        case 'monsters':
          return `${at}: ahora hay monstruos dentro`;
        case 'rivals':
          return `${at}: hay otro grupo`;
        case 'collapsed':
          return `${at}: se ha derrumbado`;
        default:
          return `De vuelta en ${at}`;
      }
    },
    options: [
      {
        key: 'go',
        label: 'Entrar',
        hint: (v) => (v.change === 'looted' ? 'Ver qué ha quedado.' : 'Seguir donde lo dejasteis.'),
        when: (_b, v) => v.change === 'same' || v.change === 'looted',
        ok: (k) => resume(k),
      },
      {
        key: 'fight',
        label: 'Despejarlo',
        hint: 'Echar a los monstruos y entrar.',
        when: (_b, v) => v.change === 'monsters',
        ok: (k) => {
          k.ambush(1, true);
          const at = resumeAt(k);
          if (at !== null) k.enqueue(at.key, at.vars);
        },
      },
      {
        key: 'meet',
        label: 'Acercarse',
        hint: 'Ver quiénes son.',
        when: (_b, v) => v.change === 'rivals',
        ok: (k) => k.then('rivals', { place: s(k.v, 'place') }),
      },
      {
        key: 'look',
        label: 'Mirar',
        hint: 'No queda nada.',
        when: (_b, v) => v.change === 'collapsed',
        ok: (k) => k.forget('Ya no hay nada que hacer aquí.'),
      },
      {
        key: 'leave',
        label: 'Otro día',
        hint: 'Sigue en el mapa.',
        when: (_b, v) => v.change !== 'collapsed',
        ok: (k) => void k.say('Lo dejáis para otro día.'),
      },
    ],
    auto: 'leave',
    onTimeout: (k) => {
      switch (s(k.v, 'change')) {
        case 'monsters': {
          k.say('Os han visto: atacan.');
          k.ambush(1, true);
          const at = resumeAt(k);
          if (at !== null) k.enqueue(at.key, at.vars);
          break;
        }
        case 'rivals':
          k.then('rivals', { place: s(k.v, 'place') });
          break;
        case 'collapsed':
          k.forget('Ya no hay nada que hacer aquí.');
          break;
        default:
          k.say('El grupo entra sin esperar.');
          resume(k);
      }
    },
  },
];

/** The next room of a dungeon. */
function deeper(k: Kit): Vars {
  return { place: s(k.v, 'place'), spot: s(k.v, 'spot'), depth: n(k.v, 'depth') + 1 };
}

/** Pick up a place where it was left (after a revisit). A looted chest is empty; a looted dungeon lost some gold. */
function resume(k: Kit): void {
  const p = k.place;
  if (p === undefined) return;
  if (k.v.change === 'looted') {
    if (p.kind === 'chest') return k.forget('El cofre está vacío.');
    k.say('Han dejado algo atrás.').giveGold(1);
  }
  const at = resumeAt(k);
  if (at !== null) k.then(at.key, at.vars);
}

/** The trait a recruit brings from their mood. */
function traitFor(v: Vars): Adventurer['traits'] {
  const t = MOODS[moodOf(v)].trait;
  return t === null ? [] : [t];
}

function sidetake(k: Kit, win: string, lose: string): void {
  const winner = k.member(s(k.v, win));
  const loser = k.member(s(k.v, lose));
  if (winner) k.sharpen(winner, 2);
  if (loser && k.roll() < 0.2) k.leave(loser);
  else if (loser) k.say(`${loser.name} se lo traga.`);
}
