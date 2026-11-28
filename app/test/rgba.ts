import type { Rgba } from "../domain/posture-bg";

export type Px = [number, number, number, number];

/** Raster uni de la couleur donnée. */
export function blank(width: number, height: number, rgba: Px): Rgba {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(rgba, i * 4);
  return { width, height, data };
}

/** Copie du raster avec un rectangle rempli. */
export function rect(img: Rgba, x: number, y: number, w: number, h: number, rgba: Px): Rgba {
  const data = new Uint8ClampedArray(img.data);
  for (let j = y; j < y + h; j++)
    for (let i = x; i < x + w; i++) data.set(rgba, (j * img.width + i) * 4);
  return { width: img.width, height: img.height, data };
}

export function px(img: Rgba, x: number, y: number): Px {
  const o = (y * img.width + x) * 4;
  return [img.data[o], img.data[o + 1], img.data[o + 2], img.data[o + 3]];
}
