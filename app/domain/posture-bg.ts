/** Raster RGBA 8 bits, 4 octets par pixel, ligne par ligne. */
export type Rgba = { width: number; height: number; data: Uint8ClampedArray };

export type Color = [number, number, number];

export type BgCheck = { kind: "uniform"; color: Color } | { kind: "transparent" };

export class ImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageError";
  }
}

const UNIFORM_SHARE = 0.98;
const UNIFORM_DIST = 24;
const MID_DIST = 80;
const MID_SHARE = 0.02;
const FAR_SHARE = 0.15;
const GREY_SPREAD = 40;
const GREY_SHARE = 0.02;
const TRANSPARENT_ALPHA = 8;
const CHECKER_SHARE = 0.9;
const CHECKER_GROUP_SHARE = 0.3;
const CHECKER_LIGHT = 150;
const FLOOD_DIST = 80;
const OPAQUE_FROM = 40;

const MSG_NOT_UNIFORM =
  "fond pas uni : regénérer avec le prompt du skill catalogue (fond blanc pur uni)";
const MSG_COLORS = "couleurs : regénérer avec le prompt du skill catalogue (gris uniquement)";
const MSG_CHECKER = "faux damier : regénérer sur fond blanc uni";

/** Distance de couleur : plus grand écart absolu sur R, G, B. */
function dist(data: Uint8ClampedArray, o: number, c: Color): number {
  return Math.max(
    Math.abs(data[o] - c[0]),
    Math.abs(data[o + 1] - c[1]),
    Math.abs(data[o + 2] - c[2]),
  );
}

/** Indices (en pixels) du bord, sans doublon. */
function borderIndices(img: Rgba): number[] {
  const { width: w, height: h } = img;
  const out: number[] = [];
  for (let y = 0; y < h; y++) {
    if (y === 0 || y === h - 1) for (let x = 0; x < w; x++) out.push(y * w + x);
    else {
      out.push(y * w);
      if (w > 1) out.push(y * w + w - 1);
    }
  }
  return out;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/** Deux groupes clairs distincts couvrant ≥ 90 % du bord, chacun ≥ 30 %. */
function isFakeChecker(img: Rgba, border: number[]): boolean {
  const d = img.data;
  const light = border.filter(
    (p) =>
      d[p * 4] >= CHECKER_LIGHT && d[p * 4 + 1] >= CHECKER_LIGHT && d[p * 4 + 2] >= CHECKER_LIGHT,
  );
  if (light.length < border.length * CHECKER_SHARE) return false;
  const sum = (p: number) => d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2];
  const ref = (p: number): Color => [d[p * 4], d[p * 4 + 1], d[p * 4 + 2]];
  const a = ref(light.reduce((best, p) => (sum(p) > sum(best) ? p : best)));
  const rest = light.filter((p) => dist(d, p * 4, a) > UNIFORM_DIST);
  if (rest.length === 0) return false;
  const b = ref(rest[0]);
  const inB = rest.filter((p) => dist(d, p * 4, b) <= UNIFORM_DIST).length;
  const inA = light.length - rest.length;
  const need = border.length * CHECKER_GROUP_SHARE;
  return inA >= need && inB >= need && inA + inB >= border.length * CHECKER_SHARE;
}

/** Contrôle le fond : transparent, uni, ou refus (`ImageError`). */
export function checkBackground(img: Rgba): BgCheck {
  const border = borderIndices(img);
  const d = img.data;
  const clear = border.filter((p) => d[p * 4 + 3] <= TRANSPARENT_ALPHA).length;
  if (clear >= border.length * UNIFORM_SHARE) return { kind: "transparent" };
  const color: Color = [0, 1, 2].map((c) => median(border.map((p) => d[p * 4 + c]))) as Color;
  let near = 0;
  let mid = 0;
  let far = 0;
  for (const p of border) {
    const e = dist(d, p * 4, color);
    if (e <= UNIFORM_DIST) near++;
    else if (e <= MID_DIST) mid++;
    else far++;
  }
  // Pieds ou mains coupés au bord (figure sombre) tolérés ; damier et bruit (« mid ») refusés.
  if (
    near >= border.length * UNIFORM_SHARE ||
    (mid <= border.length * MID_SHARE && far <= border.length * FAR_SHARE)
  )
    return { kind: "uniform", color };
  throw new ImageError(isFakeChecker(img, border) ? MSG_CHECKER : MSG_NOT_UNIFORM);
}

const HOLE_MIN = 64;
const HOLE_SHARE = 0.002;
const HOLE_RING = 2;

/** Alpha selon l'écart à la couleur du fond : 0 jusqu'à 40, rampe jusqu'à 80. */
function rampAlpha(src: Uint8ClampedArray, out: Uint8ClampedArray, p: number, color: Color): void {
  const d = dist(src, p * 4, color);
  out[p * 4 + 3] = d <= OPAQUE_FROM ? 0 : Math.round((255 * (d - OPAQUE_FROM)) / OPAQUE_FROM);
}

/**
 * Diffusion 4-connexe depuis `seeds` tant que l'écart au fond reste ≤ `limit`
 * (`opaqueOnly` : ne traverse pas les pixels déjà transparents).
 */
function flood(
  img: Rgba,
  color: Color,
  seeds: number[],
  limit: number,
  seen: Uint8Array,
  opaqueOnly = false,
): number[] {
  const { width: w, height: h } = img;
  const queue: number[] = [];
  const push = (p: number) => {
    if (seen[p] || (opaqueOnly && img.data[p * 4 + 3] === 0)) return;
    if (dist(img.data, p * 4, color) > limit) return;
    seen[p] = 1;
    queue.push(p);
  };
  for (const p of seeds) push(p);
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (y > 0) push(p - w);
    if (y < h - 1) push(p + w);
  }
  return queue;
}

/** Fond → alpha : diffusion 4-connexe depuis le bord ; renvoie un nouveau raster. */
export function backgroundToAlpha(img: Rgba, color: Color): Rgba {
  const data = new Uint8ClampedArray(img.data);
  const seen = new Uint8Array(img.width * img.height);
  for (const p of flood(img, color, borderIndices(img), FLOOD_DIST, seen))
    rampAlpha(img.data, data, p, color);
  return { width: img.width, height: img.height, data };
}

/**
 * Zones enclavées de la couleur du fond (mur vu de face, vide entre bras et jambe) → alpha.
 * Seules celles d'au moins `max(64, 0,2 % de l'image)` pixels ; yeux et reflets restent.
 * Autour du trou, seul un anneau de 2 px (antialiasing, écart ≤ 80) reçoit la rampe d'alpha :
 * un aplat clair voisin (peau, tissu) n'est pas grignoté.
 */
export function keyHoles(img: Rgba, color: Color): Rgba {
  const { width: w, height: h } = img;
  const data = new Uint8ClampedArray(img.data);
  const min = Math.max(HOLE_MIN, Math.round(w * h * HOLE_SHARE));
  const core = new Uint8Array(w * h);
  const grown = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    if (core[p] || img.data[p * 4 + 3] === 0 || dist(img.data, p * 4, color) > UNIFORM_DIST)
      continue;
    const hole = flood(img, color, [p], UNIFORM_DIST, core, true);
    if (hole.length < min) continue;
    for (const q of hole) grown[q] = 1;
    let front = hole;
    for (let step = 0; step <= HOLE_RING && front.length; step++) {
      for (const q of front) rampAlpha(img.data, data, q, color);
      if (step === HOLE_RING) break;
      const next: number[] = [];
      for (const q of front) {
        const x = q % w;
        const y = (q - x) / w;
        for (const n of [
          x > 0 ? q - 1 : -1,
          x < w - 1 ? q + 1 : -1,
          y > 0 ? q - w : -1,
          y < h - 1 ? q + w : -1,
        ]) {
          if (n < 0 || grown[n] || img.data[n * 4 + 3] === 0) continue;
          if (dist(img.data, n * 4, color) > FLOOD_DIST) continue;
          grown[n] = 1;
          next.push(n);
        }
      }
      front = next;
    }
  }
  return { width: w, height: h, data };
}

/** Refuse une image colorée : > 2 % des pixels visibles avec un écart R/G/B > 40. */
export function checkGrey(img: Rgba): void {
  const d = img.data;
  let visible = 0;
  let colored = 0;
  for (let o = 0; o < d.length; o += 4) {
    if (d[o + 3] === 0) continue;
    visible++;
    if (Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]) > GREY_SPREAD)
      colored++;
  }
  if (colored > visible * GREY_SHARE) throw new ImageError(MSG_COLORS);
}
