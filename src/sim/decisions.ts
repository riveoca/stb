import { survival } from './estimate';
import { attemptRetreat, foeName, lifeShare, retreatOdds, startHome } from './battle';
import { HOME_ASK_MS } from './survival';
import { applyAspirant } from './aspirants';
import { applyEncounter, checkOdds, timeoutEncounter } from './encounters';
import { chance } from './rng';
import { assessRisk } from './risk';
import { statsOf } from './stats';
import type { Adventurer, Battle, Decision, DecisionOption, Mode, SimEvent } from './types';

// The choices of active mode (docs/DISENO.md §2): the battle stops and waits while one is open; the player answers
// with `choose`. Some carry a clock (`wait` runs it down): when it runs out the prudent option is taken. In farm mode
// the same choices come up but the prudent option is taken at once, so both modes share one set of rules.
// Deterministic like the rest of src/sim: the result only depends on the battle and the answers given.

/** A potion gives back this share of max life. */
export const POTION_SHARE = 0.4;
/** Seconds to answer before the prudent option is taken, for choices that cannot wait. */
const WAVE_CLOCK_MS = 15000;
/** Someone low: if nobody answers, the prudent thing happens (a potion, or the retreat). */
const LOW_CLOCK_MS = 20000;
/** Flanking is an agility check (sim/encounters checkOdds); what success / failure does to the first blows. */
const FLANK = { foeDelayMs: 2500, partyDelayMs: 1800 } as const;
/** Fleeing before the foes close in is a little easier than breaking off a fight. */
const FLEE_BONUS = 0.1;

const pct = (p: number): string => `${Math.round(p * 100)} %`;
const alive = (b: Battle): Adventurer[] => b.party.filter((a) => a.alive);

/** Put a choice to the player (active mode) or take its prudent option at once (farm mode). */
export function offer(b: Battle, d: Omit<Decision, 'id'>, events: SimEvent[]): void {
  const decision: Decision = { ...d, id: b.nextDecisionId++ };
  if (b.mode === 'farm') {
    b.decision = decision;
    events.push(...choose(b, decision.auto, true));
    return;
  }
  // Options that are not one dice roll still get a number: how often they end with nobody dead.
  // (An aspirant asking to join is no fight: nothing to estimate.)
  for (const o of decision.kind === 'aspirant' ? [] : decision.options) {
    if (o.odds !== undefined) continue;
    const s = survival(b, decision, o.key);
    if (s !== null) {
      o.survive = s;
      o.hint = `${o.hint} Sin bajas: ${Math.round(s * 100)} %.`;
    }
  }
  b.decision = decision;
  events.push({ type: 'decision', decision });
}

/** Answer the open decision. An option it does not offer is ignored. */
export function choose(b: Battle, key: string, auto = false): SimEvent[] {
  const d = b.decision;
  const events: SimEvent[] = [];
  if (d === null || !d.options.some((o) => o.key === key)) return events;
  b.decision = null;
  events.push({ type: 'chosen', kind: d.kind, choice: key, auto });
  if (d.kind === 'lowLife') applyLowLife(b, d, key, events);
  else if (d.kind === 'bigWave') applyBigWave(b, key, events);
  else if (d.kind === 'aspirant') applyAspirant(b, d, key, events);
  else if (d.kind === 'home') {
    if (key === 'home') startHome(b, d.title.replace(/:.*$/, ''), events);
    else b.homeAskIn = HOME_ASK_MS;
  }
  else applyEncounter(b, d, key, events);
  return events;
}

/** Let `ms` of real time pass on the open decision's clock; at zero the prudent option is taken. */
export function wait(b: Battle, ms: number): SimEvent[] {
  const d = b.decision;
  if (d === null || d.timeLeft === null) return [];
  d.timeLeft = Math.max(0, d.timeLeft - ms);
  if (d.timeLeft > 0) return [];
  if (d.kind === 'encounter') {
    const events: SimEvent[] = [];
    timeoutEncounter(b, events);
    return events;
  }
  return choose(b, d.auto, true);
}

/** Switch mode. Going to farm mode answers an open decision with its prudent option. */
export function setMode(b: Battle, mode: Mode): SimEvent[] {
  b.mode = mode;
  return mode === 'farm' && b.decision !== null ? choose(b, b.decision.auto, true) : [];
}

// ── Time to go back ────────────────────────────────────────────────────────────────────────────────────────

/** Spent, breaking, broken gear or no food: back to town (a road of HOME_TRIP_MS, with its meals) or press on. */
export function homeDecision(why: string): Omit<Decision, 'id'> {
  return {
    kind: 'home',
    title: `${why}: ¿volvéis a la ciudad?`,
    options: [
      { key: 'home', label: 'Volver a la ciudad', hint: 'El camino de vuelta lleva un rato y se come por el camino; allí se descansa, se repara y se compra (con oro).' },
      { key: 'stay', label: 'Seguir', hint: 'Seguís luchando como estáis; se os volverá a preguntar dentro de un rato.' },
    ],
    auto: 'home',
    timeLeft: LOW_CLOCK_MS,
    timeTotal: LOW_CLOCK_MS,
  };
}

// ── Someone is low ─────────────────────────────────────────────────────────────────────────────────────────────

export function lowLifeDecision(b: Battle, a: Adventurer): Omit<Decision, 'id'> {
  const options: DecisionOption[] = [];
  if (b.potions > 0) options.push({ key: 'potion', label: `Poción (${b.potions})`, hint: 'Recupera la mitad de su vida.' });
  const sub = a.row === 'front' ? stepIn(b, a) : undefined;
  if (sub !== undefined) options.push({ key: 'back', label: 'Retaguardia', hint: `Pasa atrás y ${sub.name} ocupa su puesto delante.` });
  options.push({ key: 'hold', label: 'Aguantar', hint: 'Sigue peleando; no se vuelve a preguntar hasta que se recupere.' });
  options.push({ key: 'retreat', label: 'Retirada', hint: `Volver a la ciudad. Sale bien: ${pct(retreatOdds(b))}.`, odds: retreatOdds(b) });
  return {
    kind: 'lowLife',
    title: `${a.name}: ${Math.round(lifeShare(a) * 100)} % de vida`,
    options,
    auto: b.potions > 0 ? 'potion' : 'retreat',
    timeLeft: LOW_CLOCK_MS,
    timeTotal: LOW_CLOCK_MS,
    who: a.id,
  };
}

/** Who would take `a`'s place in the front row: the healthiest of the back row. */
function stepIn(b: Battle, a: Adventurer): Adventurer | undefined {
  return alive(b)
    .filter((x) => x.row === 'back' && x.id !== a.id)
    .sort((x, y) => lifeShare(y) - lifeShare(x))[0];
}

function applyLowLife(b: Battle, d: Decision, key: string, events: SimEvent[]): void {
  const a = b.party.find((x) => x.id === d.who);
  if (a === undefined || !a.alive) return;
  if (key === 'potion' && b.potions > 0) {
    b.potions -= 1;
    const max = statsOf(a).maxHp;
    const amount = Math.round(Math.min(max - a.hp, max * POTION_SHARE));
    a.hp += amount;
    events.push({ type: 'potion', to: a.id, amount });
  } else if (key === 'back') {
    const sub = stepIn(b, a);
    if (sub === undefined) return;
    a.row = 'back';
    sub.row = 'front';
    events.push({ type: 'swap', back: a.id, front: sub.id });
  } else if (key === 'hold') {
    b.holding.push(a.id);
  } else if (key === 'retreat') {
    attemptRetreat(b, events);
  }
}

// ── A big or rare wave ─────────────────────────────────────────────────────────────────────────────────────────

function flankOdds(b: Battle): number {
  return checkOdds(b, { stat: 'agilidad' })?.odds ?? 0;
}

export function bigWaveDecision(b: Battle): Omit<Decision, 'id'> {
  const elite = b.foes.find((f) => f.elite);
  const risk = assessRisk(b.party, b.zoneLevel);
  const flee = Math.min(0.85, retreatOdds(b) + FLEE_BONUS);
  return {
    kind: 'bigWave',
    title: elite !== undefined ? `¡${foeName(elite)}!` : `Se acercan ${b.foes.length}`,
    options: [
      { key: 'fight', label: 'Atacar', hint: `Pelear como siempre. Riesgo ahora: ${risk.label}.` },
      {
        key: 'flank',
        label: 'Rodear',
        hint: `Sale bien: ${pct(flankOdds(b))} (mejor con dagas o estoque). Bien: tardan en golpear. Mal: el grupo pierde la iniciativa.`,
        odds: flankOdds(b),
      },
      { key: 'flee', label: 'Huir', hint: `Volver a la ciudad antes del choque. Sale bien: ${pct(flee)}.`, odds: flee },
    ],
    auto: risk.label === 'alto' || risk.label === 'mortal' ? 'flee' : 'fight',
    timeLeft: WAVE_CLOCK_MS,
    timeTotal: WAVE_CLOCK_MS,
  };
}

function applyBigWave(b: Battle, key: string, events: SimEvent[]): void {
  if (key === 'flank') {
    const ok = chance(b.rng, flankOdds(b));
    if (ok) for (const f of b.foes) f.swing += FLANK.foeDelayMs;
    else for (const a of alive(b)) a.swing += FLANK.partyDelayMs;
    events.push({ type: 'flank', ok });
  } else if (key === 'flee') {
    // Caught: the foes are on them at once.
    if (!attemptRetreat(b, events, FLEE_BONUS)) for (const f of b.foes) f.swing = Math.min(f.swing, 300);
  }
}
