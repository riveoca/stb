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
/** Where the fire and the aspirants stand, from the scene's left edge. */
const FIRE_X = 76;
const STEP = 30;
/** The rest spot's width for `n` aspirants waiting. */
export const restSpotWidth = (n: number): number => FIRE_X + Math.max(1, n) * STEP + 14;

/** A still prop (props/*.png), its bottom centre at `x` on the ground. */
function Prop({ url, x, w, h }: { url: string; x: number; w: number; h: number }): React.JSX.Element {
  return <img src={url} alt="" width={w} height={h} style={{ position: 'absolute', left: x - w / 2, top: GROUND + 1 - h, imageRendering: 'pixelated', pointerEvents: 'none' }} />;
}

/** What stands behind the aspirants: a camp's tents, a village's notice board by the fire, the town's board alone. */
function Decor({ kind }: { kind: RestKind }): React.JSX.Element {
  if (kind === 'campamento')
    return (
      <>
        <Prop url={tentUrl} x={22} w={48} h={40} />
        <Prop url={tentUrl} x={52} w={48} h={40} />
      </>
    );
  return <Prop url={signUrl} x={kind === 'ciudad' ? 64 : 46} w={32} h={40} />;
}

const WEAPON_WORD: Record<string, string> = { sword: 'espada', shield: 'escudo', rapier: 'estoque', daggers: 'dagas', mace: 'maza' };

const CSS = `@keyframes stb-idle { to { background-position-x: var(--end); } }`;

function Figure({ name, x, title, onClick, waiting = false, src }: { name: string; x: number; title?: string; onClick?: () => void; waiting?: boolean; src?: string | null }): React.JSX.Element | null {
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

export function RestSpot({ aspirants, kind, onOpen }: { aspirants: AspirantLine[]; kind: RestKind; onOpen: () => void }): React.JSX.Element | null {
  // Nobody waiting: no rest place, the left side is the same landscape as the fight
  if (aspirants.length === 0) return null;
  return (
    <div style={{ position: 'relative', width: restSpotWidth(aspirants.length), height: '100%', pointerEvents: 'none' }}>
      <style>{CSS}</style>
      <Decor kind={kind} />
      {kind !== 'ciudad' && <Figure name="prop_campfire" x={FIRE_X} />}
      {aspirants.map((a, i) => {
        const x = FIRE_X + (i + 1) * STEP;
        const share = a.met ? 1 : Math.max(0, Math.min(1, a.patienceShare));
        return (
          <div key={a.id}>
            <Figure
              name={spriteOf({ weapon: a.weapon as WeaponKind, look: a.look })}
              src={lookUrl(spriteOf({ weapon: a.weapon as WeaponKind, look: a.look }), a.weapon as WeaponKind, a.make)}
              waiting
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
