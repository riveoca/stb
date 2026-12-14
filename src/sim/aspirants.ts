import { rollMake } from '@/data/materials';
import { ALT_SKILLS, LOOKS, UNIQUE_CHANCE, UNIQUES, type UniqueDef } from '@/data/heroes';
import { FAVOR_STORIES, GREED, PATIENCE, REQUESTS, STORIES, type RequestKind } from '@/data/aspirants';
import { BIOME_FOES } from '@/data/biomes';
import { MOODS, rollMood } from '@/data/moods';
import { characterName } from '@/data/names';
import { WEAPON_KINDS, WEAPONS } from '@/data/weapons';
import { offer } from './decisions';
import { moraleDraw } from './survival';
import { makeAdventurer } from './party';
import { chance, int, next, pick } from './rng';
import type { Adventurer, Aspirant, AspirantRequest, Battle, Decision, Foe, SimEvent } from './types';

// Aspirants (docs/DISENO.md §4b-bis): adventurers who wait at the rest spot on the left of the strip, each with a
// story, a request and some patience. When the request is met (and there is room) they ask to join; when their
// patience runs out, or something the party does puts them off, they leave. Deterministic, from the battle's rng.

/** At most this many wait at once (the rest spot's room on the strip). */
export const MAX_ASPIRANTS = 8;
/** The party's size limit (docs/DISENO.md §4b). */
export const MAX_PARTY = 5;
/** How often someone new may turn up, and the chance each time (TESTING PACE: often). Busier in town. */
export const ARRIVAL_EVERY_MS = 15_000;
const ARRIVAL_CHANCE = { ciudad: 0.35, campo: 0.15 } as const;
/** After «Más tarde», how long before they ask again. */
export const ASK_AGAIN_MS = 60_000;
const CLOCK_MS = 20_000;
/** Simulated ms per step: kept in step with sim/battle TICK (not imported, to keep the import graph simple). */
const TICK = 100;

const alive = (b: Battle): Adventurer[] => b.party.filter((a) => a.alive);
const room = (b: Battle): boolean => alive(b).length < MAX_PARTY;

/** Aspirants are recruited, for free: they join for what they asked (a trial, a favour, a condition). Only a
 *  mercenary — whose request is gold — is hired, and that gold is their price. */
export const hireFee = (x: Aspirant): number => (x.request.kind === 'gold' ? x.request.need : 0);
/** Who would make way for them when the party is full: the lowest level that isn't the player. */
export const weakest = (b: Battle): Adventurer | undefined =>
  alive(b)
    .filter((a) => !a.isPlayer)
    .sort((p, q) => p.level - q.level)[0];

/** Whether what they asked for is done (or, for gold and conditions, true right now). */
export function requestMet(b: Battle, x: Aspirant): boolean {
  const r = x.request;
  switch (r.kind) {
    case 'gold':
      return b.gold >= r.need;
    case 'healer':
      return alive(b).some((a) => a.weapon === 'mace');
    case 'noCoward':
      return !alive(b).some((a) => a.traits.includes('coward'));
    case 'leader':
      return (b.party.find((a) => a.isPlayer)?.level ?? 0) >= r.need;
    default:
      return r.done >= r.need;
  }
}

/** How far along it is, for the interface: [done, need] (gold and conditions: 1 when met). */
export function requestProgress(b: Battle, x: Aspirant): [number, number] {
  const r = x.request;
  if (r.kind === 'gold') return [Math.min(b.gold, r.need), r.need];
  if (r.kind === 'healer' || r.kind === 'noCoward' || r.kind === 'leader') return [requestMet(b, x) ? 1 : 0, 1];
  return [Math.min(r.done, r.need), r.need];
}

function rollRequest(b: Battle, level: number, greedy: boolean): { request: AspirantRequest; story: string } {
  const kinds = Object.entries(REQUESTS) as [RequestKind, (typeof REQUESTS)[RequestKind]][];
  let roll = next(b.aspRng) * kinds.reduce((s, [, d]) => s + d.weight, 0);
  let kind: RequestKind = 'kills';
  for (const [k, d] of kinds) if ((roll -= d.weight) < 0) {
    kind = k;
    break;
  }
  const player = b.party.find((a) => a.isPlayer)?.level ?? 1;
  const foeKind = pick(b.aspRng, BIOME_FOES[b.biome]);
  const need =
    kind === 'kills' ? int(b.aspRng, 6, 12)
    : kind === 'waves' ? int(b.aspRng, 3, 6)
    : kind === 'favor' ? int(b.aspRng, 4, 8)
    : kind === 'gold' ? Math.round((20 + level * 8) * (greedy ? GREED : 1))
    : kind === 'leader' ? player + int(b.aspRng, 1, 3)
    : 1;
  const fill = (t: string): string => t.replace('{n}', String(need)).replace('{foe}', foeKind.name).replace('{lvl}', String(need));
  return {
    request: { kind, text: fill(pick(b.aspRng, REQUESTS[kind].says)), need, done: 0, ...(kind === 'favor' ? { foe: foeKind.key } : {}) },
    story: fill(pick(b.aspRng, kind === 'favor' ? FAVOR_STORIES : STORIES)),
  };
}

/** Someone new turns up at the rest spot. */
/** A unique free to turn up now: not in the party, not waiting, not dead, and the party strong enough for them. */
function freeUnique(b: Battle, avg: number): UniqueDef | null {
  const here = new Set([...b.party, ...b.aspirants].map((y) => y.unique).filter((k) => k !== undefined));
  const free = Object.values(UNIQUES).filter((u) => !here.has(u.key) && !b.gone.includes(u.key) && avg >= u.minLevel);
  return free.length === 0 ? null : pick(b.aspRng, free);
}

/** A unique arrives: always the same person, asking the same thing. */
export function arriveUnique(b: Battle, u: UniqueDef, events: SimEvent[]): Aspirant {
  const party = alive(b);
  const avg = party.reduce((s, a) => s + a.level, 0) / Math.max(1, party.length);
  const patience = Math.round(u.minutes * 60_000 * PATIENCE[u.mood]);
  const x: Aspirant = {
    id: `u-${u.key}`,
    name: u.name,
    weapon: u.weapon,
    level: Math.max(u.minLevel, Math.round(avg) + 1),
    traits: [...u.traits],
    mood: u.mood,
    story: u.story,
    request: { kind: u.request.kind, text: u.request.text, need: u.request.need, done: 0 },
    patience,
    patienceTotal: patience,
    askIn: 0,
    look: u.sprite,
    unique: u.key,
    make: { ...u.make },
  };
  b.aspirants.push(x);
  events.push({ type: 'aspirant', who: x.id, what: 'came', text: `${u.name}, ${u.epithet}, espera en la fogata: «${u.request.text}»` });
  return x;
}

export function arrive(b: Battle, events: SimEvent[]): Aspirant {
  const party = alive(b);
  const avg = party.reduce((s, a) => s + a.level, 0) / Math.max(1, party.length);
  if (chance(b.aspRng, UNIQUE_CHANCE)) {
    const u = freeUnique(b, avg);
    if (u !== null) return arriveUnique(b, u, events);
  }
  const level = Math.max(1, Math.round(avg) + int(b.aspRng, -2, 1));
  const mood = rollMood(b.aspRng, { amable: 1, astuto: 1, cobarde: 1, codicioso: 1, orgulloso: 1, violento: 1 });
  const trait = MOODS[mood].trait;
  const { request, story } = rollRequest(b, level, mood === 'codicioso');
  // a party in good spirits is worth waiting for
  const patience = Math.round(REQUESTS[request.kind].minutes * 60_000 * PATIENCE[mood] * moraleDraw(b));
  let id = `asp-${Math.floor(next(b.aspRng) * 2 ** 31).toString(36)}`;
  while (b.aspirants.some((y) => y.id === id) || b.party.some((y) => y.id === id)) id = `${id}x`;
  let name = characterName(b.aspRng);
  for (let i = 0; i < 5 && [...b.aspirants, ...b.party].some((y) => y.name === name); i++) name = characterName(b.aspRng);
  const weapon = pick(b.aspRng, WEAPON_KINDS);
  const x: Aspirant = {
    id,
    name,
    weapon,
    // a generic: one of the weapon's looks, a weapon of its own make, and one of its two skills
    look: pick(b.aspRng, LOOKS[weapon]),
    make: rollMake(b.aspRng, weapon, b.floor),
    skill: chance(b.aspRng, 0.5) ? ALT_SKILLS[weapon].key : WEAPONS[weapon].skill.key,
    level,
    traits: trait === null ? [] : [trait],
    mood,
    story,
    request,
    patience,
    patienceTotal: patience,
    askIn: 0,
  };
  b.aspirants.push(x);
  events.push({ type: 'aspirant', who: x.id, what: 'came', text: `${x.name} espera en la fogata: «${request.text}»` });
  return x;
}

function leave(b: Battle, x: Aspirant, text: string, events: SimEvent[]): void {
  b.aspirants = b.aspirants.filter((y) => y.id !== x.id);
  events.push({ type: 'aspirant', who: x.id, what: 'left', text });
}

/** One step: patience runs down, someone new may come, and a met request turns into a question. */
export function tickAspirants(b: Battle, events: SimEvent[]): void {
  b.aspirantIn -= TICK;
  if (b.aspirantIn <= 0) {
    b.aspirantIn = ARRIVAL_EVERY_MS;
    if (b.aspirants.length < MAX_ASPIRANTS && chance(b.aspRng, ARRIVAL_CHANCE[b.setting] * moraleDraw(b))) arrive(b, events);
  }
  for (const x of [...b.aspirants]) {
    x.patience -= TICK;
    x.askIn = Math.max(0, x.askIn - TICK);
    if (x.patience <= 0) leave(b, x, `${x.name} se cansa de esperar y se marcha.`, events);
  }
  if (b.decision !== null) return;
  // a full party can still trade someone for them
  if (!room(b) && weakest(b) === undefined) return;
  const ready = b.aspirants.find((x) => x.askIn === 0 && requestMet(b, x) && b.gold >= hireFee(x));
  if (ready !== undefined) offer(b, aspirantDecision(b, ready), events);
}

/** Someone whose request is met asks to join: hire them (paying their fee), or — with the party full — trade the
 *  weakest member for them (who then waits at the rest spot), or put it off, or send them away. */
export function aspirantDecision(b: Battle, x: Aspirant): Omit<Decision, 'id'> {
  const fee = hireFee(x);
  const out = room(b) ? undefined : weakest(b);
  const how = fee > 0 ? `Contratar mercenario (${fee} oro)` : 'Reclutar';
  const take =
    out === undefined
      ? { key: 'join', label: how, hint: `${x.story} Nivel ${x.level}.` }
      : { key: `swap:${out.id}`, label: fee > 0 ? `Contratar en lugar de ${out.name} (${fee} oro)` : `Reclutar en lugar de ${out.name}`, hint: `${x.story} Nivel ${x.level}, frente a ${out.name}, nivel ${out.level}, que se queda esperando en la fogata.` };
  return {
    kind: 'aspirant',
    title: `${x.name} quiere unirse`,
    options: [
      take,
      { key: 'later', label: 'Más tarde', hint: 'Sigue esperando en la fogata (su paciencia corre).' },
      { key: 'refuse', label: 'Rechazar', hint: 'Se marcha.' },
    ],
    // on its own the party takes whoever fits, but doesn't break itself up
    auto: out === undefined ? 'join' : 'later',
    timeLeft: CLOCK_MS,
    timeTotal: CLOCK_MS,
    who: x.id,
  };
}

export function applyAspirant(b: Battle, d: Decision, key: string, events: SimEvent[]): void {
  const x = b.aspirants.find((y) => y.id === d.who);
  if (x === undefined) return;
  if (key === 'refuse') return leave(b, x, `${x.name} se encoge de hombros y se marcha.`, events);
  const swapOut = key.startsWith('swap:') ? alive(b).find((a) => a.id === key.slice(5) && !a.isPlayer) : undefined;
  const fee = hireFee(x);
  if (key === 'later' || (!room(b) && swapOut === undefined) || !requestMet(b, x) || b.gold < fee) {
    x.askIn = ASK_AGAIN_MS;
    return;
  }
  b.gold -= fee;
  if (swapOut !== undefined) standDown(b, swapOut, events);
  const a = makeAdventurer({ id: x.id, name: x.name, weapon: x.weapon, level: x.level, traits: x.traits, look: x.look, skill: x.skill, unique: x.unique, ...(x.make !== undefined ? { make: x.make } : {}) });
  b.party.push(a);
  b.aspirants = b.aspirants.filter((y) => y.id !== x.id);
  events.push({ type: 'joined', who: a.id });
  events.push({ type: 'aspirant', who: x.id, what: 'joined', text: `${x.name} se une al grupo.` });
}

/** From the aspirant's card (the panel), not from a question: `key` is 'join', 'swap:<member id>' or 'refuse'.
 *  Joining needs the request met and the gold; a pending question about them is closed. */
export function decideAspirant(b: Battle, id: string, key: string, events: SimEvent[]): boolean {
  const x = b.aspirants.find((y) => y.id === id);
  if (x === undefined) return false;
  if (key !== 'refuse' && (!requestMet(b, x) || b.gold < hireFee(x))) return false;
  const d = { ...aspirantDecision(b, x), id: -1 };
  if (b.decision?.kind === 'aspirant' && b.decision.who === id) b.decision = null;
  applyAspirant(b, d, key, events);
  return true;
}

/** A member leaves the party to make room: they wait at the rest spot, ready to come back (if there is space there). */
function standDown(b: Battle, a: Adventurer, events: SimEvent[]): void {
  b.party = b.party.filter((y) => y.id !== a.id);
  events.push({ type: 'left', who: a.id });
  if (b.aspirants.length >= MAX_ASPIRANTS) {
    events.push({ type: 'aspirant', who: a.id, what: 'left', text: `${a.name} deja el grupo y sigue su camino.` });
    return;
  }
  const patience = 15 * 60_000;
  b.aspirants.push({
    id: a.id,
    name: a.name,
    weapon: a.weapon,
    level: a.level,
    traits: [...a.traits],
    mood: 'amable',
    story: 'Ya luchó con vosotros.',
    ...(a.gear.blade !== undefined && a.gear.hilt !== undefined ? { make: { blade: a.gear.blade, hilt: a.gear.hilt, ...(a.gear.charm !== undefined ? { charm: a.gear.charm } : {}) } } : {}),
    ...(a.look !== undefined ? { look: a.look } : {}),
    ...(a.skill !== undefined ? { skill: a.skill } : {}),
    ...(a.unique !== undefined ? { unique: a.unique } : {}),
    request: { kind: 'kills', text: 'Si me necesitáis, aquí estoy.', need: 0, done: 0 },
    patience,
    patienceTotal: patience,
    askIn: ASK_AGAIN_MS,
  });
  events.push({ type: 'aspirant', who: a.id, what: 'came', text: `${a.name} deja su sitio y espera en la fogata.` });
}

/** A monster falls: kills, favours and rare-foe requests count it. */
export function aspirantsFoeDown(b: Battle, foe: Foe): void {
  for (const x of b.aspirants) {
    const r = x.request;
    if (r.kind === 'kills' || (r.kind === 'favor' && r.foe === foe.kind) || (r.kind === 'elite' && foe.elite)) r.done += 1;
  }
}

/** A wave cleared: the «waves in a row» requests count it. */
export function aspirantsWaveCleared(b: Battle): void {
  for (const x of b.aspirants) if (x.request.kind === 'waves') x.request.done += 1;
}

/** The party fell back: the count of waves in a row starts over, and the proud lose interest. */
export function aspirantsRetreat(b: Battle, events: SimEvent[]): void {
  for (const x of [...b.aspirants]) {
    if (x.request.kind === 'waves') x.request.done = 0;
    if (x.mood === 'orgulloso') leave(b, x, `${x.name} se burla de la retirada y se marcha.`, events);
  }
}

/** Someone of the party died: the cowards waiting run off. */
export function aspirantsDeath(b: Battle, who: string, events: SimEvent[]): void {
  for (const x of [...b.aspirants]) if (x.mood === 'cobarde') leave(b, x, `${x.name} ve caer a ${who} y huye.`, events);
}
