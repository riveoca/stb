import figsJson from '@/assets/figs/figs.json';
import { aspirantHue, HERO_LOOK } from '@/game/Strip';
import type { AspirantLine } from '@/game/session';
import type { WeaponKind } from '@/data/weapons';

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
const FIRE_X = 14;
const STEP = 36;
export const REST_SPOT_WIDTH = FIRE_X + 3 * STEP + 12;

const CSS = `@keyframes stb-idle { to { background-position-x: var(--end); } }`;

function Figure({ name, x, hue, title, onClick }: { name: string; x: number; hue?: number; title?: string; onClick?: () => void }): React.JSX.Element | null {
  const f = FIGS[name];
  const url = sheetUrl(name);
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
        filter: hue === undefined ? undefined : `hue-rotate(${hue}deg)`,
        animation: `stb-idle ${total}ms steps(${idle.n}) infinite`,
        ['--end' as string]: `${-idle.n * f.w}px`,
        cursor: onClick ? 'pointer' : undefined,
        pointerEvents: onClick ? 'auto' : 'none',
      }}
    />
  );
}

export function RestSpot({ aspirants, onOpen }: { aspirants: AspirantLine[]; onOpen: () => void }): React.JSX.Element {
  return (
    <div style={{ position: 'relative', width: REST_SPOT_WIDTH, height: '100%', pointerEvents: 'none' }}>
      <style>{CSS}</style>
      <Figure name="prop_campfire" x={FIRE_X} />
      {aspirants.slice(0, 3).map((a, i) => {
        const x = FIRE_X + (i + 1) * STEP;
        const look = HERO_LOOK[a.weapon as WeaponKind];
        const share = a.met ? 1 : Math.max(0, Math.min(1, a.patienceShare));
        return (
          <div key={a.id}>
            <Figure
              name={look?.sprite ?? 'hero_sword'}
              x={x}
              hue={aspirantHue(a.id)}
              title={`${a.name} (nivel ${a.level}, ${a.mood}): «${a.request}»${a.met ? ' — cumplido' : ''}`}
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
