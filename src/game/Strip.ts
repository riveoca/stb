import { Application, Assets, ColorMatrixFilter, Container, Graphics, Rectangle, Sprite, Texture, TilingSprite } from 'pixi.js';
import { ART_H, ART_W, GROUND_Y } from './layout';
import { Session, useGame } from './session';
import { isCompactView } from '@/platform/viewMode';
import { ALL_FOES } from '@/data/biomes';
import type { WeaponKind } from '@/data/weapons';
import { makeOf, type Make } from '@/data/materials';
import { lookCanvas, preloadLooks } from './looks';
import { DOLL_FIG, dollCanvas, dollKey, dollLookOf } from './doll';
import { statsOf } from '@/sim/stats';
import { requestMet } from '@/sim/aspirants';
import type { Adventurer, SimEvent } from '@/sim/types';
import figsJson from '@/assets/figs/figs.json';
import biomesJson from '@/assets/backdrops/biomes.json';
import type { Scene } from '@/data/biomes';
import { propFor, type Prop, type Shape } from './props';

// The battle strip: draws what the simulation (game/session → src/sim) says. It never decides anything — it plays
// animations for the events a step returns and places everyone by their state. Temporary art: CREDITOS.md.

const sceneUrls = import.meta.glob('../assets/backdrops/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const SCENES = biomesJson.biomes as Record<Scene, { layers: { name: string; factor: number; drift: boolean }[] }>;
/** Night: everything a cold, dark blue. */
const NIGHT_TINT = 0x5c6aa8;
const propUrls = import.meta.glob('../assets/props/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** Where an encounter's prop stands (art px), and how long it stays once the encounter is over. */
const PROP_X = 330;
const PROP_LINGER_MS = 3000;
const figUrls = import.meta.glob('../assets/figs/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

interface AnimDef {
  row: number;
  n: number;
  ms: number[];
  loop: boolean;
}
interface FigDef {
  w: number;
  h: number;
  cols: number;
  root: number;
  ground: number;
  anims: Record<string, AnimDef>;
  /** How far the figure reaches left and right of its root while standing (heroes; tools/pixel/sheet.add_spans). */
  span?: number[];
}
const FIGS = figsJson as Record<string, FigDef>;

/** How far an adventurer reaches to each side while standing: by their sheet, or by what a layered one holds. */
function spanOf(a: Adventurer): number[] {
  return (a.doll !== undefined ? DOLL_FIG.spans[a.weapon] : FIGS[spriteOf(a)]?.span) ?? SPAN_DEFAULT;
}

/** The sheet an adventurer is drawn with: their own look (a generic's variant, a unique's drawing), else their
 *  weapon's base look. */
export function spriteOf(a: { weapon: WeaponKind; look?: string }): string {
  return a.look !== undefined && FIGS[a.look] !== undefined ? a.look : HERO_LOOK[a.weapon].sprite;
}

/** Looks per weapon (the base of each, data/heroes LOOKS has the variants): STB's heroes, from PixelLab (tools/pixel/pixellab_import.py) or from the sprite pack, animated piece by piece (tools/pixel/pack_heroes.py). */
export const HERO_LOOK: Record<WeaponKind, { sprite: string; tint: number }> = {
  shield: { sprite: 'hero_shield', tint: 0xffffff },
  sword: { sprite: 'hero_sword', tint: 0xffffff },
  rapier: { sprite: 'hero_rapier', tint: 0xffffff },
  daggers: { sprite: 'hero_daggers', tint: 0xffffff }, // the PixelLab hunter (hero_cazador) is a unique's, data/heroes
  mace: { sprite: 'hero_mace', tint: 0xffffff },
};

/** Where the party stands: the front row's first hero here, nearest the foes, and everyone else in one line behind
 *  (front row, then back row), each spaced by how wide it and its neighbour are, so nobody overlaps. In art px. */
const PARTY_X = 268;
const PARTY_GAP = 1;
const SPAN_DEFAULT: [number, number] = [20, 20];
/** Where foes line up, in art px. */
const FOE_X = [318, 352, 386];
/** Full view: the rest spot is in the strip, on the left, so the fight moves right by this much. In the compact
 *  view the rest spot is drawn on the bar's left side instead (ui/RestSpot) and the fight keeps its place. */
const REST_ROOM = 128;
const room = (): number => (isCompactView() ? 0 : REST_ROOM);
/** The rest spot on the left (docs/DISENO.md §4b-bis): the tent, the campfire, and where the aspirants stand. */
const REST = { tent: 62, fire: 96, aspirants: [128, 162, 196] } as const;
/** Patience bars over the aspirants: running out (amber), request met (green). */
const PATIENCE_COLOR = 0xe0a040;
const MET_COLOR = 0x6ad16a;
const FOE_ENTRY = 160; // px a new foe walks in from
const SCROLL_SPEED = 0.05; // art px per ms while the party walks between waves

class FigView {
  readonly sprite: Sprite;
  private frames = new Map<string, Texture[]>();
  private anim = 'idle';
  private frame = 0;
  private t = 0;
  private after: string | null = null;
  done = false;

  constructor(
    private readonly def: FigDef,
    sheet: Texture,
    tint = 0xffffff,
  ) {
    for (const [name, a] of Object.entries(def.anims)) {
      const list: Texture[] = [];
      for (let i = 0; i < a.n; i++) {
        list.push(new Texture({ source: sheet.source, frame: new Rectangle(i * def.w, a.row * def.h, def.w, def.h) }));
      }
      this.frames.set(name, list);
    }
    this.sprite = new Sprite(this.frames.get('idle')?.[0] ?? Texture.EMPTY);
    this.sprite.anchor.set(def.root / def.w, def.ground / def.h);
    this.sprite.tint = tint;
  }

  /** Play `name`; a one-shot animation goes back to `then` (or stays on its last frame when `then` is null). */
  play(name: string, then: string | null = 'idle'): void {
    if (!this.def.anims[name] || this.anim === 'death') return;
    this.anim = name;
    this.frame = 0;
    this.t = 0;
    this.after = then;
    this.done = false;
    this.show();
  }

  loop(name: string): void {
    if (this.anim !== name && this.def.anims[this.anim]?.loop !== false) this.play(name);
  }

  update(dt: number): void {
    const a = this.def.anims[this.anim];
    if (a === undefined || this.done) return;
    this.t += dt;
    while (this.t >= (a.ms[this.frame] ?? 100)) {
      this.t -= a.ms[this.frame] ?? 100;
      this.frame += 1;
      if (this.frame >= a.n) {
        if (a.loop) this.frame = 0;
        else if (this.after !== null) return this.play(this.after);
        else {
          this.frame = a.n - 1;
          this.done = true;
          break;
        }
      }
    }
    this.show();
  }

  private show(): void {
    const tex = this.frames.get(this.anim)?.[this.frame];
    if (tex !== undefined) this.sprite.texture = tex;
  }
}

export interface StripHandle {
  canvas: HTMLCanvasElement;
  destroy(): void;
}

export async function createStrip(): Promise<StripHandle> {
  const app = new Application();
  await app.init({ width: ART_W, height: ART_H, backgroundAlpha: 0, antialias: false, resolution: 1 });
  app.canvas.style.imageRendering = 'pixelated';
  app.canvas.style.display = 'block';

  // WebKitGTK (Tauri on Linux) fails to decode some images through createImageBitmap / workers and they come out
  // blank: load them the plain way.
  Assets.setPreferences({ preferCreateImageBitmap: false, preferWorkers: false });
  const sheets = new Map<string, Texture>();
  await Promise.all(
    Object.entries(figUrls).map(async ([path, url]) => {
      const tex = await Assets.load<Texture>(url);
      tex.source.scaleMode = 'nearest';
      sheets.set(path.replace(/^.*\/(.+)\.png$/, '$1'), tex);
    }),
  );
  await preloadLooks();
  /** Sheets with a weapon in other materials (game/looks), one texture per make. */
  const looked = new Map<string, Texture>();
  const props = new Map<string, Texture>();
  await Promise.all(
    Object.entries(propUrls).map(async ([path, url]) => {
      const tex = await Assets.load<Texture>(url);
      tex.source.scaleMode = 'nearest';
      props.set(path.replace(/^.*\/(.+)\.png$/, '$1'), tex);
    }),
  );
  // Backdrops, one per scene (data/biomes): the layers are stacked in one image, each ART_H tall; nearer layers
  // scroll faster. The same seven sprites show whichever scene the party is in; night tints them.
  const sceneLayers = new Map<Scene, Texture[]>();
  await Promise.all(
    (Object.keys(SCENES) as Scene[]).map(async (scene) => {
      const url = Object.entries(sceneUrls).find(([path]) => path.endsWith(`/${scene}.png`))?.[1];
      if (url === undefined) return;
      const sheet = await Assets.load<Texture>(url);
      sheet.source.scaleMode = 'nearest';
      sceneLayers.set(
        scene,
        SCENES[scene].layers.map((_, i) => new Texture({ source: sheet.source, frame: new Rectangle(0, i * ART_H, ART_W, ART_H) })),
      );
    }),
  );
  const layers = SCENES.pradera.layers.map(() => {
    const tile = new TilingSprite({ texture: Texture.EMPTY, width: ART_W, height: ART_H });
    app.stage.addChild(tile);
    return { tile, factor: 0, drift: false };
  });
  let shown = '';
  const showScene = (scene: Scene, night: boolean): void => {
    if (shown === `${scene}/${night}`) return;
    shown = `${scene}/${night}`;
    const tex = sceneLayers.get(scene) ?? sceneLayers.get('pradera');
    SCENES[scene].layers.forEach((l, i) => {
      const layer = layers[i];
      if (layer === undefined) return;
      layer.tile.texture = tex?.[i] ?? Texture.EMPTY;
      layer.factor = l.factor;
      layer.drift = l.drift;
      layer.tile.tint = night ? NIGHT_TINT : 0xffffff;
    });
  };

  const world = new Container();
  const propLayer = new Container();
  const shapes = new Graphics();
  propLayer.addChild(shapes);
  world.addChild(propLayer);
  const bars = new Graphics();
  app.stage.addChild(world, bars);

  const session = new Session(Date.now());
  const heroes = new Map<string, FigView>();
  const foes = new Map<number, { view: FigView; entry: number }>();
  const foeSprite = new Map(ALL_FOES.map((f) => [f.key, f.sprite]));

  const makeFig = (sprite: string, tint?: number): FigView | null => {
    const def = FIGS[sprite];
    const sheet = sheets.get(sprite);
    return def && sheet ? new FigView(def, sheet, tint) : null;
  };
  /** A hero drawn with their weapon in its own materials (as drawn when it needs no repainting). */
  const heroFig = (sprite: string, weapon: WeaponKind, make: Make, tint?: number): FigView | null => {
    const canvas = lookCanvas(sprite, weapon, make);
    const def = FIGS[sprite];
    if (canvas === null || def === undefined) return makeFig(sprite, tint);
    const key = `${sprite}|${make.blade}|${make.hilt}|${make.charm ?? ''}`;
    let tex = looked.get(key);
    if (tex === undefined) {
      tex = Texture.from(canvas);
      tex.source.scaleMode = 'nearest';
      looked.set(key, tex);
    }
    return new FigView(def, tex, tint);
  };

  /** A layered character (game/doll), or null while its layers are being put together: it steps in once they are. */
  const dolls = new Map<string, Texture | 'loading' | 'failed'>();
  let destroyed = false;
  const partyFig = (a: Adventurer): FigView | null => {
    const make = makeOf(a.weapon, a.gear);
    const layered = dollLookOf(a, make);
    if (layered !== null) {
      const key = dollKey(layered);
      const tex = dolls.get(key);
      if (tex instanceof Texture) return new FigView(DOLL_FIG, tex);
      if (tex === undefined) {
        dolls.set(key, 'loading');
        dollCanvas(layered).then(
          (canvas) => {
            if (destroyed) return;
            const ready = Texture.from(canvas);
            ready.source.scaleMode = 'nearest';
            dolls.set(key, ready);
            syncParty();
          },
          () => {
            if (destroyed) return;
            dolls.set(key, 'failed');
            syncParty();
          },
        );
      }
      // without its layers, better drawn as its weapon's hero than not at all
      if (tex !== 'failed') return null;
    }
    return heroFig(spriteOf(a), a.weapon, make, HERO_LOOK[a.weapon].tint);
  };

  /** Keep one view per adventurer in the party: new recruits appear, those who left go. */
  const syncParty = (): void => {
    const ids = new Set(session.battle.party.map((a) => a.id));
    for (const [id, v] of heroes) {
      if (ids.has(id)) continue;
      v.sprite.destroy();
      heroes.delete(id);
    }
    for (const a of session.battle.party) {
      if (heroes.has(a.id)) continue;
      const v = partyFig(a);
      if (v === null) continue;
      heroes.set(a.id, v);
      world.addChild(v.sprite);
    }
  };

  // The rest spot: a tent and a campfire on the left, where aspirants wait to join (sim/aspirants).
  const rest = new Container();
  world.addChildAt(rest, 0);
  const tent = new Sprite(props.get('tent') ?? Texture.EMPTY);
  tent.anchor.set(0.5, 1);
  tent.position.set(REST.tent, GROUND_Y + 1);
  rest.addChild(tent);
  const fire = makeFig('prop_campfire');
  if (fire !== null) {
    fire.sprite.position.set(REST.fire, GROUND_Y);
    fire.loop('idle');
    rest.addChild(fire.sprite);
  }
  /** One view per aspirant, in their own colours (they stand apart, by the fire). */
  const waiting = new Map<string, FigView>();
  const syncAspirants = (): void => {
    const ids = new Set(session.battle.aspirants.map((x) => x.id));
    for (const [id, v] of waiting) {
      if (ids.has(id)) continue;
      v.sprite.destroy();
      waiting.delete(id);
    }
    for (const x of session.battle.aspirants) {
      if (waiting.has(x.id)) continue;
      const v = heroFig(spriteOf(x), x.weapon, makeOf(x.weapon, x.make ?? {}));
      if (v === null) continue;
      // waiting, not fighting: a little greyer, so they read as idle
      const grey = new ColorMatrixFilter();
      grey.saturate(-0.45, false);
      v.sprite.filters = [grey];
      waiting.set(x.id, v);
      rest.addChild(v.sprite);
    }
  };

  const resetParty = (): void => {
    for (const v of heroes.values()) v.sprite.destroy();
    heroes.clear();
    for (const f of foes.values()) f.view.sprite.destroy();
    foes.clear();
    syncParty();
  };
  resetParty();

  const onEvent = (e: SimEvent): void => {
    switch (e.type) {
      case 'wave':
        for (const id of e.foes) {
          const foe = session.battle.foes.find((f) => f.id === id);
          const v = foe ? makeFig(foeSprite.get(foe.kind) ?? 'boar') : null;
          if (v === null) continue;
          if (foe?.elite) {
            // Rare foes: bigger and golden.
            v.sprite.tint = 0xffd27a;
            v.sprite.scale.set(1.25);
          }
          v.loop('run');
          foes.set(id, { view: v, entry: FOE_ENTRY });
          world.addChild(v.sprite);
        }
        break;
      case 'hit': {
        const from = typeof e.from === 'string' ? heroes.get(e.from) : foes.get(e.from)?.view;
        const to = typeof e.to === 'string' ? heroes.get(e.to) : foes.get(e.to)?.view;
        from?.play('attack');
        to?.play('hurt');
        break;
      }
      case 'foeDown':
        foes.get(e.foe)?.view.play('death', null);
        break;
      case 'death':
        heroes.get(e.who)?.play('death', null);
        break;
    }
  };

  // The encounter's prop: what the party has come across (docs: game/props.ts).
  let prop: { key: string; def: Prop; x: number; linger: number; fig: FigView | null; image: Sprite | null } | null = null;
  const clearProp = (): void => {
    prop?.fig?.sprite.destroy();
    prop?.image?.destroy();
    shapes.clear();
    prop = null;
  };
  const showProp = (key: string, def: Prop): void => {
    clearProp();
    let fig: FigView | null = null;
    let image: Sprite | null = null;
    if ('fig' in def) {
      fig = makeFig(def.fig, def.tint);
      if (fig !== null) {
        // Hero and townsfolk sheets face right; turn them to face the party. Monster sheets already do.
        const hero = /^(knight|ranger|priest|hero_|npc_)/.test(def.fig);
        fig.sprite.scale.set((hero ? -1 : 1) * (def.scale ?? 1), def.scale ?? 1);
        fig.play(def.run ? 'run' : (def.anim ?? 'idle'), FIGS[def.fig]?.anims.idle ? 'idle' : null);
        if (def.run) fig.loop('run');
        propLayer.addChild(fig.sprite);
      }
    } else if ('image' in def) {
      image = new Sprite(props.get(def.image) ?? Texture.EMPTY);
      image.anchor.set(0.5, 1);
      propLayer.addChild(image);
    }
    prop = { key, def, x: PROP_X + room(), linger: PROP_LINGER_MS, fig, image };
  };

  let scroll = 0;
  app.ticker.add((ticker) => {
    const dt = ticker.deltaMS;
    const { events, fresh } = session.update(dt);
    const { scene, night } = useGame.getState();
    showScene(scene, night);
    world.tint = night ? 0xb4bce6 : 0xffffff;
    if (fresh) resetParty();
    if (events.some((e) => e.type === 'joined' || e.type === 'left')) syncParty();
    syncAspirants();
    events.forEach(onEvent);

    const b = session.battle;
    const walking = b.outcome === 'fighting' && b.foes.length === 0 && foes.size === 0;
    if (walking) scroll += dt * SCROLL_SPEED;

    // What the party has come across stays in front of it while the encounter is open, then is left behind.
    const d = b.decision;
    const wanted = d !== null ? propFor(d, b) : null;
    if (d !== null && wanted !== null) {
      const key = `${d.encounter ?? ''}/${String(d.vars?.place ?? '')}`;
      if (prop?.key !== key) showProp(key, wanted);
      if (prop !== null) prop.linger = PROP_LINGER_MS;
    } else if (prop !== null) {
      prop.linger -= dt;
      if (walking) prop.x -= dt * SCROLL_SPEED;
      if (prop.linger <= 0) clearProp();
    }
    if (prop !== null) {
      const opened = events.some((e) => e.type === 'outcome' && e.ok === true);
      if (opened && 'image' in prop.def && prop.def.opened !== undefined && prop.image !== null) {
        prop.image.texture = props.get(prop.def.opened) ?? prop.image.texture;
      }
      const fade = Math.min(1, prop.linger / 600);
      propLayer.alpha = fade;
      if ('fig' in prop.def && prop.def.run && prop.fig !== null && d === null) prop.x += dt * 0.08;
      prop.fig?.sprite.position.set(Math.round(prop.x), GROUND_Y);
      prop.fig?.update(dt);
      prop.image?.position.set(Math.round(prop.x), GROUND_Y + 1);
      shapes.clear();
      if ('shape' in prop.def) drawShape(shapes, prop.def.shape, Math.round(prop.x), GROUND_Y, b.t + scroll);
    }
    for (const l of layers) l.tile.tilePosition.x = -Math.round(scroll * l.factor + (l.drift ? scroll * 0.02 + b.t * 0.002 : 0));

    // The party in one line: front row nearest the foes, back row behind, spaced by their widths.
    let x = PARTY_X + room();
    let leftOfPrev: number | null = null;
    for (const a of [...b.party.filter((p) => p.row === 'front'), ...b.party.filter((p) => p.row !== 'front')]) {
      const v = heroes.get(a.id);
      if (v === undefined) continue;
      const [left = 20, right = 20] = spanOf(a);
      if (leftOfPrev !== null) x -= leftOfPrev + right + PARTY_GAP;
      leftOfPrev = left;
      v.sprite.position.set(x, GROUND_Y);
      if (a.alive) v.loop(walking ? 'run' : 'idle');
      v.update(dt);
    }
    // The rest spot: the campfire burns, the aspirants wait in their places (in the strip only in the full view).
    rest.visible = room() > 0;
    fire?.update(dt);
    session.battle.aspirants.forEach((x, i) => {
      const v = waiting.get(x.id);
      if (v === undefined) return;
      // the full view has room for three; the rest are in the panel (and in the compact bar's rest spot)
      v.sprite.visible = i < REST.aspirants.length;
      v.sprite.position.set(REST.aspirants[i] ?? REST.aspirants[0], GROUND_Y);
      v.loop('idle');
      v.update(dt);
    });
    // Foes: walk in, then hold their slot; the dead play out their fall and are removed.
    let slot = 0;
    for (const [id, f] of foes) {
      const alive = b.foes.some((x) => x.id === id);
      if (alive) {
        f.entry = Math.max(0, f.entry - dt * 0.25);
        if (f.entry === 0) f.view.loop('idle');
        f.view.sprite.position.set((FOE_X[slot++] ?? 400) + room() + Math.round(f.entry), GROUND_Y);
      } else if (f.view.done) {
        f.view.sprite.destroy();
        foes.delete(id);
        continue;
      }
      f.view.update(dt);
    }

    // Life bars over everyone still standing.
    bars.clear();
    for (const a of b.party) {
      const v = heroes.get(a.id);
      if (v && a.alive) lifeBar(bars, v.sprite.x, a.hp / statsOf(a).maxHp, a.isPlayer ? 0xffd75e : 0x6ad16a);
    }
    for (const x of b.aspirants) {
      const v = waiting.get(x.id);
      if (v === undefined || !rest.visible) continue;
      const met = requestMet(b, x);
      lifeBar(bars, v.sprite.x, met ? 1 : x.patience / Math.max(1, x.patienceTotal), met ? MET_COLOR : PATIENCE_COLOR);
    }
    for (const f of b.foes) {
      const v = foes.get(f.id);
      if (v) lifeBar(bars, v.view.sprite.x, f.hp / f.maxHp, 0xe0524a);
    }
  });

  return {
    canvas: app.canvas,
    destroy: () => {
      destroyed = true;
      session.dispose();
      app.destroy(true, { children: true });
    },
  };
}

/** Little scenery drawn with rectangles, standing on the ground at x (art px). `t` drives flicker and floating. */
function drawShape(g: Graphics, shape: Shape, x: number, y: number, t: number): void {
  const flick = Math.floor(t / 120) % 3;
  switch (shape) {
    case 'fire':
      g.rect(x - 8, y - 3, 16, 3).fill(0x5a3a22);
      g.rect(x - 6, y - 5, 12, 2).fill(0x7a5030);
      g.rect(x - 5, y - 11 + flick, 10, 6 - flick).fill(0xe8602a);
      g.rect(x - 3, y - 15 + flick, 6, 6).fill(0xf6a33a);
      g.rect(x - 1, y - 18 + flick * 2, 3, 5).fill(0xffe48a);
      break;
    case 'sign':
      g.rect(x - 1, y - 26, 3, 26).fill(0x6b4a2c);
      g.rect(x - 12, y - 26, 24, 9).fill(0x9a6c3c);
      g.rect(x - 10, y - 23, 20, 1).fill(0x5a3a22);
      g.rect(x - 10, y - 20, 14, 1).fill(0x5a3a22);
      break;
    case 'altar':
      g.rect(x - 10, y - 12, 20, 12).fill(0x8a8a96);
      g.rect(x - 12, y - 14, 24, 3).fill(0xa8a8b4);
      g.rect(x - 2, y - 20 + flick, 4, 4).fill(0xbfe8ff);
      break;
    case 'doorway':
      g.rect(x - 14, y - 34, 28, 34).fill(0x6e6a72);
      g.rect(x - 10, y - 28, 20, 28).fill(0x0c0a10);
      g.rect(x - 8, y - 31, 16, 3).fill(0x0c0a10);
      g.rect(x - 16, y - 36, 32, 3).fill(0x8a8690);
      break;
    case 'portal': {
      const pulse = 1 + (flick % 2);
      g.ellipse(x, y - 20, 11 + pulse, 18 + pulse).fill(0x7a3cc8);
      g.ellipse(x, y - 20, 8, 14).fill(0x14061e);
      g.rect(x - 1, y - 26, 2, 2).fill(0xffffff);
      g.rect(x + 3, y - 16, 1, 1).fill(0xffffff);
      break;
    }
    case 'wisps':
      for (let i = 0; i < 3; i++) {
        const dy = Math.round(Math.sin(t / 400 + i * 2) * 4);
        g.rect(x - 10 + i * 10, y - 24 - i * 4 + dy, 3, 3).fill(0x9ff3ff);
      }
      break;
    case 'tent':
      g.poly([x - 16, y, x, y - 24, x + 16, y]).fill(0xc9b58a);
      g.poly([x - 4, y, x, y - 12, x + 4, y]).fill(0x3a2a1a);
      g.rect(x + 18, y - 3, 10, 3).fill(0x5a3a22);
      g.rect(x + 20, y - 8 + flick, 6, 5 - flick).fill(0xf6a33a);
      break;
  }
}

function lifeBar(g: Graphics, x: number, share: number, color: number): void {
  const w = 16;
  const y = GROUND_Y - 44;
  g.rect(Math.round(x - w / 2) - 1, y - 1, w + 2, 4).fill(0x14101c);
  g.rect(Math.round(x - w / 2), y, Math.max(0, Math.round(w * Math.min(1, share))), 2).fill(color);
}
