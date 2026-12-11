import { useEffect, useRef, useState } from 'react';
import { createStrip } from '@/game/Strip';
import { answer, goBack, useGame, type ItemLine, type Snapshot } from '@/game/session';
import { Actions, Details, EXPAND_ICON, HUD_CSS, INK, PLATE, Readings, RISK_TONE, SHRINK_ICON } from '@/ui/hud';
import type { Decision } from '@/sim/types';
import { ART_H, ART_W, COMPACT, FULL } from '@/game/layout';
import { isTauri } from '@/platform/tauri';
import biomesJson from '@/assets/backdrops/biomes.json';
import { REST_NAME, REST_PLACE, type Scene } from '@/data/biomes';
import { setCompactView, useCompactView } from '@/platform/viewMode';
import { RestSpot } from '@/ui/RestSpot';

// The two views of docs/DISENO.md §8, both drawn from the window's top-left (see game/layout.ts):
// - compact: the fight band, framed like the Ubuntu Dock; a click opens the full view;
// - full: a bar (floor, zone, "compact view") over the whole strip.

// The Ubuntu Dock's look, so the compact band reads as a piece of it.
const DOCK_BG = 'rgb(29, 29, 29)';
const DOCK_EDGE = 'rgba(255, 255, 255, 0.14)';
const DOCK_RADIUS = 10;
const FRAME = 4;
/** Compact: how the scene melts into the bar: wide toward the dock in the middle, short at the screen's ends,
 *  a touch at the top and bottom. */
const EDGE_Y = 'linear-gradient(to bottom, transparent 0, #000 5px, #000 calc(100% - 4px), transparent 100%)';
const FIGHT_FADE = `linear-gradient(to right, transparent 0, #000 90px, #000 calc(100% - 24px), transparent 100%), ${EDGE_Y}`;
/** With aspirants waiting the rest place shows whole, up to the dock (where they stand). */
const REST_FADE = `linear-gradient(to right, transparent 0, #000 24px, #000 calc(100% - 6px), transparent 100%), ${EDGE_Y}`;
const SIDE_FADE = `linear-gradient(to right, transparent 0, #000 24px, #000 calc(100% - 140px), transparent 100%), ${EDGE_Y}`;
/** Compact, left side: the same landscape as the fight (its layers, nearest on top), so the scene runs on behind
 *  the dock and comes out on the other side. Static: only the fight scrolls. */
const sceneUrls = import.meta.glob('./assets/backdrops/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const sceneUrl = (scene: Scene): string => Object.entries(sceneUrls).find(([path]) => path.endsWith(`/${scene}.png`))?.[1] ?? '';
const layerCount = (scene: Scene): number => (biomesJson.biomes as Record<Scene, { layers: unknown[] }>)[scene].layers.length;
function sideScene(scene: Scene, night: boolean): React.CSSProperties {
  return layered(
    Array.from({ length: layerCount(scene) }, (_, i) => [scene, i] as const),
    night,
  );
}
/** Compact, left side with aspirants waiting: the zone's rest place (data/biomes REST_PLACE). The town is the town's
 *  own backdrop; a village is the zone's sky and ground with the wetland's houses in between; a camp is the zone
 *  itself, with tents (drawn by ui/RestSpot). */
function restScene(scene: Scene, night: boolean): React.CSSProperties {
  const kind = REST_PLACE[scene];
  if (kind === 'pueblo' && scene !== 'humedal') {
    // sky and far away, the houses (humedal's layer 3), then this zone's ground and foreground
    return layered([[scene, 0], [scene, 1], [scene, 2], ['humedal', 3], [scene, 5], [scene, 6]], night);
  }
  return sideScene(scene, night);
}
/** Layers (backdrop, row), farthest first, as one stack of CSS backgrounds. */
function layered(parts: ReadonlyArray<readonly [Scene, number]>, night: boolean): React.CSSProperties {
  const top = [...parts].reverse();
  return {
    backgroundImage: top.map(([s]) => `url(${sceneUrl(s)})`).join(', '),
    backgroundPosition: top.map(([, i]) => `0 ${-(i * ART_H + COMPACT.firstRow)}px`).join(', '),
    backgroundSize: top.map(([s]) => `${ART_W}px ${ART_H * layerCount(s)}px`).join(', '),
    backgroundRepeat: 'repeat-x',
    imageRendering: 'pixelated',
    filter: night ? 'brightness(0.6) saturate(0.7) hue-rotate(200deg)' : undefined,
  };
}
/** The colour a waiting decision lights the band with. */
const CALL = '#f0b43c';

const KEYFRAMES = `
@keyframes stb-call { 0%, 100% { box-shadow: inset 0 0 0 2px ${CALL}; } 50% { box-shadow: inset 0 0 0 2px ${CALL}55; } }
`;

export function App(): React.JSX.Element {
  const compact = useCompactView();
  const game = useGame();
  const host = useRef<HTMLDivElement>(null);
  const [showMap, setShowMap] = useState(false);
  /** How wide the compact readings are: the rest spot starts just past them. */
  const [infoW, setInfoW] = useState(160);
  const restAt = 8 + Math.max(infoW, 120) + 4;
  const [showAspirants, setShowAspirants] = useState(false);
  const [showKit, setShowKit] = useState(false);
  const viewport = useViewportWidth();
  // Compact: the band spans the screen; each side keeps clear of the dock in the middle.
  const side = Math.max(COMPACT.minSide, Math.floor((viewport - COMPACT.dockSpan) / 2) - FRAME);
  const fightW = Math.min(COMPACT.width, side);
  const asking = game.decision !== null && game.message === null;
  /** Someone waits to join: the left side becomes the zone's rest place. */
  const resting = game.aspirants.length > 0;

  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    void createStrip().then((strip) => {
      if (cancelled || host.current === null) return strip.destroy();
      host.current.appendChild(strip.canvas);
      destroy = strip.destroy;
    });
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, []);

  const openMap = (): void => {
    setShowMap(true);
    setShowAspirants(false);
    setCompactView(false);
  };
  const openAspirants = (): void => {
    setShowAspirants(true);
    setShowMap(false);
    setCompactView(false);
  };

  const scale = compact ? 1 : FULL.scale;
  return (
    <div
      id="stb-root"
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        // In the desktop window only what is drawn takes clicks; in a browser the page is a normal page.
        pointerEvents: isTauri() ? 'none' : undefined,
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <style>{KEYFRAMES + HUD_CSS}</style>
      {!compact && (
        <div
          className="stb-hud"
          style={{
            ...PLATE,
            width: FULL.width,
            height: FULL.barHeight,
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            padding: '0 3px',
            boxSizing: 'border-box',
            pointerEvents: 'auto',
            position: 'relative',
            zIndex: 5,
          }}
        >
          {/* the readings take what room there is (and are cut short if it runs out); the keys always fit */}
          <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 9, overflow: 'hidden', whiteSpace: 'nowrap' }}>
            <Readings game={game} />
            {game.mods.map((m) => (
              <span key={m.label} title={`${m.label}: ${m.waves} oleadas más`} style={modChip}>
                {m.label} {m.waves}
              </span>
            ))}
            {game.monument.length > 0 && <span title={`Caídos (Monumento): ${game.monument.length}`} style={{ font: "20px/16px 'Jersey 10'", color: INK.k6 }}>✝{game.monument.length}</span>}
          </span>
          {game.travel !== null && <span style={travelChip}>→ {game.travel}</span>}
          <Actions
            game={game}
            onMap={() => {
              setShowMap(!showMap);
              setShowAspirants(false);
            }}
            onAspirants={() => {
              setShowAspirants(!showAspirants);
              setShowMap(false);
              setShowKit(false);
            }}
            onInventory={() => {
              setShowKit(!showKit);
              setShowMap(false);
              setShowAspirants(false);
            }}
            onView={isTauri() ? () => setCompactView(true) : undefined}
            viewIcon={SHRINK_ICON}
            viewTitle="Vista mínima"
            menu
          />
        </div>
      )}
      <div
        style={{
          position: 'relative',
          width: compact ? '100%' : FULL.width,
          height: compact ? COMPACT.height : ART_H * scale,
          overflow: 'hidden',
          borderRadius: compact ? DOCK_RADIUS : `0 0 ${DOCK_RADIUS}px ${DOCK_RADIUS}px`,
          background: compact ? DOCK_BG : undefined,
          pointerEvents: 'auto',
        }}
      >
        {/* The fight: the whole strip in the full view, a window on its middle at the band's right end when compact. */}
        <div
          style={
            compact
              ? {
                  position: 'absolute',
                  right: FRAME,
                  top: 0,
                  width: fightW,
                  height: COMPACT.height,
                  overflow: 'hidden',
                  // Fade the fight into the bar instead of a hard cut (left edge mostly, a touch top and bottom).
                  maskImage: FIGHT_FADE,
                  WebkitMaskImage: FIGHT_FADE,
                  maskComposite: 'intersect',
                  WebkitMaskComposite: 'source-in',
                }
              : { position: 'absolute', inset: 0 }
          }
        >
          <div
            ref={host}
            style={{
              position: 'absolute',
              left: compact ? -(COMPACT.firstCol + (COMPACT.width - fightW)) : 0,
              top: compact ? -COMPACT.firstRow : 0,
              width: ART_W,
              height: ART_H,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          />
          {compact && (
            <button
              type="button"
              aria-label="Abrir la vista completa"
              onClick={() => setCompactView(false)}
              style={{ position: 'absolute', inset: 0, background: 'transparent', border: 0, padding: 0, cursor: 'pointer' }}
            />
          )}
        </div>
        {!compact && game.message !== null && <div style={messageBox}>{game.message}</div>}
        {!compact && asking && game.decision !== null && <DecisionPanel decision={game.decision} />}
        {!compact && showMap && game.decision === null && game.message === null && <MapPanel game={game} onClose={() => setShowMap(false)} />}
        {!compact && showAspirants && game.decision === null && game.message === null && <AspirantsPanel game={game} onClose={() => setShowAspirants(false)} />}
        {!compact && showKit && game.decision === null && game.message === null && <InventoryPanel game={game} onClose={() => setShowKit(false)} />}
        {!compact && game.notice !== null && game.message === null && <div style={noticeBox}>{game.notice}</div>}
        {compact && (
          <>
            {/* The landscape on the left side too, dimmed under the text and fading into the bar. */}
            <div
              style={{
                ...(resting ? restScene(game.scene, game.night) : sideScene(game.scene, game.night)),
                position: 'absolute',
                left: FRAME,
                top: 0,
                width: side,
                height: COMPACT.height,
                opacity: resting ? 0.85 : 0.4,
                maskImage: resting ? REST_FADE : SIDE_FADE,
                WebkitMaskImage: resting ? REST_FADE : SIDE_FADE,
                maskComposite: 'intersect',
                WebkitMaskComposite: 'source-in',
                pointerEvents: 'none',
              }}
            />
            {/* The rest spot ("la ciudad"): the campfire and the aspirants, right after the readings, to the left. */}
            <div style={{ position: 'absolute', left: FRAME + restAt, top: 0, height: COMPACT.height }}>
              <RestSpot aspirants={game.aspirants} kind={REST_PLACE[game.scene]} onOpen={openAspirants} room={side - restAt - 4} />
            </div>
            <div
              style={{
                position: 'absolute',
                left: FRAME + 8,
                top: FRAME,
                bottom: FRAME,
                width: side - 12,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 3,
                color: '#e8e4f0',
                textShadow: '0 1px 2px #000, 0 0 4px #000',
                overflow: 'hidden',
              }}
            >
              {game.message !== null ? (
                <div style={{ fontSize: 12, fontWeight: 700 }}>{game.message}</div>
              ) : asking && game.decision !== null ? (
                <CompactDecision decision={game.decision} />
              ) : (
                <CompactInfo game={game} onMap={openMap} onAspirants={openAspirants} onWidth={setInfoW} />
              )}
            </div>
            <div style={{ ...dockFrame, borderRadius: DOCK_RADIUS, animation: asking ? 'stb-call 1.4s ease-in-out infinite' : undefined }} />
          </>
        )}
      </div>
    </div>
  );
}

/** Compact, left side, nothing to decide: how things stand (signs), then what the last answer did or the actions.
 *  Tells how wide its readings are (`onWidth`), so the rest spot starts right after them. */
function CompactInfo({ game, onMap, onAspirants, onWidth }: { game: Snapshot; onMap: () => void; onAspirants: () => void; onWidth: (w: number) => void }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const readings = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = readings.current;
    if (el === null) return;
    const tell = (): void => onWidth(Math.ceil(el.scrollWidth));
    tell();
    const ro = new ResizeObserver(tell);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onWidth]);
  return (
    <div className="stb-hud" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {open && (
        // the details, over the rest spot; a click anywhere on them closes them
        <div
          onClick={() => setOpen(false)}
          title="Cerrar"
          style={{ position: 'absolute', inset: 0, zIndex: 5, display: 'flex', alignItems: 'center', gap: 6, padding: '0 4px', background: 'rgba(20, 16, 28, 0.92)', boxShadow: `inset 0 0 0 1px ${INK.k5}`, cursor: 'pointer' }}
        >
          <Details game={game} />
          <span style={{ marginLeft: 'auto', font: "20px/16px 'Jersey 10'", color: INK.k6 }}>✕</span>
        </div>
      )}
      <div ref={readings} style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', height: 18, width: 'max-content' }}>
        <Readings game={game} potions={false} tight />
        {game.mods.map((m) => (
          <span key={m.label} title={`${m.label}: ${m.waves} oleadas más`} style={modChip}>
            {m.label} {m.waves}
          </span>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', overflow: 'hidden', height: 20 }}>
        {game.notice !== null ? (
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', font: "20px/16px 'Jersey 10'", color: INK.k9, textShadow: `1px 1px 0 ${INK.k0}` }} title={game.notice}>
            {game.notice}
          </span>
        ) : (
          <>
            <Actions game={game} onMap={onMap} onAspirants={onAspirants} onView={() => setCompactView(false)} viewIcon={EXPAND_ICON} viewTitle="Ampliar" small menu />
            <button type="button" className="stb-key small" title="Ver todos los datos del grupo, con su nombre" onClick={() => setOpen(true)} style={{ padding: '0 3px', fontSize: 16 }}>
              + datos
            </button>
            {game.travel !== null && <span style={travelChip}>→ {game.travel}</span>}
          </>
        )}
      </div>
    </div>
  );
}

/** Compact, left side, a decision is up: what it is (and its clock) over its buttons. */
function CompactDecision({ decision }: { decision: Decision }): React.JSX.Element {
  return (
    <>
      <div className="stb-hud" style={{ position: 'relative', font: "20px/16px 'Jersey 10', monospace", color: INK.goldHi, textShadow: `1px 1px 0 ${INK.k0}`, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingBottom: 3 }} title={decision.title}>
        {decision.title}
        <Clock decision={decision} />
      </div>
      <div className="stb-hud" style={{ display: 'flex', gap: 3, overflow: 'hidden' }}>
        <Choices decision={decision} small />
      </div>
    </>
  );
}

/** The window's width, kept current. */
function useViewportWidth(): number {
  const [w, setW] = useState(() => window.innerWidth);
  useEffect(() => {
    const on = (): void => setW(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return w;
}

/** The buttons of a decision; hover shows what each does. */
function Choices({ decision, small }: { decision: Decision; small: boolean }): React.JSX.Element {
  return (
    <>
      {decision.options.map((o) => (
        <button
          key={o.key}
          type="button"
          className={`stb-key${small ? ' small' : ''}`}
          title={`${o.label}: ${o.hint}${o.key === decision.auto ? ' (si no contestas, se elige esta)' : ''}`}
          onClick={() => answer(o.key)}
          style={{
            padding: small ? '0 3px' : '0 5px',
            maxWidth: small ? 150 : undefined,
            flexShrink: 1,
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            color: o.key === decision.auto ? INK.goldHi : INK.k9,
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.label}</span>
          {o.odds !== undefined && <span style={{ color: INK.k6 }}>{Math.round(o.odds * 100)}%</span>}
          {o.survive !== undefined && (
            <span style={{ color: o.survive >= 0.9 ? RISK_TONE.seguro : o.survive >= 0.6 ? RISK_TONE.medio : RISK_TONE.mortal }}>
              ⚔{Math.round(o.survive * 100)}%
            </span>
          )}
        </button>
      ))}
    </>
  );
}

/** How much of the decision's clock is left (0…1), or null when it has none. */
function clockShare(d: Decision): number | null {
  return d.timeLeft === null || d.timeTotal === null ? null : d.timeLeft / d.timeTotal;
}

function Clock({ decision }: { decision: Decision }): React.JSX.Element | null {
  const share = clockShare(decision);
  if (share === null) return null;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, background: 'rgba(255,255,255,0.1)' }}>
      <div style={{ width: `${share * 100}%`, height: '100%', background: CALL, transition: 'width 0.25s linear' }} />
    </div>
  );
}

/** Full view: a panel in the sky of the strip. */
function DecisionPanel({ decision }: { decision: Decision }): React.JSX.Element {
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 10, display: 'flex', justifyContent: 'center' }}>
      <div style={decisionPanel}>
        <div style={{ font: "24px/20px 'Jacquard 12', serif", color: INK.goldHi, textShadow: `1px 1px 0 ${INK.k0}`, marginBottom: 4, textAlign: 'center' }}>{decision.title}</div>
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
          <Choices decision={decision} small={false} />
        </div>
        <Clock decision={decision} />
      </div>
    </div>
  );
}

const travelChip: React.CSSProperties = {
  padding: '0 4px',
  background: '#212a40',
  boxShadow: 'inset 0 0 0 1px #3f68a6',
  color: '#b4d4ee',
  font: "20px/16px 'Jersey 10', monospace",
  whiteSpace: 'nowrap',
};

const KIND_LABEL: Record<string, string> = { chest: 'Cofre', ruins: 'Ruinas', cave: 'Cueva', dungeon: 'Mazmorra' };

/** Full view: the places found on this floor, each with a button to go back. */
function MapPanel({ game, onClose }: { game: Snapshot; onClose: () => void }): React.JSX.Element {
  const busy = game.travel !== null || game.mode !== 'active';
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 8, display: 'flex', justifyContent: 'center' }}>
      <div className="stb-hud" style={{ ...decisionPanel, maxHeight: 130, overflowY: 'auto', minWidth: 320 }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 4 }}>
          <span style={{ flex: 1, font: "24px/20px 'Jacquard 12', serif", color: INK.goldHi, textShadow: `1px 1px 0 ${INK.k0}` }}>Mapa del piso {game.floor}</span>
          <button type="button" className="stb-key small" onClick={onClose} aria-label="Cerrar" title="Cerrar">
            ✕
          </button>
        </div>
        {game.places.length === 0 && <div style={{ color: INK.k6 }}>Nada apuntado todavía.</div>}
        {game.places.map((p) => (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '1px 0' }}>
            <span style={{ flex: 1 }}>
              {p.name}
              <span style={{ color: INK.k6 }}>
                {' · '}
                {KIND_LABEL[p.kind] ?? p.kind}
                {p.kind === 'dungeon' && p.depth > 0 ? `, sala ${p.depth}` : ''}
                {p.visits > 0 ? `, ${p.visits} visita${p.visits > 1 ? 's' : ''}` : ''}
              </span>
            </span>
            <button
              type="button"
              className="stb-key small"
              disabled={busy}
              title={game.mode !== 'active' ? 'Solo en modo activo' : game.travel !== null ? 'Ya vais de camino a otro sitio' : 'Ir allí tras la oleada (pueden pasar cosas por el camino, y el sitio puede haber cambiado)'}
              onClick={() => {
                goBack(p.id);
                onClose();
              }}
              style={{ opacity: busy ? 0.5 : 1 }}
            >
              Volver
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

const WEAPON_LABEL: Record<string, string> = { sword: 'espada', shield: 'escudo', rapier: 'estoque', daggers: 'dagas', mace: 'maza' };

/** Full view: who is waiting at the rest spot (docs/DISENO.md §4b-bis): their story, what they ask, how far along it
 *  is and how much patience they have left. */
function AspirantsPanel({ game, onClose }: { game: Snapshot; onClose: () => void }): React.JSX.Element {
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 4, display: 'flex', justifyContent: 'center' }}>
      <div className="stb-hud" style={{ ...decisionPanel, maxHeight: 150, overflowY: 'auto', width: 560 }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 2 }}>
          <span style={{ flex: 1, font: "24px/20px 'Jacquard 12', serif", color: INK.goldHi, textShadow: `1px 1px 0 ${INK.k0}` }}>Aspirantes en {REST_NAME[REST_PLACE[game.scene]]}</span>
          <button type="button" className="stb-key small" onClick={onClose} aria-label="Cerrar" title="Cerrar">
            ✕
          </button>
        </div>
        {game.aspirants.length === 0 && <div style={{ color: INK.k6 }}>No espera nadie.</div>}
        {game.aspirants.map((x) => {
          const [done, need] = x.progress;
          const mins = Math.floor(x.patience / 60);
          const secs = String(x.patience % 60).padStart(2, '0');
          return (
            <div key={x.id} style={{ padding: '2px 0', borderTop: `1px solid ${INK.k5}` }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
                <span style={{ color: INK.goldHi }}>
                  {x.name}
                  {x.epithet !== null && <span style={{ color: INK.gold }}>, {x.epithet}</span>}
                </span>
                {x.epithet !== null && (
                  <span title="Personaje único: solo hay uno, siempre igual; si muere, no vuelve" style={{ padding: '0 3px', background: '#4f2b22', boxShadow: 'inset 0 0 0 1px #a96628', color: INK.goldHi }}>
                    único
                  </span>
                )}
                {x.fantasy && (
                  <span title="Arma de material de fantasía: rara, solo se encuentra en pisos altos" style={{ padding: '0 3px', background: '#241446', boxShadow: 'inset 0 0 0 1px #8556ad', color: '#cba2dd' }}>
                    ✦ fantasía
                  </span>
                )}
                <span style={{ color: INK.k6 }}>
                  {WEAPON_LABEL[x.weapon] ?? x.weapon} {x.makeName}
                  {x.lookName !== '' ? `, ${x.lookName}` : ''} · nivel {x.level} · {x.mood} · {x.skill}
                </span>
                <span style={{ flex: 1 }} />
                <span style={{ color: x.patienceShare < 0.25 ? RISK_TONE.alto : INK.k6 }} title="Paciencia: cuando se acaba, se marcha">
                  ⌛ {mins}:{secs}
                </span>
              </div>
              <div style={{ color: INK.k6 }}>{x.story}</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <span style={{ flex: 1 }}>«{x.request}»</span>
                <span style={{ color: x.met ? INK.good : INK.k9 }}>{x.met ? 'cumplido' : need > 1 ? `${done}/${need}` : 'pendiente'}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const SLOT_MARK: Record<string, string> = { arma: '⚔', armadura: '⛨', abalorio: '◈' };

/** One piece as a chip in its rarity's colour; a click shows it in full. */
function ItemChip({ it, on, onPick }: { it: ItemLine; on: boolean; onPick: () => void }): React.JSX.Element {
  const worn = it.durability / Math.max(1, it.maxDurability);
  return (
    <button
      type="button"
      onClick={onPick}
      title={`${it.name} (${it.rarity})`}
      style={{
        all: 'unset',
        cursor: 'pointer',
        display: 'inline-flex',
        gap: 3,
        alignItems: 'baseline',
        padding: '0 4px',
        maxWidth: 140,
        overflow: 'hidden',
        whiteSpace: 'nowrap',
        textOverflow: 'ellipsis',
        color: it.colour,
        background: on ? '#3a2a40' : '#1f1a24',
        boxShadow: `inset 0 0 0 1px ${on ? it.colour : '#3c3446'}`,
      }}
    >
      <span>{SLOT_MARK[it.slot]}</span>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.name}</span>
      <span style={{ color: worn <= 0 ? RISK_TONE.alto : worn < 0.3 ? RISK_TONE.medio : INK.k6 }}>{Math.round(worn * 100)}%</span>
    </button>
  );
}

function ItemDetail({ it }: { it: ItemLine }): React.JSX.Element {
  return (
    <div style={{ padding: '2px 4px', marginTop: 2, background: '#1f1a24', boxShadow: `inset 0 0 0 1px ${it.colour}` }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <span style={{ color: it.colour }}>{it.name}</span>
        <span style={{ color: INK.k6 }}>
          {it.rarity} · poder {it.power} · durabilidad {it.durability}/{it.maxDurability}
          {it.makeName !== null ? ` · ${it.makeName}` : ''}
        </span>
        <span style={{ flex: 1 }} />
        <span style={{ color: INK.gold }} title="Lo que paga la tienda ahora">vale {it.sell} oro</span>
      </div>
      {it.traits.length === 0 ? <div style={{ color: INK.k6 }}>Sin bonificaciones.</div> : it.traits.map((t) => <div key={t}>{t}</div>)}
    </div>
  );
}

function InventoryPanel({ game, onClose }: { game: Snapshot; onClose: () => void }): React.JSX.Element {
  const [pick, setPick] = useState<string | null>(null);
  const all = [...game.kit.flatMap((m) => m.items), ...game.bag];
  const picked = all.find((it) => it.id === pick) ?? null;
  const toggle = (id: string): void => setPick(pick === id ? null : id);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 4, display: 'flex', justifyContent: 'center' }}>
      <div className="stb-hud" style={{ ...decisionPanel, maxHeight: 150, overflowY: 'auto', width: 'min(700px, 100%)' }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 2 }}>
          <span style={{ flex: 1, font: "24px/20px 'Jacquard 12', serif", color: INK.goldHi, textShadow: `1px 1px 0 ${INK.k0}` }}>Inventario</span>
          <button type="button" className="stb-key small" onClick={onClose} aria-label="Cerrar" title="Cerrar">
            ✕
          </button>
        </div>
        {picked !== null && <ItemDetail it={picked} />}
        {game.kit.map((m) => (
          <div key={m.id} style={{ display: 'flex', gap: 6, alignItems: 'baseline', padding: '1px 0', borderTop: `1px solid ${INK.k5}`, whiteSpace: 'nowrap' }}>
            <span style={{ width: 80, color: INK.goldHi, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={m.unique ? 'Personaje único: conserva su arma' : undefined}>
              {m.name} <span style={{ color: INK.k6 }}>{m.level}</span>
            </span>
            <span style={{ width: 170, flex: 'none', color: INK.k6, whiteSpace: 'nowrap' }} title="Ataque · defensa · vida · crítico · esquiva">
              ⚔{m.atk} ⛨{m.def} ❤{m.maxHp} ✦{m.crit}% ↷{m.dodge}%
            </span>
            <span style={{ display: 'flex', gap: 4, flex: 1, minWidth: 0 }}>
              {m.items.map((it) => (
                <ItemChip key={it.id} it={it} on={pick === it.id} onPick={() => toggle(it.id)} />
              ))}
            </span>
          </div>
        ))}
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'baseline', padding: '2px 0', borderTop: `1px solid ${INK.k5}` }}>
          <span style={{ color: INK.goldHi }}>Bolsa</span>
          <span style={{ color: INK.k6 }}>
            🍖{Math.floor(game.survival.food)} · 🧪{game.potions} · {game.survival.bag}/{game.survival.bagMax} huecos
          </span>
          {game.bag.map((it) => (
            <ItemChip key={it.id} it={it} on={pick === it.id} onPick={() => toggle(it.id)} />
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '2px 0', borderTop: `1px solid ${INK.k5}` }} title="Precio de cada cosa frente al normal: comprar mucho lo sube, vender mucho lo baja">
          <span style={{ color: INK.goldHi }}>Mercado</span>
          {game.market.map((m) => {
            const pct = Math.round((m.index - 1) * 100);
            return (
              <span key={m.good} style={{ color: pct > 5 ? RISK_TONE.alto : pct < -5 ? INK.good : INK.k6 }}>
                {m.good} {pct > 0 ? '▲' : pct < 0 ? '▼' : '='}
                {pct !== 0 ? `${Math.abs(pct)}%` : ''}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const modChip: React.CSSProperties = {
  padding: '0 4px',
  background: '#4f2b22',
  boxShadow: `inset 0 0 0 1px #a96628`,
  color: '#f8dc84',
  font: "20px/16px 'Jersey 10', monospace",
  whiteSpace: 'nowrap',
};

const decisionPanel: React.CSSProperties = {
  ...PLATE,
  position: 'relative',
  padding: '2px 6px 5px',
  color: INK.k9,
  font: "20px/16px 'Jersey 10', monospace",
  overflow: 'hidden',
};

const noticeBox: React.CSSProperties = {
  ...PLATE,
  position: 'absolute',
  left: '50%',
  top: 8,
  transform: 'translateX(-50%)',
  padding: '0 6px',
  color: INK.k9,
  font: "20px/16px 'Jersey 10', monospace",
  textShadow: `1px 1px 0 ${INK.k0}`,
  whiteSpace: 'nowrap',
  pointerEvents: 'none',
};

const dockFrame: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  boxSizing: 'border-box',
  border: `1px solid ${DOCK_EDGE}`,
  boxShadow: `inset 0 0 0 ${FRAME}px ${DOCK_BG}`,
  pointerEvents: 'none',
};

const messageBox: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'rgba(10, 8, 16, 0.6)',
  color: '#f4ecd8',
  fontSize: 13,
  fontWeight: 700,
  textShadow: '0 1px 0 #000',
  pointerEvents: 'none',
};
