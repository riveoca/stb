import { floorLevel } from '@/data/foes';
import { SCENE_NAME } from '@/data/biomes';
import type { Snapshot } from '@/game/session';
import { reviveFallen, setOut, switchMode } from '@/game/session';
import type { RiskLabel } from '@/sim/risk';
import { isTauri } from '@/platform/tauri';
import { useEffect, useRef, useState } from 'react';
import jersey from '@/assets/fonts/Jersey10-Regular.ttf';
import jacquard from '@/assets/fonts/Jacquard12-Regular.ttf';
import iHeart from '@/assets/ui/stat_health.png';
import iGold from '@/assets/ui/ui_gold.png';
import iSkull from '@/assets/ui/map_skull.png';
import iMap from '@/assets/ui/hud_map.png';
import iParty from '@/assets/ui/hud_party.png';
import iFood from '@/assets/ui/i_food.png';
import iMind from '@/assets/ui/i_mind.png';
import iRest from '@/assets/ui/i_rest.png';
import iMorale from '@/assets/ui/i_morale.png';
import iWatch from '@/assets/ui/opt_watch.png';
import iAuto from '@/assets/ui/bag_farm.png';
import iSun from '@/assets/ui/i_sun.png';
import iMoon from '@/assets/ui/i_moon.png';
import iPotion from '@/assets/ui/i_potion.png';
import iTown from '@/assets/ui/i_town.png';
import iField from '@/assets/ui/i_field.png';
import iShrink from '@/assets/ui/i_shrink.png';
import iGrow from '@/assets/ui/i_grow.png';
import iSword from '@/assets/ui/i_sword.png';
import iPower from '@/assets/ui/i_power.png';
import iMenu from '@/assets/ui/i_menu.png';
import iBoard from '@/assets/ui/i_board.png';
import iAnvil from '@/assets/ui/i_anvil.png';
import btn from '@/assets/ui/ui_btn.png';
import btnGold from '@/assets/ui/ui_btn_gold.png';
import plate from '@/assets/ui/ui_bar.png';
import panel from '@/assets/ui/ui_window.png';

// The game's interface pieces, in the style of its art (docs/ARTE.md; the kit of taskbar-legion): pixel fonts
// (Jersey 10 for numbers, Jacquard 12 for names; OFL), 16 px signs instead of words — the words go in the tooltips —,
// nine-slice plates and buttons, and only palette tones for text.

export const INK = {
  k0: '#0b0d17',
  k1: '#151a2b',
  k5: '#5b6880',
  k6: '#77839a',
  k8: '#bcc3cf',
  k9: '#e6e6e8',
  gold: '#ebb94f',
  goldHi: '#f8dc84',
  good: '#86ab5a',
  bad: '#dc5f48',
  sky: '#82b0da',
} as const;

export const RISK_TONE: Record<RiskLabel, string> = {
  seguro: '#86ab5a',
  bajo: '#b3c873',
  medio: '#ebb94f',
  alto: '#f08a62',
  mortal: '#dc5f48',
};

/** Fonts and the few rules the pieces share. */
export const HUD_CSS = `
@font-face { font-family: 'Jersey 10'; src: url('${jersey}') format('truetype'); font-display: block; }
@font-face { font-family: 'Jacquard 12'; src: url('${jacquard}') format('truetype'); font-display: block; }
.stb-hud { font-family: 'Jersey 10', monospace; color: ${INK.k8}; image-rendering: pixelated; -webkit-font-smoothing: none; }
.stb-hud img { image-rendering: pixelated; display: block; }
.stb-key { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 3px;
  height: 24px; min-width: 24px; padding: 0; border: 4px solid transparent; border-image: url('${btn}') 4 fill / 4px / 0 stretch;
  font: 20px/14px 'Jersey 10', monospace; color: ${INK.k9}; white-space: nowrap; text-shadow: 1px 1px 0 ${INK.k0}; }
.stb-key:hover { filter: brightness(1.25); }
.stb-key:active { transform: translateY(1px); }
.stb-key.gold { border-image-source: url('${btnGold}'); color: ${INK.k0}; text-shadow: none; }
.stb-key.small { height: 20px; min-width: 20px; font-size: 20px; }
/* Signs always at their own 16 px (scaled they smear); in the small key they reach into the plate's border. */
.stb-key.small img { margin: -2px; }
.stb-key .label { padding-right: 2px; }
.stb-key.armed { color: ${INK.bad}; }
.stb-key.armed img { filter: brightness(1.3); }
.stb-menu { position: absolute; right: 0; top: calc(100% + 4px); z-index: 20; display: flex; flex-direction: column; gap: 2px;
  min-width: 150px; padding: 3px; border: 6px solid transparent; border-image: url('${panel}') 6 fill / 6px / 0 stretch; }
.stb-item { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 6px; height: 22px; padding: 0 4px;
  font: 20px/16px 'Jersey 10', monospace; color: ${INK.k9}; white-space: nowrap; text-shadow: 1px 1px 0 ${INK.k0}; }
.stb-item:hover { background: rgba(255, 255, 255, 0.12); }
.stb-item.armed { color: ${INK.bad}; }
.stb-item .n { margin-left: auto; color: ${INK.k6}; }
/* The compact view is a single short band: there the menu opens sideways, as a row next to its button. */
.stb-menu.row { position: static; flex-direction: row; min-width: 0; padding: 0; border: 0; border-image: none; gap: 2px; }
.stb-menu.row .stb-item { height: 20px; gap: 3px; padding: 0 3px; }
`;

/** One reading: a sign and a number (the word in the tooltip). */
export function Stat({ icon, value, color, title, sub }: { icon: string; value: React.ReactNode; color?: string; title: string; sub?: React.ReactNode }): React.JSX.Element {
  return (
    <span title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, whiteSpace: 'nowrap' }}>
      <img src={icon} width={16} height={16} alt="" />
      <span style={{ font: "20px/16px 'Jersey 10', monospace", color: color ?? INK.k9, textShadow: `1px 1px 0 ${INK.k0}` }}>{value}</span>
      {sub !== undefined && <span style={{ font: "20px/16px 'Jersey 10', monospace", color: INK.k6, textShadow: `1px 1px 0 ${INK.k0}` }}>{sub}</span>}
    </span>
  );
}

/** A plated button with a sign (and maybe a number). */
export function Key({ icon, label, title, onClick, gold = false, small = false }: { icon?: string; label?: React.ReactNode; title: string; onClick: () => void; gold?: boolean; small?: boolean }): React.JSX.Element {
  return (
    <button type="button" className={`stb-key${gold ? ' gold' : ''}${small ? ' small' : ''}`} title={title} onClick={onClick}>
      {icon !== undefined && <img src={icon} width={16} height={16} alt="" />}
      {label !== undefined && <span className="label">{label}</span>}
    </button>
  );
}

/** Everything the party's state says, as signs: floor, place and hour, life, levels, gold, potions, risk. */
const LEVEL_TONE = { bien: INK.good, regular: INK.gold, mal: INK.bad } as const;

/** What each survival level is called when it is not fine (said in the face's tooltip). */
const TROUBLE: Record<'food' | 'mind' | 'rest' | 'morale', { regular: string; mal: string }> = {
  food: { regular: 'poca comida', mal: 'hambre' },
  mind: { regular: 'tensos', mal: 'al borde' },
  rest: { regular: 'cansados', mal: 'agotados' },
  morale: { regular: 'desanimados', mal: 'sin moral' },
};
/** The party's face in the compact bar: the worst trouble's, or how happy they are when there is none. */
const FACE: Record<'food' | 'mind' | 'rest' | 'morale', { regular: string; mal: string }> = {
  food: { regular: '😕', mal: '😫' },
  mind: { regular: '😰', mal: '😱' },
  rest: { regular: '🥱', mal: '😵' },
  morale: { regular: '😔', mal: '😞' },
};

/** Food, sanity, fatigue and morale (sim/survival). Full view: the four signs with their numbers. Compact bar: one
 *  face for how the party is (happy, fine, hungry, tired…), the details in its tooltip. */
function Survival({ game, tight }: { game: Snapshot; tight: boolean }): React.JSX.Element {
  const s = game.survival;
  const l = s.levels;
  const titles = {
    food: `Comida: ${s.food} raciones de ${s.foodMax}. El grupo come fuera de la ciudad y compra en ella. Sin comida: hambre (pegan menos, baja la moral, sube la tensión).`,
    mind: `Cordura: la mayor tensión es ${s.stress}%${s.stressWho !== '' ? ` (${s.stressWho})` : ''}. Sube con muertes, élites, noches y hambre; baja en la ciudad. Alta: pegan menos y pueden bloquearse y perder un golpe.`,
    rest: `Fatiga: la mayor es ${s.fatigue}%${s.fatigueWho !== '' ? ` (${s.fatigueWho})` : ''}. Sube con cada oleada; se descansa en la ciudad. Alta: más lentos y esquivan menos.`,
    morale: `Moral del grupo: ${s.morale}%. Sube con victorias, élites y niveles; baja con muertes, retiradas y hambre. Alta: pegan más y vienen más aspirantes, que esperan más; baja: lo contrario.`,
  };
    if (tight) {
    const kinds = ['food', 'mind', 'rest', 'morale'] as const;
    const worst = kinds.find((k) => l[k] === 'mal') ?? kinds.find((k) => l[k] === 'regular');
    const face = worst === undefined ? (s.morale >= 75 ? '😄' : '🙂') : FACE[worst][l[worst] as 'regular' | 'mal'];
    const said = kinds.filter((k) => l[k] !== 'bien').map((k) => TROUBLE[k][l[k] as 'regular' | 'mal']);
    const title = `Cómo está el grupo: ${said.length === 0 ? (s.morale >= 75 ? 'felices' : 'bien') : said.join(', ')}.\n\n${kinds.map((k) => titles[k]).join('\n')}`;
    return (
      <span title={title} style={{ font: '15px/16px sans-serif', width: 18, textAlign: 'center' }}>
        {face}
      </span>
    );
  }
  return (
    <>
      <Stat icon={iFood} value={Math.floor(s.food)} color={LEVEL_TONE[l.food]} title={titles.food} />
      <Stat icon={iMind} value={`${s.stress}%`} color={LEVEL_TONE[l.mind]} title={titles.mind} />
      <Stat icon={iRest} value={`${s.fatigue}%`} color={LEVEL_TONE[l.rest]} title={titles.rest} />
      <Stat icon={iMorale} value={`${s.morale}%`} color={LEVEL_TONE[l.morale]} title={titles.morale} />
    </>
  );
}

/** `tight`: the compact bar's minimised form: the floor, town's countdown, life, food, the party's face and gold, just
 *  sign and number; the risk only when it is high. Everything else is in `Details`, opened with a button. */
export function Readings({ game, potions = true, tight = false }: { game: Snapshot; potions?: boolean; tight?: boolean }): React.JSX.Element {
  const alive = game.party.filter((p) => p.alive);
  const hp = alive.reduce((n, p) => n + p.hp, 0);
  const maxHp = game.party.reduce((n, p) => n + p.maxHp, 0);
  const life = Math.round((100 * hp) / Math.max(1, maxHp));
  const level = game.party.length === 0 ? 1 : Math.round(game.party.reduce((n, p) => n + p.level, 0) / game.party.length);
  const zone = floorLevel(game.floor);
  const town = game.setting === 'ciudad';
  return (
    <>
      <span title={`Piso ${game.floor} de 100`} style={{ font: "24px/16px 'Jacquard 12', serif", color: INK.goldHi, textShadow: `1px 1px 0 ${INK.k0}`, whiteSpace: 'nowrap' }}>
        {tight ? `P${game.floor}` : `Piso ${game.floor}`}
      </span>
      {(!tight || town) && (
      <Stat
        icon={game.night ? iMoon : iSun}
        value={tight ? '' : town ? 'Ciudad' : SCENE_NAME[game.scene]}
        color={town ? INK.sky : INK.k9}
        sub={town ? `${game.townLeft}s` : undefined}
        title={`${game.night ? 'Noche: los monstruos pegan más fuerte y hay más élites.' : 'Día.'} ${town ? 'En la ciudad no hay monstruos; el grupo sale al campo cuando acaba la cuenta.' : 'En el campo.'}`}
      />
      )}
      {(
      <Stat
        icon={iHeart}
        value={`${life}%`}
        color={life >= 60 ? INK.good : life >= 30 ? INK.gold : INK.bad}
        sub={!tight && alive.length < game.party.length ? `${alive.length}/${game.party.length}` : undefined}
        title={`Vida del grupo: ${hp} de ${maxHp}. En pie: ${alive.length} de ${game.party.length}.`}
      />
      )}
      {tight && <Stat icon={iFood} value={Math.floor(game.survival.food)} color={LEVEL_TONE[game.survival.levels.food]} title={`Comida: ${game.survival.food} raciones de ${game.survival.foodMax}.`} />}
      <Survival game={game} tight={tight} />
      {!tight && (
        <>
          <Stat icon={iParty} value={level} color={level >= zone + 1 ? INK.good : level >= zone ? INK.k9 : RISK_TONE.alto} title={`Nivel medio del grupo: ${level}`} />
          <Stat icon={iSkull} value={zone} color={INK.k8} title={`Nivel de los monstruos de este piso: ${zone}`} />
        </>
      )}
      <Stat icon={iGold} value={tight ? short(game.gold) : game.gold} color={INK.goldHi} title={`Oro: ${game.gold}`} />
      {potions && <Stat icon={iPotion} value={game.potions} title="Pociones: cada una cura a quien más lo necesita" />}
      {/* compact: the risk only when it is worth a look */}
      {(!tight || game.risk === 'alto' || game.risk === 'mortal') && (
        <Stat icon={iSword} value={tight ? `riesgo ${game.risk}` : game.risk} color={RISK_TONE[game.risk]} title={`Riesgo de la pelea: ${game.risk}. Nivel medio del grupo ${level}, monstruos del piso ${zone}.`} />
      )}
    </>
  );
}

/** One labelled reading for the details: sign, word and value. */
function Labelled({ icon, label, value, color, title }: { icon: string; label: string; value: React.ReactNode; color?: string; title: string }): React.JSX.Element {
  return (
    <span title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}>
      <img src={icon} width={16} height={16} alt="" />
      <span style={{ font: "20px/16px 'Jersey 10', monospace", color: INK.k6, textShadow: `1px 1px 0 ${INK.k0}` }}>{label}</span>
      <span style={{ font: "20px/16px 'Jersey 10', monospace", color: color ?? INK.k9, textShadow: `1px 1px 0 ${INK.k0}` }}>{value}</span>
    </span>
  );
}

/** Everything about the party, with its name, for the compact bar's details (opened over the rest spot). */
export function Details({ game }: { game: Snapshot }): React.JSX.Element {
  const alive = game.party.filter((p) => p.alive);
  const hp = alive.reduce((n, p) => n + p.hp, 0);
  const maxHp = game.party.reduce((n, p) => n + p.maxHp, 0);
  const life = Math.round((100 * hp) / Math.max(1, maxHp));
  const level = game.party.length === 0 ? 1 : Math.round(game.party.reduce((n, p) => n + p.level, 0) / game.party.length);
  const zone = floorLevel(game.floor);
  const town = game.setting === 'ciudad';
  const s = game.survival;
  const l = s.levels;
  const sanity = 100 - s.stress;
  const row = { display: 'flex', alignItems: 'center', gap: 6, height: 18, whiteSpace: 'nowrap' } as const;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={row}>
        <Labelled icon={iHeart} label="Vida" value={`${life}%${alive.length < game.party.length ? ` (${alive.length}/${game.party.length})` : ''}`} color={life >= 60 ? INK.good : life >= 30 ? INK.gold : INK.bad} title={`Vida del grupo: ${hp} de ${maxHp}.`} />
        <Labelled icon={iGold} label="Oro" value={game.gold.toLocaleString('es')} color={INK.goldHi} title="Oro" />
        <Labelled icon={iParty} label="Nivel" value={level} color={level >= zone ? INK.k9 : RISK_TONE.alto} title={`Nivel medio del grupo ${level}; los monstruos de este piso son de nivel ${zone}.`} />
        <Labelled icon={iSword} label="Riesgo" value={game.risk} color={RISK_TONE[game.risk]} title={`Riesgo de la pelea: ${game.risk}. Nivel medio del grupo ${level}; los monstruos de este piso, ${zone}.`} />
        <Labelled icon={town ? iTown : game.night ? iMoon : iSun} label="" value={town ? `${game.townLeft}s` : SCENE_NAME[game.scene]} color={town ? INK.sky : INK.k9} title={`${game.night ? 'Noche: los monstruos pegan más fuerte y hay más élites.' : 'Día.'}${town ? ' En la ciudad; el grupo sale al campo cuando acaba la cuenta.' : ''}`} />
      </div>
      <div style={row}>
        <Labelled icon={iFood} label="Comida" value={`${Math.floor(s.food)}/${s.foodMax}`} color={LEVEL_TONE[l.food]} title="Raciones: el grupo come fuera de la ciudad y compra en ella. Sin comida pasan hambre." />
        <Labelled icon={iMind} label="Cordura" value={`${sanity}%${s.stressWho !== '' && l.mind !== 'bien' ? ` (${s.stressWho})` : ''}`} color={LEVEL_TONE[l.mind]} title="La cordura del más tenso. Baja con muertes, élites, noches y hambre; se recupera en la ciudad. Baja: pegan menos y pueden bloquearse y perder un golpe." />
        <Labelled icon={iRest} label="Fatiga" value={`${s.fatigue}%`} color={LEVEL_TONE[l.rest]} title="La fatiga del más cansado. Sube con cada oleada; se descansa en la ciudad. Alta: más lentos y esquivan menos." />
 <Labelled icon={iPotion} label="Bolsa" value={`${s.bag}/${s.bagMax}`} color={s.bag >= s.bagMax ? INK.gold : INK.k9} title={`Bolsa: ${s.bag} de ${s.bagMax} huecos (cada ración o poción ocupa uno). Pociones: ${game.potions}.`} />
        <Labelled icon={iMorale} label="Moral" value={`${s.morale}%`} color={LEVEL_TONE[l.morale]} title="Moral del grupo. Alta: pegan más y vienen más aspirantes." />
      </div>
    </div>
  );
}

/** Big numbers short: 950, 12,4k, 70k, 1,2M. */
function short(n: number): string {
  if (n < 10_000) return String(n);
  if (n < 1_000_000) return `${n < 100_000 ? (n / 1000).toFixed(1).replace('.', ',').replace(',0', '') : Math.floor(n / 1000)}k`;
  return `${(n / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')}M`;
}

/** The actions: who decides, leaving town, the map, and the other view. */
export function Actions({ game, onMap, onAspirants, onInventory, onJobs, onForge, onView, viewIcon, viewTitle, small = false, menu = false }: { game: Snapshot; onMap: () => void; onAspirants?: () => void; onInventory?: () => void; onJobs?: () => void; onForge?: () => void; onView?: () => void; viewIcon?: string; viewTitle?: string; small?: boolean; menu?: boolean }): React.JSX.Element {
  const active = game.mode === 'active';
  if (menu) {
    // Short of room: who decides stays at hand, the rest goes in a drop-down
    return (
      <>
        <Key
          small={small}
          icon={active ? iWatch : iAuto}
          gold={active}
          title={active ? 'Tú decides: salen eventos y decisiones. Pulsa para que el grupo juegue solo.' : 'Automático: el grupo juega solo, sin eventos, siempre lo prudente. Pulsa para decidir tú.'}
          onClick={() => switchMode(active ? 'farm' : 'active')}
        />
        <Menu small={small} row={small}>
          {(close) => (
            <>
              {game.setting === 'ciudad' && <Item icon={iField} label={small ? 'Al campo' : 'Salir al campo'} onClick={() => { setOut(); close(); }} />}
              {game.places.length > 0 && <Item icon={iMap} label="Mapa" n={game.places.length} onClick={() => { onMap(); close(); }} />}
              {game.aspirants.length > 0 && onAspirants !== undefined && <Item icon={iParty} label="Aspirantes" n={game.aspirants.length} onClick={() => { onAspirants(); close(); }} />}
              {onJobs !== undefined && <Item icon={iBoard} label="Misiones" n={((r) => (r > 0 ? `${r}✓` : game.quests.some((q) => q.taken) ? game.quests.filter((q) => q.taken).length : undefined))(game.quests.filter((q) => q.ready).length)} onClick={() => { onJobs(); close(); }} />}
              {onForge !== undefined && game.setting === 'ciudad' && <Item icon={iAnvil} label="Herrería" onClick={() => { onForge(); close(); }} />}
              {onInventory !== undefined && <Item icon={iSword} label="Inventario" n={game.bag.length > 0 ? game.bag.length : undefined} onClick={() => { onInventory(); close(); }} />}
              {onView !== undefined && viewIcon !== undefined && <Item icon={viewIcon} label={viewTitle ?? ''} onClick={() => { close(); onView(); }} />}
              {import.meta.env.DEV && <Item icon={iSkull} label={small ? 'Revivir' : 'Trampa: revivir'} onClick={() => { reviveFallen(); close(); }} />}
              {isTauri() && <PowerItem short={small} />}
            </>
          )}
        </Menu>
      </>
    );
  }
  return (
    <>
      <Key
        small={small}
        icon={active ? iWatch : iAuto}
        gold={active}
        title={active ? 'Tú decides: salen eventos y decisiones. Pulsa para que el grupo juegue solo.' : 'Automático: el grupo juega solo, sin eventos, siempre lo prudente. Pulsa para decidir tú.'}
        onClick={() => switchMode(active ? 'farm' : 'active')}
      />
      {game.setting === 'ciudad' && <Key small={small} icon={iField} title="Salir ya al campo" onClick={setOut} />}
      {game.places.length > 0 && <Key small={small} icon={iMap} label={game.places.length} title="Mapa: lugares a los que podéis volver" onClick={onMap} />}
      {onView !== undefined && viewIcon !== undefined && <Key small={small} icon={viewIcon} title={viewTitle ?? ''} onClick={onView} />}
      {isTauri() && <PowerKey small={small} />}
    </>
  );
}

/** A button that opens a drop-down under it; a click anywhere else closes it. */
function Menu({ small, row = false, children }: { small: boolean; row?: boolean; children: (close: () => void) => React.ReactNode }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent): void => {
      if (ref.current !== null && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open]);
  return (
    <span ref={ref} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      <button type="button" className={`stb-key${small ? ' small' : ''}${open ? ' gold' : ''}`} title="Menú" onClick={() => setOpen(!open)}>
        <img src={iMenu} width={16} height={16} alt="" />
      </button>
      {open && <div className={`stb-menu${row ? ' row' : ''}`}>{children(() => setOpen(false))}</div>}
    </span>
  );
}

function Item({ icon, label, n, onClick, armed = false }: { icon: string; label: string; n?: React.ReactNode; onClick: () => void; armed?: boolean }): React.JSX.Element {
  return (
    <button type="button" className={`stb-item${armed ? ' armed' : ''}`} onClick={onClick}>
      <img src={icon} width={16} height={16} alt="" />
      <span>{label}</span>
      {n !== undefined && <span className="n">{n}</span>}
    </button>
  );
}

/** Switching off from the menu: the first click asks, the second closes the app. */
function PowerItem({ short = false }: { short?: boolean }): React.JSX.Element {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(t);
  }, [armed]);
  return (
    <Item
      icon={iPower}
      label={armed ? (short ? '¿Seguro?' : '¿Seguro? Pulsa otra vez') : short ? 'Apagar' : 'Apagar el juego'}
      armed={armed}
      onClick={() => {
        if (!armed) return setArmed(true);
        void import('@tauri-apps/api/window').then(({ getCurrentWindow }) => getCurrentWindow().close());
      }}
    />
  );
}

/** Switch the game off. The first click arms it (it says so, for a few seconds); the second closes the window, and with
 *  it the app. The run is saved as it goes, but a stray click must not end it. */
function PowerKey({ small }: { small: boolean }): React.JSX.Element {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(t);
  }, [armed]);
  const press = (): void => {
    if (!armed) {
      setArmed(true);
      return;
    }
    void import('@tauri-apps/api/window').then(({ getCurrentWindow }) => getCurrentWindow().close());
  };
  return (
    <button
      type="button"
      className={`stb-key${small ? ' small' : ''}${armed ? ' armed' : ''}`}
      title={armed ? 'Pulsa otra vez para apagar el juego (la partida queda guardada)' : 'Apagar el juego'}
      onClick={press}
    >
      <img src={iPower} width={16} height={16} alt="" />
      {armed && <span className="label">¿Apagar?</span>}
    </button>
  );
}

export const SHRINK_ICON = iShrink;
export const EXPAND_ICON = iGrow;
export const TOWN_ICON = iTown;

/** The plate the full view's bar sits on (nine-slice). */
export const PLATE: React.CSSProperties = {
  border: '5px solid transparent',
  borderImage: `url(${plate}) 5 fill / 5px / 0 stretch`,
  imageRendering: 'pixelated',
};
