import {
  backgroundToAlpha,
  checkBackground,
  checkGrey,
  keyHoles,
  ImageError,
  type Rgba,
} from "./posture-bg.ts";

const SPECK_SHARE = 0.01;
const LOGO_MIN_PIXELS = 20;
const CORNER_ZONE = 0.15;
const MARGIN = 0.06;
const MAX_SIDE = 768;

type Component = {
  size: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  pixels: number[];
};

/** Composantes 8-connexes des pixels alpha > 0 (parcours en file). */
function components(img: Rgba): Component[] {
  const { width: w, height: h, data } = img;
  const seen = new Uint8Array(w * h);
  const out: Component[] = [];
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || data[start * 4 + 3] === 0) continue;
    const pixels = [start];
    seen[start] = 1;
    const c: Component = { size: 0, minX: w, maxX: -1, minY: h, maxY: -1, pixels };
    for (let head = 0; head < pixels.length; head++) {
      const p = pixels[head];
      const x = p % w;
      const y = (p - x) / w;
      c.minX = Math.min(c.minX, x);
      c.maxX = Math.max(c.maxX, x);
      c.minY = Math.min(c.minY, y);
      c.maxY = Math.max(c.maxY, y);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (seen[q] || data[q * 4 + 3] === 0) continue;
          seen[q] = 1;
          pixels.push(q);
        }
    }
    c.size = pixels.length;
    out.push(c);
  }
  return out;
}

/** Retire les petites taches isolées dans un coin (logo du générateur). */
export function removeCornerSpecks(img: Rgba): { image: Rgba; removed: number; noted: boolean } {
  const { width: w, height: h } = img;
  const data = new Uint8ClampedArray(img.data);
  const comps = components(img);
  if (comps.length === 0) return { image: { width: w, height: h, data }, removed: 0, noted: false };
  const total = comps.reduce((s, c) => s + c.size, 0);
  const biggest = comps.reduce((b, c) => (c.size > b.size ? c : b));
  const zw = w * CORNER_ZONE;
  const zh = h * CORNER_ZONE;
  let removed = 0;
  let noted = false;
  for (const c of comps) {
    if (c === biggest || c.size >= total * SPECK_SHARE) continue;
    const inX = c.maxX < zw || c.minX >= w - zw;
    const inY = c.maxY < zh || c.minY >= h - zh;
    if (!inX || !inY) continue;
    for (const p of c.pixels) data[p * 4 + 3] = 0;
    removed++;
    if (c.size >= LOGO_MIN_PIXELS) noted = true;
  }
  return { image: { width: w, height: h, data }, removed, noted };
}

/** Recadre au rectangle des pixels alpha > 0. */
export function trimToContent(img: Rgba): Rgba {
  const { width: w, height: h, data } = img;
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
  if (maxX < 0) throw new ImageError("image vide après détourage");
  const nw = maxX - minX + 1;
  const nh = maxY - minY + 1;
  const out = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const from = ((minY + y) * w + minX) * 4;
    out.set(data.subarray(from, from + nw * 4), y * nw * 4);
  }
  return { width: nw, height: nh, data: out };
}

/** Réduction par moyenne de zone, couleurs pondérées par l'alpha. */
function shrink(img: Rgba, ow: number, oh: number): Rgba {
  const { width: w, height: h, data } = img;
  const sx = w / ow;
  const sy = h / oh;
  const out = new Uint8ClampedArray(ow * oh * 4);
  for (let oy = 0; oy < oh; oy++) {
    const y0 = oy * sy;
    const y1 = (oy + 1) * sy;
    for (let ox = 0; ox < ow; ox++) {
      const x0 = ox * sx;
      const x1 = (ox + 1) * sx;
      let sw = 0;
      let sa = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let y = Math.floor(y0); y < Math.min(h, Math.ceil(y1)); y++) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        for (let x = Math.floor(x0); x < Math.min(w, Math.ceil(x1)); x++) {
          const wt = wy * (Math.min(x + 1, x1) - Math.max(x, x0));
          const o = (y * w + x) * 4;
          const a = data[o + 3] * wt;
          sw += wt;
          sa += a;
          r += data[o] * a;
          g += data[o + 1] * a;
          b += data[o + 2] * a;
        }
      }
      const o = (oy * ow + ox) * 4;
      if (sa === 0) continue;
      out[o] = Math.round(r / sa);
      out[o + 1] = Math.round(g / sa);
      out[o + 2] = Math.round(b / sa);
      out[o + 3] = Math.round(sa / sw);
    }
  }
  return { width: ow, height: oh, data: out };
}

/** Ajoute la marge (6 % du grand côté), réduit à `maxSide`, jamais d'agrandissement. */
export function padAndFit(img: Rgba, maxSide = MAX_SIDE): { image: Rgba; upscaleSkipped: boolean } {
  const margin = Math.round(MARGIN * Math.max(img.width, img.height));
  const pw = img.width + 2 * margin;
  const ph = img.height + 2 * margin;
  const data = new Uint8ClampedArray(pw * ph * 4);
  for (let y = 0; y < img.height; y++) {
    const row = img.data.subarray(y * img.width * 4, (y + 1) * img.width * 4);
    data.set(row, ((y + margin) * pw + margin) * 4);
  }
  const padded: Rgba = { width: pw, height: ph, data };
  const paddedMax = Math.max(pw, ph);
  if (paddedMax > maxSide) {
    const scale = maxSide / paddedMax;
    const image = shrink(padded, Math.round(pw * scale), Math.round(ph * scale));
    return { image, upscaleSkipped: false };
  }
  return { image: padded, upscaleSkipped: paddedMax < maxSide };
}

/**
 * Fond → alpha, logo retiré, recadrage, marge, réduction.
 * `couleur` : image migrée en couleur — pas de contrôle du gris, zones enclavées du fond détourées.
 */
export function cleanPosture(
  img: Rgba,
  opts: { couleur?: boolean } = {},
): { image: Rgba; notes: string[] } {
  const bg = checkBackground(img);
  let keyed = img;
  if (bg.kind === "uniform") {
    keyed = backgroundToAlpha(img, bg.color);
    if (opts.couleur) keyed = keyHoles(keyed, bg.color);
  }
  const { image: clean, noted } = removeCornerSpecks(keyed);
  if (!opts.couleur) checkGrey(clean);
  const { image, upscaleSkipped } = padAndFit(trimToContent(clean));
  const notes: string[] = [];
  if (noted) notes.push("logo retiré dans un coin");
  if (upscaleSkipped)
    notes.push(`petite source (${image.width}×${image.height}) : gardée sans agrandissement`);
  return { image, notes };
}
