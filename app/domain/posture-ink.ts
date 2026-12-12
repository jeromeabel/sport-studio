import type { Color, Rgba } from "./posture-bg.ts";

/** Encre des postures et rouille des flèches : les couleurs de la plaque papier (`DESIGN.md`). */
export const INK: Color = [0x19, 0x15, 0x11];
export const ARROW: Color = [0xc2, 0x5a, 0x1e];

/** Contraste ajouté à la luminance, autour du gris moyen. */
const CONTRAST = 1.15;

/** Sous cette part du dessin, le rouge n'est que des traces (peau, tissu) : pas de flèche. */
export const ARROW_MIN = 0.0045;
/** Entre `ARROW_MIN` et `ARROW_SURE`, ou au-delà d'`ARROW_MAX` : à regarder à l'œil. */
const ARROW_SURE = 0.01;
const ARROW_MAX = 0.06;
/** Sous cette part de pixels hors de ces deux couleurs, l'image est déjà à l'encre (reste d'arrondis et de lissage). */
const INKED_SHARE = 0.002;

/** Rouge ou orange vif : la couleur des flèches de mouvement. */
export function isArrow(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const sat = max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
  return r > 0.75 * 255 && sat > 0.5 && g < 0.62 * 255 && b < 0.5 * 255;
}

/** Noyau gaussien σ = 0,8 px, normalisé : adoucit le bord des flèches. */
const KERNEL = (() => {
  const k = [-2, -1, 0, 1, 2].map((x) => Math.exp((-x * x) / (2 * 0.8 * 0.8)));
  const sum = k.reduce((a, v) => a + v, 0);
  return k.map((v) => v / sum);
})();

/** Flou séparable, bords répétés. */
function blur(src: Float32Array, width: number, height: number): Float32Array {
  const pass = (from: Float32Array, dx: number, dy: number): Float32Array => {
    const out = new Float32Array(from.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        let v = 0;
        for (let i = -2; i <= 2; i++) {
          const sx = Math.min(width - 1, Math.max(0, x + i * dx));
          const sy = Math.min(height - 1, Math.max(0, y + i * dy));
          v += from[sy * width + sx]! * KERNEL[i + 2]!;
        }
        out[y * width + x] = v;
      }
    return out;
  };
  return pass(pass(src, 1, 0), 0, 1);
}

/** Pixel sur le segment encre → blanc, ou entre ce segment et la rouille : sortie de `inkPosture`. */
function isInkTone(r: number, g: number, b: number): boolean {
  // Composante rouille `m`, déduite de l'écart rouge − bleu (l'encre seule en a 8 au plus).
  const t = (v: number, c: 0 | 1 | 2, m: number) =>
    (v - m * ARROW[c] - (1 - m) * INK[c]) / Math.max(1e-6, (1 - m) * (255 - INK[c]));
  for (let m = 0; m < 1; m += 0.02) {
    const [tr, tg, tb] = [t(r, 0, m), t(g, 1, m), t(b, 2, m)];
    const tol = 2.5 / ((1 - m) * 230);
    if (Math.abs(tr - tg) < tol && Math.abs(tg - tb) < tol && tr > -tol && tr < 1 + tol)
      return true;
  }
  return Math.abs(r - ARROW[0]) + Math.abs(g - ARROW[1]) + Math.abs(b - ARROW[2]) < 24;
}

/** Posture déjà convertie : la refaire durcirait ses gris. */
export function isInked(img: Rgba): boolean {
  let seen = 0;
  let off = 0;
  for (let o = 0; o < img.data.length; o += 4) {
    if (img.data[o + 3]! < 128) continue;
    seen++;
    if (!isInkTone(img.data[o]!, img.data[o + 1]!, img.data[o + 2]!)) off++;
  }
  return seen > 0 && off / seen < INKED_SHARE;
}

/** Trop peu de rouge pour une flèche sûre, ou trop pour n'en être qu'une (vêtement). */
export const isDoubtful = (arrowShare: number): boolean =>
  (arrowShare >= ARROW_MIN && arrowShare < ARROW_SURE) || arrowShare > ARROW_MAX;

/** Rectangle en pixels de l'image. */
export type Box = { x: number; y: number; width: number; height: number };

/**
 * Corrections à la main : chaque rectangle désigne les tracés **entièrement** contenus en lui ; un
 * tracé qui en sort (la figure, le tapis) n'est jamais touché.
 */
export type Marks = {
  /** Flèches, de n'importe quelle couleur. Donnée : le rouge n'est plus cherché ailleurs. */
  arrows?: Box[];
  /** Tracés à effacer (texte incrusté). */
  erase?: Box[];
};

const luminance = (d: Rgba["data"], o: number): number =>
  (0.2126 * d[o]! + 0.7152 * d[o + 1]! + 0.0722 * d[o + 2]!) / 255;

/** Plus clair que ça : papier, ombre ou trait de tapis, pas un tracé. */
const STROKE_LUMINANCE = 0.68;
/** Couleur franche (peau, corail) : un tracé même clair ; une ombre sur la peau tient à la figure. */
const STROKE_SATURATION = 0.25;

/** Pixel d'un tracé : opaque, foncé ou de couleur franche. */
function isStroke(d: Rgba["data"], o: number): boolean {
  if (d[o + 3]! < 128) return false;
  const max = Math.max(d[o]!, d[o + 1]!, d[o + 2]!);
  const min = Math.min(d[o]!, d[o + 1]!, d[o + 2]!);
  return luminance(d, o) < STROKE_LUMINANCE || (max - min) / max > STROKE_SATURATION;
}

/** Débord d'un tracé pris avec lui : son bord lissé. */
const FRINGE = 2;

/** Tracés (pixels dessinés qui se touchent, coins compris) entièrement contenus dans un des rectangles. */
function strokesIn({ width, height, data }: Rgba, boxes: Box[]): number[][] {
  const seen = new Uint8Array(width * height);
  const out: number[][] = [];
  const fresh = (p: number) => !seen[p] && isStroke(data, p * 4);
  for (let start = 0; start < seen.length; start++) {
    if (!fresh(start)) continue;
    seen[start] = 1;
    const stroke = [start];
    let [x0, x1, y0, y1] = [width, 0, height, 0];
    for (let i = 0; i < stroke.length; i++) {
      const x = stroke[i]! % width;
      const y = Math.floor(stroke[i]! / width);
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++)
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const q = ny * width + nx;
          if (!fresh(q)) continue;
          seen[q] = 1;
          stroke.push(q);
        }
    }
    if (boxes.some((b) => x0 >= b.x && y0 >= b.y && x1 < b.x + b.width && y1 < b.y + b.height))
      out.push(stroke);
  }
  return out;
}

/** Pixels d'un tracé et de son bord lissé. */
function withFringe(stroke: number[], width: number, height: number): Set<number> {
  const out = new Set<number>();
  for (const p of stroke) {
    const x = p % width;
    const y = Math.floor(p / width);
    for (let ny = Math.max(0, y - FRINGE); ny <= Math.min(height - 1, y + FRINGE); ny++)
      for (let nx = Math.max(0, x - FRINGE); nx <= Math.min(width - 1, x + FRINGE); nx++)
        out.add(ny * width + nx);
  }
  return out;
}

/**
 * Posture couleur → duotone encre, flèches de mouvement en rouille ; transparence gardée.
 * `arrowShare` = part du dessin prise pour une flèche : forte, un vêtement rouge est en cause.
 */
export function inkPosture(source: Rgba, marks: Marks = {}): { image: Rgba; arrowShare: number } {
  const { width, height } = source;
  const data = new Uint8ClampedArray(source.data);
  for (const stroke of strokesIn(source, marks.erase ?? []))
    for (const p of withFringe(stroke, width, height)) data.fill(0, p * 4, p * 4 + 4);
  const marked = marks.arrows && strokesIn({ width, height, data }, marks.arrows);
  const n = width * height;
  const mask = new Float32Array(n);
  let drawn = 0;
  let arrow = 0;
  for (let p = 0; p < n; p++) {
    const o = p * 4;
    const warm = !marked && isArrow(data[o]!, data[o + 1]!, data[o + 2]!);
    if (warm) mask[p] = 1;
    // « Dessin » = opaque et pas blanc : le papier enclavé ne compte pas.
    if (data[o + 3]! < 128) continue;
    if (Math.min(data[o]!, data[o + 1]!, data[o + 2]!) < 235) drawn++;
    if (warm) arrow++;
  }
  for (const stroke of marked ?? []) arrow += stroke.length;
  const arrowShare = drawn ? arrow / drawn : 0;
  if (arrowShare < ARROW_MIN) mask.fill(0);
  const soft = blur(mask, width, height);
  const out = new Uint8ClampedArray(data.length);
  for (let p = 0; p < n; p++) {
    const o = p * 4;
    const lum = luminance(data, o);
    const t = Math.min(1, Math.max(0, (lum - 0.5) * CONTRAST + 0.5));
    const m = soft[p]!;
    for (const c of [0, 1, 2] as const)
      out[o + c] = Math.round((INK[c] + (255 - INK[c]) * t) * (1 - m) + ARROW[c] * m);
    out[o + 3] = data[o + 3]!;
  }
  for (const stroke of marked ?? []) {
    const body = stroke.map((p) => luminance(data, p * 4)).sort((a, b) => a - b);
    const full = body[Math.floor(body.length / 2)]!;
    for (const p of withFringe(stroke, width, height)) {
      // Bord lissé : de la rouille vers le blanc, sans passer par l'encre.
      const t = Math.min(1, Math.max(0, (luminance(data, p * 4) - full) / (1 - full)));
      for (const c of [0, 1, 2] as const)
        out[p * 4 + c] = Math.round(ARROW[c] + (255 - ARROW[c]) * t);
    }
  }
  return { image: { width, height, data: out }, arrowShare };
}
