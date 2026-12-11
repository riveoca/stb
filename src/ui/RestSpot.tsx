import figsJson from '@/assets/figs/figs.json';
import { spriteOf } from '@/game/Strip';
import { lookUrl } from '@/game/looks';
import type { AspirantLine } from '@/game/session';
import type { WeaponKind } from '@/data/weapons';
import type { RestKind } from '@/data/biomes';
import tentUrl from '@/assets/props/tent.png';
import signUrl from '@/assets/props/sign.png';

// Compact view: the rest spot on the bar's left side (docs/DISENO.md §4b-bis) — the campfire and whoever waits by it
// to join, idling, each with a patience bar. Plain HTML: a sprite sheet stepped by CSS, one per figure.

interface Fig {
  w: number;
  h: number;
  root: number;
  ground: number;
  anims: Record<string, { row: number; n: number; ms: number[] }>;
}

const FIGS = figsJson as unknown as Record<string, Fig>;
const urls = import.meta.glob('../assets/figs/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const sheetUrl = (name: string): string | undefined => urls[`../assets/figs/${name}.png`];

/** The ground line inside the band (as in the fight on the right: art rows from GROUND_Y - 45). */
const GROUND = 45;
/** How far apart the aspirants stand (closer when there are many and little room). */
const STEP = 30;
const MIN_STEP = 18;
/** Half the camp's width (tents and fire, or the board), from its centre; the aspirants start past it. */
const CAMP_HALF: Record<RestKind, number> = { campamento: 52, pueblo: 30, ciudad: 18 };
/** A still prop (props/*.png), its bottom centre at `x` on the ground. */
function Prop({ url, x, w, h }: { url: string; x: number; w: number; h: number }): React.JSX.Element {
  return <img src={url} alt="" width={w} height={h} style={{ position: 'absolute', left: x - w / 2, top: GROUND + 1 - h, imageRendering: 'pixelated', pointerEvents: 'none' }} />;
}

/** The camp, centred on `cx`: two tents with the fire between them, a village's board by the fire, the town's board. */
function Camp({ kind, cx }: { kind: RestKind; cx: number }): React.JSX.Element {
  if (kind === 'campamento')
    return (
      <>
        <Prop url={tentUrl} x={cx - 26} w={48} h={40} />
        <Prop url={tentUrl} x={cx + 26} w={48} h={40} />
        <Figure name="prop_campfire" x={cx} />
      </>
    );
  if (kind === 'pueblo')
    return (
      <>
        <Prop url={signUrl} x={cx - 12} w={32} h={40} />
        <Figure name="prop_campfire" x={cx + 12} />
      </>
    );
  return <Prop url={signUrl} x={cx} w={32} h={40} />;
}

const WEAPON_WORD: Record<string, string> = { sword: 'espada', shield: 'escudo', rapier: 'estoque', daggers: 'dagas', mace: 'maza' };

const CSS = `@keyframes stb-idle { to { background-position-x: var(--end); } }`;

function Figure({ name, x, title, onClick, waiting = false, src, flip = false }: { name: string; x: number; title?: string; onClick?: () => void; waiting?: boolean; src?: string | null; flip?: boolean }): React.JSX.Element | null {
  const f = FIGS[name];
  const url = src ?? sheetUrl(name);
  const idle = f?.anims.idle;
  if (f === undefined || url === undefined || idle === undefined) return null;
  const total = idle.ms.reduce((s, m) => s + m, 0);
  return (
    <div
      title={title}
      onClick={onClick}
      style={{
        position: 'absolute',
        left: x - f.root,
        top: GROUND - f.ground,
        width: f.w,
        height: f.h,
        backgroundImage: `url(${url})`,
        backgroundPositionY: -idle.row * f.h,
        imageRendering: 'pixelated',
        // facing left: mirrored about where they stand
        transform: flip ? 'scaleX(-1)' : undefined,
        transformOrigin: `${f.root}px 0`,
        // waiting, not fighting: a little greyer, so they read as idle
        filter: waiting ? 'saturate(0.55) brightness(0.95)' : undefined,
        animation: `stb-idle ${total}ms steps(${idle.n}) infinite`,
        ['--end' as string]: `${-idle.n * f.w}px`,
        cursor: onClick ? 'pointer' : undefined,
        pointerEvents: onClick ? 'auto' : 'none',
      }}
    />
  );
}

/** The rest spot: the camp in the middle, the aspirants on both sides of it (alternately left and right) facing it.
 *  `room`: the width there is; the aspirants stand closer when it is short. */
export function RestSpot({ aspirants, kind, onOpen, room }: { aspirants: AspirantLine[]; kind: RestKind; onOpen: () => void; room: number }): React.JSX.Element | null {
  // Nobody waiting: no rest place, the left side is the same landscape as the fight
  if (aspirants.length === 0) return null;
  const half = CAMP_HALF[kind];
  const perSide = Math.ceil(aspirants.length / 2);
  const step = Math.max(MIN_STEP, Math.min(STEP, Math.floor((room - 2 * half - 24) / (2 * perSide))));
  const width = 2 * (half + perSide * step) + 12;
  const cx = width / 2;
  return (
    <div style={{ position: 'relative', width, height: '100%', pointerEvents: 'none' }}>
      <style>{CSS}</style>
      <Camp kind={kind} cx={cx} />
      {aspirants.map((a, i) => {
        const left = i % 2 === 0;
        const k = Math.floor(i / 2);
        const x = left ? cx - half - 6 - k * step : cx + half + 6 + k * step;
        const share = a.met ? 1 : Math.max(0, Math.min(1, a.patienceShare));
        return (
          <div key={a.id}>
            <Figure
              name={spriteOf({ weapon: a.weapon as WeaponKind, look: a.look })}
              src={lookUrl(spriteOf({ weapon: a.weapon as WeaponKind, look: a.look }), a.weapon as WeaponKind, a.make)}
              waiting
              flip={!left}
              x={x}
              title={`${a.name}${a.epithet !== null ? `, ${a.epithet}` : ''} (${WEAPON_WORD[a.weapon] ?? a.weapon} ${a.makeName}; nivel ${a.level}, ${a.mood}, ${a.skill}): «${a.request}»${a.met ? ' — cumplido' : ''}`}
              onClick={onOpen}
            />
            <div style={{ position: 'absolute', left: x - 9, top: 4, width: 18, height: 4, background: '#14101c', pointerEvents: 'none' }}>
              <div style={{ margin: 1, height: 2, width: Math.round(16 * share), background: a.met ? '#6ad16a' : '#e0a040' }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
