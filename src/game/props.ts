import type { Battle, Decision } from '@/sim/types';

// What the strip shows in front of the party while an encounter is open (and for a moment after): the chest, the
// merchant, the campfire, the doorway into the dungeon… so what happens on the left reads on the right too.
// Art: chests, the well and the figures from taskbar-legion (see CREDITOS.md); the campfire, sign, tent, altar,
// doorway, portal and the townsfolk (npc_innkeeper, npc_guard, npc_child, npc_farmer) drawn for STB with tools/pixel (same palette and rules, docs/ARTE.md). Wisps are shapes.

export type Shape = 'fire' | 'sign' | 'altar' | 'doorway' | 'portal' | 'wisps' | 'tent';

export type Prop =
  /** A figure sheet (src/assets/figs), facing the party. `run` sends it off to the right. */
  | { fig: string; anim?: string; tint?: number; scale?: number; run?: boolean }
  /** A still picture (src/assets/props); `opened` is shown once the encounter went well. */
  | { image: string; opened?: string }
  /** Drawn with shapes. */
  | { shape: Shape };

const BY_ENCOUNTER: Record<string, Prop> = {
  // Places
  chest: { image: 'chest', opened: 'chest_open' },
  ruins_vault: { image: 'chest_gold', opened: 'chest_gold_open' },
  dungeon_reward: { image: 'chest_gold', opened: 'chest_gold_open' },
  rivals_loot: { image: 'chest_gold', opened: 'chest_gold_open' },
  ruins: { image: 'doorway' },
  cave: { image: 'doorway' },
  cave_depths: { image: 'doorway' },
  dungeon: { image: 'doorway' },
  dungeon_room: { image: 'doorway' },
  shrine: { fig: 'prop_altar' },
  well: { image: 'well' },
  campfire: { fig: 'prop_campfire' },
  crossroads: { image: 'sign' },
  wisps: { shape: 'wisps' },
  rift: { fig: 'prop_portal' },
  // People
  merchant: { fig: 'npc_merchant', anim: 'wave' },
  smith: { fig: 'smith', tint: 0xffe0c0 },
  bard: { fig: 'drummer' },
  hermit: { fig: 'monk' },
  pilgrims: { fig: 'bellringer' },
  pilgrims_reward: { fig: 'bellringer' },
  village_thanks: { fig: 'npc_farmer', anim: 'wave' },
  witch: { fig: 'bogwitch' },
  knight: { fig: 'legionary' },
  duel: { fig: 'legionary' },
  bandits: { fig: 'raider' },
  rivals: { fig: 'raider', tint: 0xc8d8ff },
  wounded: { fig: 'monk', tint: 0xb0a0a0 },
  volunteer: { fig: 'knight', tint: 0xd8ffd0 },
  lost_child: { fig: 'npc_child', anim: 'wave' },
  // Town
  lodging: { fig: 'npc_innkeeper', anim: 'wave' },
  rumor: { fig: 'npc_farmer', anim: 'wave' },
  board: { image: 'sign' },
  pickpocket: { fig: 'raider', scale: 0.8, run: true },
  sparring: { fig: 'npc_guard', anim: 'wave' },
  temple: { fig: 'prop_altar' },
};

/** Going back to a place shows the place. */
const BY_PLACE: Record<string, Prop> = {
  chest: BY_ENCOUNTER.chest ?? { image: 'chest' },
  ruins: { image: 'doorway' },
  cave: { image: 'doorway' },
  dungeon: { image: 'doorway' },
};

export function propFor(d: Decision, b: Battle): Prop | null {
  if (d.kind !== 'encounter' || d.encounter === undefined) return null;
  if (d.encounter === 'revisit') {
    const place = b.places.find((p) => p.id === d.vars?.place);
    return place === undefined ? null : (BY_PLACE[place.kind] ?? null);
  }
  return BY_ENCOUNTER[d.encounter] ?? null;
}
