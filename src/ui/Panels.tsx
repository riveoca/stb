import { useEffect, useState } from 'react';
import figsJson from '@/assets/figs/figs.json';
import { spriteOf } from '@/game/Strip';
import { lookUrl } from '@/game/looks';
import { decideOnAspirant, type AspirantLine, type ItemLine, type KitLine, type Snapshot, type StatSix } from '@/game/session';
import type { Make } from '@/data/materials';
import type { WeaponKind } from '@/data/weapons';
import iFood from '@/assets/ui/i_food.png';
import iPotion from '@/assets/ui/i_potion.png';
import { INK, PLATE, RISK_TONE } from './hud';

// The full view's panels drawn as a game's, not as text (docs/DISENO.md §8): the inventory as a grid of slots with
// the pictures of the things and how many there are; the aspirants as cards with their face and two buttons; and
// a stats sheet with a hexagon. Words only on demand: in the tooltip, or in the detail of what is picked.

const itemUrls = import.meta.glob('../assets/items/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const itemUrl = (name: string): string | undefined => itemUrls[`../assets/items/${name}.png`];
const sheetUrls = import.meta.glob('../assets/figs/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const FIGS = figsJson as unknown as Record<string, { w: number; h: number; anims: Record<string, { row: number }> }>;

// ── The face ───────────────────────────────────────────────────────────────────────────────────────────────────────

const faces = new Map<string, string>();

/** Cut the head out of the first idle frame: find the drawn pixels, centre on the top quarter's middle, take a
 *  square of about half the figure's height. Kept per sheet and weapon make. */
async function faceOf(sprite: string, weapon: WeaponKind, make: Make): Promise<string | null> {
  const key = `${sprite}|${make.blade}|${make.hilt}|${make.charm ?? ''}`;
  const known = faces.get(key);
  if (known !== undefined) return known;
  const url = lookUrl(sprite, weapon, make) ?? sheetUrls[`../assets/figs/${sprite}.png`];
  const f = FIGS[sprite];
  if (url === undefined || f === undefined) return null;
  const im = new Image();
  im.src = url;
  await im.decode();
  const row = f.anims.idle?.row ?? 0;
  const c = document.createElement('canvas');
  c.width = f.w;
  c.height = f.h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (g === null) return null;
  g.drawImage(im, 0, row * f.h, f.w, f.h, 0, 0, f.w, f.h);
  const d = g.getImageData(0, 0, f.w, f.h).data;
  let top = f.h;
  let bottom = 0;
  for (let y = 0; y < f.h; y++) {
    for (let x = 0; x < f.w; x++) {
      if ((d[(y * f.w + x) * 4 + 3] ?? 0) > 100) {
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  if (bottom <= top) return null;
  const side = Math.max(12, Math.round((bottom - top) * 0.5));
  // the head's middle: the drawn pixels of its upper rows
  let sum = 0;
  let n = 0;
  for (let y = top; y < top + side * 0.6; y++) {
    for (let x = 0; x < f.w; x++) {
      if ((d[(y * f.w + x) * 4 + 3] ?? 0) > 100) {
        sum += x;
        n++;
      }
    }
  }
  const cx = n > 0 ? sum / n : f.w / 2;
  const out = document.createElement('canvas');
  out.width = side;
  out.height = side;
  out.getContext('2d')?.drawImage(c, Math.round(cx - side / 2), top - 1, side, side, 0, 0, side, side);
  const done = out.toDataURL('image/png');
  faces.set(key, done);
  return done;
}

export function Portrait({ weapon, look, make, size, dim = false }: { weapon: string; look?: string; make: Make; size: number; dim?: boolean }): React.JSX.Element {
  const [src, setSrc] = useState<string | null>(null);
  const sprite = spriteOf({ weapon: weapon as WeaponKind, ...(look !== undefined ? { look } : {}) });
  useEffect(() => {
    let live = true;
    void faceOf(sprite, weapon as WeaponKind, make).then((u) => live && setSrc(u));
    return () => {
      live = false;
    };
  }, [sprite, weapon, make.blade, make.hilt, make.charm]);
  return (
    <div style={{ width: size, height: size, flex: 'none', background: '#1c1830', boxShadow: `inset 0 0 0 1px ${INK.k5}`, overflow: 'hidden' }}>
      {src !== null && <img src={src} alt="" style={{ width: size, height: size, imageRendering: 'pixelated', filter: dim ? 'saturate(0.6)' : undefined }} />}
    </div>
  );
}

// ── A slot ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const SLOT = 24;

function Slot({ icon, colour, count, wear, title, on = false, onClick, faint = false }: { icon?: string; colour?: string; count?: number; wear?: number; title?: string; on?: boolean; onClick?: () => void; faint?: boolean }): React.JSX.Element {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={onClick === undefined}
      style={{
        all: 'unset',
        position: 'relative',
        boxSizing: 'border-box',
        width: SLOT,
        height: SLOT,
        flex: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: on ? '#3a2a40' : '#151a2b',
        boxShadow: `inset 0 0 0 1px ${colour ?? '#303c55'}${on ? `, 0 0 0 1px ${INK.goldHi}` : ''}, inset 0 0 6px ${colour !== undefined ? `${colour}55` : 'transparent'}`,
        cursor: onClick !== undefined ? 'pointer' : 'default',
      }}
    >
      {icon !== undefined && <img src={icon} width={16} height={16} alt="" style={{ imageRendering: 'pixelated', opacity: faint ? 0.6 : 1 }} />}
      {count !== undefined && count > 1 && (
        <span style={{ position: 'absolute', right: 1, bottom: -2, font: "16px/14px 'Jersey 10', monospace", color: INK.k9, textShadow: `1px 1px 0 ${INK.k0}, -1px 0 0 ${INK.k0}` }}>{count}</span>
      )}
      {wear !== undefined && (
        <span style={{ position: 'absolute', left: 2, right: 2, bottom: 1, height: 2, background: INK.k0 }}>
          <span style={{ display: 'block', height: 2, width: `${Math.round(wear * 100)}%`, background: wear <= 0 ? RISK_TONE.mortal : wear < 0.3 ? RISK_TONE.medio : INK.good }} />
        </span>
      )}
    </button>
  );
}

const itemSlot = (it: ItemLine, pick: string | null, setPick: (id: string | null) => void): React.JSX.Element => (
  <Slot
    key={it.id}
    icon={itemUrl(it.icon)}
    colour={it.colour}
    wear={it.durability / Math.max(1, it.maxDurability)}
    title={`${it.name} (${it.rarity})`}
    on={pick === it.id}
    onClick={() => setPick(pick === it.id ? null : it.id)}
  />
);

function ItemCard({ it }: { it: ItemLine }): React.JSX.Element {
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      <Slot icon={itemUrl(it.icon)} colour={it.colour} />
      <div style={{ minWidth: 0 }}>
        <div style={{ color: it.colour, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.name}</div>
        <div style={{ color: INK.k6 }}>
          {it.rarity} · ⚔ {it.power} · {it.durability}/{it.maxDurability}
        </div>
        {it.traits.map((t) => (
          <div key={t} style={{ color: INK.k8 }}>
            {t}
          </div>
        ))}
        <div style={{ color: INK.gold }}>vale {it.sell} oro</div>
      </div>
    </div>
  );
}

// ── Panel frame ────────────────────────────────────────────────────────────────────────────────────────────────────

const panel: React.CSSProperties = {
  ...PLATE,
  position: 'relative',
  padding: '2px 6px 5px',
  color: INK.k9,
  font: "20px/16px 'Jersey 10', monospace",
};

function Frame({ title, onClose, width, children }: { title: string; onClose: () => void; width: number | string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 4, display: 'flex', justifyContent: 'center' }}>
      <div className="stb-hud" style={{ ...panel, width, maxHeight: 156, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 3 }}>
          <span style={{ flex: 1, font: "24px/20px 'Jacquard 12', serif", color: INK.goldHi, textShadow: `1px 1px 0 ${INK.k0}` }}>{title}</span>
          <button type="button" className="stb-key small" onClick={onClose} aria-label="Cerrar" title="Cerrar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ── Inventory ──────────────────────────────────────────────────────────────────────────────────────────────────────

const FOOD_STACK = 10;
const POTION_STACK = 5;

export function InventoryPanel({ game, onClose, onStats }: { game: Snapshot; onClose: () => void; onStats: (who: KitLine) => void }): React.JSX.Element {
  const [pick, setPick] = useState<string | null>(null);
  const all = [...game.kit.flatMap((m) => m.items), ...game.bag];
  const picked = all.find((it) => it.id === pick) ?? null;
  // the bag: rations and potions in stacks, then the pieces, then empty slots
  const stacks = (n: number, per: number): number[] => {
    const out: number[] = [];
    for (let left = Math.floor(n); left > 0; left -= per) out.push(Math.min(per, left));
    return out;
  };
  const food = stacks(game.survival.food, FOOD_STACK);
  const potions = stacks(game.potions, POTION_STACK);
  const free = Math.max(0, game.survival.bagMax - food.length - potions.length - game.bag.length);
  return (
    <Frame title="Inventario" onClose={onClose} width="min(720px, 100%)">
      <div style={{ display: 'flex', gap: 10 }}>
        {/* the party: face, what each wears, their stats */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {game.kit.map((m) => (
            <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <Portrait weapon={m.weapon} {...(m.look !== undefined ? { look: m.look } : {})} make={m.make} size={SLOT} />
              <span style={{ width: 64, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: INK.goldHi }}>
                {m.name} <span style={{ color: INK.k6 }}>{m.level}</span>
              </span>
              {(['arma', 'armadura', 'abalorio'] as const).map((slot) => {
                const it = m.items.find((x) => x.slot === slot);
                return it !== undefined ? itemSlot(it, pick, setPick) : <Slot key={slot} icon={itemUrl(`e_${slot}`)} faint title={`Sin ${slot}`} />;
              })}
              <button type="button" className="stb-key small" title="Estadísticas" onClick={() => onStats(m)} style={{ marginLeft: 2 }}>
                ⬡
              </button>
            </div>
          ))}
        </div>
        {/* the bag, as a grid, and what is picked */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(10, ${SLOT}px)`, gap: 2 }}>
            {food.map((n, i) => (
              <Slot key={`f${i}`} icon={iFood} count={n} title={`Raciones: ${n}`} />
            ))}
            {potions.map((n, i) => (
              <Slot key={`p${i}`} icon={iPotion} count={n} title={`Pociones: ${n}`} />
            ))}
            {game.bag.map((it) => itemSlot(it, pick, setPick))}
            {Array.from({ length: free }, (_, i) => (
              <Slot key={`e${i}`} />
            ))}
          </div>
          <div style={{ marginTop: 4, minHeight: 40 }}>
            {picked !== null ? (
              <ItemCard it={picked} />
            ) : (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} title="Precio de cada cosa frente al normal: comprar mucho lo sube, vender mucho lo baja">
                {game.market.map((m) => {
                  const pct = Math.round((m.index - 1) * 100);
                  return (
                    <span key={m.good} style={{ color: pct > 5 ? RISK_TONE.alto : pct < -5 ? INK.good : INK.k6 }}>
                      {m.good} {pct > 0 ? '▲' : pct < 0 ? '▼' : '='}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </Frame>
  );
}

// ── Aspirants ──────────────────────────────────────────────────────────────────────────────────────────────────────

function Bar({ share, colour }: { share: number; colour: string }): React.JSX.Element {
  return (
    <div style={{ height: 3, background: INK.k0, boxShadow: `0 0 0 1px ${INK.k1}` }}>
      <div style={{ height: 3, width: `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`, background: colour }} />
    </div>
  );
}

function AspirantCard({ x, gold, onStats }: { x: AspirantLine; gold: number; onStats: () => void }): React.JSX.Element {
  const [done, need] = x.progress;
  const can = x.met && gold >= x.fee;
  const take = x.swap !== null ? `swap:${x.swap.id}` : 'join';
  const label = x.fee > 0 ? `${x.fee}` : '';
  const why = !x.met ? `Aún no: «${x.request}»` : gold < x.fee ? `Faltan ${x.fee - gold} de oro` : x.swap !== null ? `${x.fee > 0 ? 'Contratar' : 'Reclutar'} en lugar de ${x.swap.name} (nivel ${x.swap.level})` : x.fee > 0 ? `Contratar por ${x.fee} de oro` : 'Reclutar';
  return (
    <div
      title={`${x.story}\n«${x.request}»`}
      style={{ width: 104, flex: 'none', display: 'flex', flexDirection: 'column', gap: 2, padding: 3, background: '#1c1830', boxShadow: `inset 0 0 0 1px ${x.epithet !== null ? '#a96628' : x.fantasy ? '#8556ad' : INK.k5}` }}
    >
      <div style={{ display: 'flex', gap: 3 }}>
        <Portrait weapon={x.weapon} {...(x.look !== undefined ? { look: x.look } : {})} make={x.make} size={40} />
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <span style={{ color: INK.goldHi, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.name}</span>
          <span style={{ color: INK.k6 }}>nv {x.level}</span>
          <span style={{ color: x.epithet !== null ? INK.gold : '#cba2dd' }}>{x.epithet !== null ? 'único' : x.fantasy ? '✦' : ''}</span>
        </div>
      </div>
      {/* the request, and patience */}
      <div style={{ display: 'flex', justifyContent: 'space-between', color: x.met ? INK.good : INK.k8 }}>
        <span>{x.met ? '✔ listo' : need > 1 ? `${done}/${need}` : '…'}</span>
        <span style={{ color: x.patienceShare < 0.25 ? RISK_TONE.alto : INK.k6 }}>⌛{Math.floor(x.patience / 60)}:{String(x.patience % 60).padStart(2, '0')}</span>
      </div>
      <Bar share={need > 0 ? done / need : x.met ? 1 : 0} colour={x.met ? INK.good : INK.gold} />
      <Bar share={x.patienceShare} colour={x.patienceShare < 0.25 ? RISK_TONE.alto : INK.sky} />
      <div style={{ display: 'flex', gap: 3, marginTop: 2 }}>
        <button type="button" className={`stb-key small${can ? ' gold' : ''}`} disabled={!can} title={why} onClick={() => decideOnAspirant(x.id, take)} style={{ flex: 1, opacity: can ? 1 : 0.45 }}>
          ✔{label !== '' ? ` ${label}` : ''}
        </button>
        <button type="button" className="stb-key small" title="Rechazar: se marcha" onClick={() => decideOnAspirant(x.id, 'refuse')}>
          ✖
        </button>
        <button type="button" className="stb-key small" title="Estadísticas" onClick={onStats}>
          ⬡
        </button>
      </div>
    </div>
  );
}

export function AspirantsPanel({ game, title, onClose, onStats }: { game: Snapshot; title: string; onClose: () => void; onStats: (x: AspirantLine) => void }): React.JSX.Element {
  return (
    <Frame title={title} onClose={onClose} width="min(720px, 100%)">
      {game.aspirants.length === 0 ? (
        <div style={{ color: INK.k6 }}>No espera nadie.</div>
      ) : (
        <div style={{ display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 2 }}>
          {game.aspirants.map((x) => (
            <AspirantCard key={x.id} x={x} gold={game.gold} onStats={() => onStats(x)} />
          ))}
        </div>
      )}
    </Frame>
  );
}

// ── Stats: the hexagon ─────────────────────────────────────────────────────────────────────────────────────────────

const AXES: { key: keyof StatSix; label: string; fmt: (v: number) => string }[] = [
  { key: 'atk', label: 'ATQ', fmt: (v) => `${v}` },
  { key: 'def', label: 'DEF', fmt: (v) => `${v}` },
  { key: 'hp', label: 'VIDA', fmt: (v) => `${v}` },
  { key: 'speed', label: 'VEL', fmt: (v) => v.toFixed(2) },
  { key: 'dodge', label: 'ESQ', fmt: (v) => `${v}%` },
  { key: 'crit', label: 'CRÍT', fmt: (v) => `${v}%` },
];

/** A hexagon of the six numbers, each axis scaled to the best of everyone shown (`scale`), and `ref` (the party's
 *  average) as a dashed outline to compare against. */
function Hexagon({ six, ref, scale, size }: { six: StatSix; ref: StatSix | null; scale: StatSix; size: number }): React.JSX.Element {
  const c = size / 2;
  const r = size / 2 - 19;
  const at = (i: number, share: number): [number, number] => {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    return [c + Math.cos(a) * r * share, c + Math.sin(a) * r * share];
  };
  const shape = (s: StatSix): string => AXES.map((ax, i) => at(i, Math.max(0.06, Math.min(1, s[ax.key] / Math.max(0.0001, scale[ax.key])))).join(',')).join(' ');
  return (
    <svg width={size} height={size} style={{ flex: 'none', overflow: 'visible' }}>
      {[0.25, 0.5, 0.75, 1].map((k) => (
        <polygon key={k} points={AXES.map((_, i) => at(i, k).join(',')).join(' ')} fill={k === 1 ? '#151a2b' : 'none'} stroke="#303c55" strokeWidth={1} />
      ))}
      {AXES.map((_, i) => {
        const [x, y] = at(i, 1);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#303c55" strokeWidth={1} />;
      })}
      {ref !== null && <polygon points={shape(ref)} fill="none" stroke={INK.k6} strokeWidth={1} strokeDasharray="3 2" />}
      <polygon points={shape(six)} fill="#82b0da55" stroke={INK.sky} strokeWidth={1.5} />
      {AXES.map((ax, i) => {
        const [x, y] = at(i, 1.36);
        return (
          <text key={ax.key} x={x} y={y} textAnchor="middle" dominantBaseline="middle" style={{ font: "16px/1 'Jersey 10', monospace", fill: INK.k8 }}>
            <tspan x={x} dy="-0.45em" fill={INK.gold}>
              {ax.label}
            </tspan>
            <tspan x={x} dy="0.95em">
              {ax.fmt(six[ax.key])}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}

export interface StatsSubject {
  name: string;
  level: number;
  weapon: string;
  look?: string;
  make: Make;
  six: StatSix;
  /** A line under the name (a unique's epithet, the skill…). */
  sub: string;
}

export function StatsPanel({ who, game, onClose }: { who: StatsSubject; game: Snapshot; onClose: () => void }): React.JSX.Element {
  const everyone = [...game.kit.map((m) => m.six), ...game.aspirants.map((x) => x.six)];
  const scale = Object.fromEntries(AXES.map((ax) => [ax.key, Math.max(...everyone.map((s) => s[ax.key]), who.six[ax.key])])) as unknown as StatSix;
  const avg =
    game.kit.length > 0
      ? (Object.fromEntries(AXES.map((ax) => [ax.key, game.kit.reduce((s, m) => s + m.six[ax.key], 0) / game.kit.length])) as unknown as StatSix)
      : null;
  return (
    <Frame title={who.name} onClose={onClose} width={300}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, width: 92 }}>
          <Portrait weapon={who.weapon} {...(who.look !== undefined ? { look: who.look } : {})} make={who.make} size={48} />
          <span style={{ color: INK.k8 }}>nivel {who.level}</span>
          {who.sub !== '' && <span style={{ color: INK.gold, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{who.sub}</span>}
          <span style={{ color: INK.k6 }} title="La línea discontinua es la media del grupo">
            ┄ media
          </span>
        </div>
        <Hexagon six={who.six} ref={avg} scale={scale} size={118} />
      </div>
    </Frame>
  );
}
