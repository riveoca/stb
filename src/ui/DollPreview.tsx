import { useEffect, useState } from 'react';
import figsJson from '@/assets/figs/figs.json';
import { DOLL_FIG, dollKey, dollUrl, type DollLook } from '@/game/doll';
import { INK } from './hud';

// The character being made, moving: at twice its size, idling; a click goes on to its next animation (so the pieces
// can be seen in all of them). A layered one (game/doll) says so while any of its layers is a stand-in.

interface Fig {
  w: number;
  h: number;
  cols: number;
  root: number;
  anims: Record<string, { row: number; n: number; ms: number[] }>;
}
const FIGS = figsJson as unknown as Record<string, Fig>;
const sheetUrls = import.meta.glob('../assets/figs/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const ANIMS = ['idle', 'run', 'attack', 'hurt', 'death'] as const;
const SAID: Record<(typeof ANIMS)[number], string> = { idle: 'en reposo', run: 'corriendo', attack: 'atacando', hurt: 'recibiendo un golpe', death: 'cayendo' };
const SCALE = 2;
/** The window on the frame, in its own pixels: from the hair down to the ground, `W` wide around where it stands. */
const W = 60;
const TOP = 15;
const H = 52;

export function DollPreview({ sprite, layered, provisional }: { sprite: string; layered: DollLook | null; provisional: boolean }): React.JSX.Element {
  const [anim, setAnim] = useState<(typeof ANIMS)[number]>('idle');
  const [frame, setFrame] = useState(0);
  /** The layered sheet, once put together; the last one stays up meanwhile. */
  const [sheet, setSheet] = useState<string | null>(null);
  const key = layered !== null ? dollKey(layered) : '';
  useEffect(() => {
    if (layered === null) return;
    let live = true;
    dollUrl(layered).then(
      (u) => live && setSheet(u),
      () => live && setSheet(null),
    );
    return () => {
      live = false;
    };
  }, [key]);

  const fig: Fig | undefined = layered !== null ? DOLL_FIG : FIGS[sprite];
  const url = layered !== null ? sheet : (sheetUrls[`../assets/figs/${sprite}.png`] ?? null);
  const a = fig?.anims[anim];
  const at = a === undefined ? 0 : frame % a.n;
  useEffect(() => {
    if (a === undefined) return;
    const t = setTimeout(() => setFrame((f) => f + 1), a.ms[at] ?? 100);
    return () => clearTimeout(t);
  }, [a, at, frame]);

  return (
    <>
      <button
        type="button"
        title={`Así se ve ${SAID[anim]}. Pulsa para ver otra animación.`}
        data-anim={anim}
        onClick={() => {
          setAnim(ANIMS[(ANIMS.indexOf(anim) + 1) % ANIMS.length] ?? 'idle');
          setFrame(0);
        }}
        style={{ all: 'unset', cursor: 'pointer', position: 'relative', width: W * SCALE, height: H * SCALE, overflow: 'hidden', background: '#1c1830', boxShadow: `inset 0 0 0 1px ${INK.k5}` }}
      >
        {fig !== undefined && a !== undefined && url !== null && (
          <span
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `url(${url})`,
              backgroundSize: `${fig.w * fig.cols * SCALE}px auto`,
              backgroundPosition: `${-(at * fig.w + fig.root - W / 2 + 6) * SCALE}px ${-(a.row * fig.h + TOP) * SCALE}px`,
              backgroundRepeat: 'no-repeat',
              imageRendering: 'pixelated',
            }}
          />
        )}
      </button>
      {provisional && (
        <span title="Dibujos de prueba: los definitivos están por hacer (docs/SPRITES.md)" style={{ color: INK.gold, lineHeight: '14px' }}>
          provisional
        </span>
      )}
    </>
  );
}
