/**
 * Fête (lot 15) : des taches d'aquarelle semées comme des confettis. Plusieurs compositions, aucune
 * symétrique ; la figure au centre reste toujours dégagée. Pur : même graine, même semis.
 */

export const CONFETTI_MODES = ["canons", "pluie", "gerbe", "ruban", "eclat"] as const;
export type ConfettiMode = (typeof CONFETTI_MODES)[number];

/** Tache de l'atlas : x, y, largeur, hauteur, direction d'origine (degrés, 0 = vers le haut). */
export type Stain = readonly [x: number, y: number, w: number, h: number, angle: number];

export type ConfettiPiece = {
  /** Rang de la tache dans l'atlas. */
  stain: number;
  /** Centre, en px dans la zone. */
  x: number;
  y: number;
  scale: number;
  rotate: number;
  /** D'où elle part, relativement à sa place. */
  dx: number;
  dy: number;
  /** Hasard propre à la tache, 0 → 1 : retard, sens, balancement. */
  luck: number;
  /** Assez grande pour flotter une fois posée. */
  large: boolean;
};

type Point = { x: number; y: number };
type Box = { width: number; height: number };
/** Place tirée : point, d'où il part, direction du vol (degrés) et flottement autour d'elle. */
type Throw = { at: Point; from: Point; turn: number; wobble: number };

const rad = (deg: number) => (deg * Math.PI) / 180;
const heading = (a: Point, b: Point) => (Math.atan2(b.x - a.x, a.y - b.y) * 180) / Math.PI;

/** Générateur à graine (mulberry32). */
function randomOf(seed: string): () => number {
  let s = 2166136261;
  for (const c of seed) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Une autre composition à chaque fête : elles tournent dans l'ordre. */
export function confettiMode(count: number): ConfettiMode {
  return CONFETTI_MODES[Math.abs(count) % CONFETTI_MODES.length]!;
}

/** Tireur d'une composition : les choix de la fête (côté, pente) une fois, puis une place par appel. */
function thrower(mode: ConfettiMode, { width: w, height: h }: Box, rnd: () => number) {
  const side = rnd() < 0.5 ? -1 : 1;
  /** Miroir selon le côté tiré. */
  const flip = (p: Point): Point => (side < 0 ? p : { x: w - p.x, y: p.y });
  const bell = () => rnd() + rnd() + rnd() - 1.5;
  const reach = Math.hypot(w, h);

  /** Jet depuis un point : éventail autour d'une direction, en degrés. */
  const jet = (from: Point, aim: number, spread: number, min: number, power: number): Throw => {
    const a = rad(aim + bell() * spread);
    const r = (min + (1 - min) * rnd() ** power) * reach;
    const at = flip({ x: from.x + Math.sin(a) * r, y: from.y - Math.cos(a) * r });
    const start = flip(from);
    return { at, from: start, turn: heading(start, at), wobble: 35 };
  };

  if (mode === "canons") {
    // Deux canons en bas, l'un plus fort et plus droit que l'autre.
    return () =>
      rnd() < 0.62
        ? jet({ x: 0, y: h }, 28, 34, 0.1, 0.8)
        : jet({ x: w, y: h * 0.8 }, -38, 30, 0.06, 1.2);
  }
  if (mode === "gerbe") {
    const aim = (Math.atan2(w, h) * 180) / Math.PI;
    return () => jet({ x: -w * 0.04, y: h * 1.04 }, aim, 46, 0.08, 0.75);
  }
  if (mode === "pluie") {
    // Serrée en haut, de plus en plus rare en tombant.
    const slant = side * (0.08 + rnd() * 0.12);
    return (): Throw => {
      const at = { x: rnd() * w, y: rnd() ** 1.6 * h };
      const from = { x: at.x - slant * h, y: at.y - h * (0.5 + rnd() * 0.5) };
      return { at, from, turn: 0, wobble: 180 };
    };
  }
  if (mode === "ruban") {
    // Deux vagues qui traversent l'écran, l'une large, l'autre fine.
    const phase = rnd() * 0.8;
    const wave = (t: number, top: number): Point => ({
      x: t * w,
      y: h * (top - 0.42 * t + 0.16 * Math.sin((t + phase) * Math.PI * 2)),
    });
    return (): Throw => {
      const t = rnd();
      const wide = rnd() < 0.68;
      const top = wide ? 0.52 : 1.12;
      const p = wave(t, top);
      const at = flip({ x: p.x, y: p.y + bell() * h * (wide ? 0.3 : 0.16) });
      const turn = heading(flip(wave(t - 0.02, top)), flip(wave(t + 0.02, top)));
      return { at, from: flip({ x: -w * 0.1, y: h * top }), turn, wobble: 50 };
    };
  }
  // Éclat : depuis derrière la figure, décentré, en jets de forces inégales.
  const from = { x: w * 0.42, y: h * 0.56 };
  const turn0 = rnd() * 360;
  const jets = [1, 0.7, 0.9, 0.55, 0.8, 0.65, 1].map((force, i) => ({
    aim: turn0 + i * 51 + bell() * 22,
    force,
  }));
  return (): Throw => {
    const j = jets[Math.floor(rnd() * jets.length)]!;
    const a = rad(j.aim + bell() * 30);
    const r = (0.15 + 0.85 * rnd()) * j.force;
    const at = flip({
      x: from.x + Math.sin(a) * r * w * 0.68,
      y: from.y - Math.cos(a) * r * h * 0.7,
    });
    const start = flip(from);
    return { at, from: start, turn: heading(start, at), wobble: 20 };
  };
}

/** Dans la figure (rectangle aux coins arrondis, centré) ? */
function inHole(p: Point, r: number, zone: Box, hole: Box | null): boolean {
  if (!hole) return false;
  const x = Math.abs(p.x - zone.width / 2) / (hole.width / 2 + r);
  const y = Math.abs(p.y - zone.height / 2) / (hole.height / 2 + r);
  return x ** 8 + y ** 8 < 1;
}

/** Grandes, moyennes, petites, gouttes : côté le plus long visé (px, pour une zone de 360), part du semis. */
const SIZES = [
  { size: 46, share: 0.07 },
  { size: 27, share: 0.25 },
  { size: 15, share: 0.4 },
  { size: 7, share: 0.28 },
] as const;

/** Au-delà, une tache de l'atlas devient floue sur un écran de téléphone. */
const MAX_SCALE = 0.7;

/**
 * Sème les taches : les grandes d'abord, les petites dans les vides. Une place prise, hors de la
 * zone ou sur la figure est tirée de nouveau ; s'il n'y en a plus, le semis s'arrête là.
 */
export function scatterConfetti(a: {
  mode: ConfettiMode;
  seed: string;
  stains: readonly Stain[];
  zone: Box;
  /** Place de la figure, centrée dans la zone. */
  hole: Box | null;
}): ConfettiPiece[] {
  const { zone, hole, stains } = a;
  if (zone.width <= 0 || zone.height <= 0 || stains.length === 0) return [];
  const rnd = randomOf(`${a.mode}:${a.seed}`);
  const next = thrower(a.mode, zone, rnd);
  const unit = Math.min(1.5, Math.max(0.85, Math.sqrt(zone.width * zone.height) / 400));
  const total = Math.min(130, Math.round((zone.width * zone.height) / (1500 * unit * unit)));
  const placed: { x: number; y: number; r: number }[] = [];
  const pieces: ConfettiPiece[] = [];
  const longest = (s: Stain) => Math.max(s[2], s[3]);
  const ranks = stains.map((_, i) => i);

  for (const { size, share } of SIZES) {
    const want = Math.round(total * share);
    const sharp = ranks.filter((i) => longest(stains[i]!) * MAX_SCALE >= size * unit);
    const fit = sharp.length > 0 ? sharp : ranks;
    for (let n = 0, tries = 0; n < want && tries < want * 25; tries++) {
      const t = next();
      const px = size * unit * (0.8 + rnd() * 0.45);
      const r = px * 0.36;
      const { x, y } = t.at;
      // Une tache peut être coupée par le bord, jamais sortir.
      if (x < 0 || y < 0 || x > zone.width || y > zone.height) continue;
      if (inHole(t.at, px * 0.55, zone, hole)) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r)) continue;
      const stain = fit[Math.floor(rnd() * fit.length)]!;
      const [, , sw, sh, angle] = stains[stain]!;
      placed.push({ x, y, r });
      pieces.push({
        stain,
        x,
        y,
        scale: px / Math.max(sw, sh),
        rotate: t.turn - angle + (rnd() * 2 - 1) * t.wobble,
        dx: t.from.x - x,
        dy: t.from.y - y,
        luck: rnd(),
        large: size >= 27,
      });
      n++;
    }
  }
  return pieces;
}
