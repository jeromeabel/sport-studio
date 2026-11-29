import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { decode, encode } from "fast-png";
import { ImageError, type Rgba } from "../domain/posture-bg.ts";
import { cleanPosture } from "../domain/posture-fit.ts";
import { writeFileAtomic } from "./write.ts";

export type ExoImageResult = {
  path: string;
  width: number;
  height: number;
  bytes: number;
  replaced: boolean;
  notes: string[];
};

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HEAVY = 300 * 1024;
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Valeurs d'un canal, une par échantillon, lignes complétées à l'octet déballées. */
function samples(
  data: ArrayLike<number>,
  width: number,
  height: number,
  channels: number,
  depth: number,
): number[] {
  const perRow = width * channels;
  if (depth >= 8) return Array.from(data as ArrayLike<number>);
  const rowBytes = Math.ceil((perRow * depth) / 8);
  const mask = (1 << depth) - 1;
  const out: number[] = new Array(perRow * height);
  for (let y = 0; y < height; y++) {
    for (let i = 0; i < perRow; i++) {
      const bit = i * depth;
      const byte = data[y * rowBytes + (bit >> 3)] ?? 0;
      out[y * perRow + i] = (byte >> (8 - depth - (bit & 7))) & mask;
    }
  }
  return out;
}

/** Tout PNG (gris, gris+alpha, RGB, palette, 1 à 16 bits) → RGBA 8 bits. */
export function decodeToRgba(bytes: Uint8Array): Rgba {
  if (bytes.length < 8 || SIGNATURE.some((b, i) => bytes[i] !== b))
    throw new ImageError("pas un PNG");
  let png: ReturnType<typeof decode>;
  try {
    png = decode(bytes);
  } catch {
    throw new ImageError("pas un PNG");
  }
  const { width, height, channels, depth } = png;
  if (!(width > 0) || !(height > 0)) throw new ImageError("pas un PNG");
  const out = new Uint8ClampedArray(width * height * 4);
  const s = samples(png.data, width, height, channels, depth);
  const to8 = (v: number): number =>
    depth === 16 ? v >> 8 : depth < 8 ? Math.round((v * 255) / ((1 << depth) - 1)) : v;
  const palette = png.palette;
  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    if (palette) {
      const e = palette[s[p] ?? 0] ?? [0, 0, 0];
      out.set([e[0] ?? 0, e[1] ?? 0, e[2] ?? 0, e[3] ?? 255], o);
    } else if (channels === 1) {
      const g = to8(s[p] ?? 0);
      out.set([g, g, g, 255], o);
    } else if (channels === 2) {
      const g = to8(s[p * 2] ?? 0);
      out.set([g, g, g, to8(s[p * 2 + 1] ?? 0)], o);
    } else {
      const i = p * channels;
      out.set(
        [
          to8(s[i] ?? 0),
          to8(s[i + 1] ?? 0),
          to8(s[i + 2] ?? 0),
          channels === 4 ? to8(s[i + 3] ?? 0) : 255,
        ],
        o,
      );
    }
  }
  return { width, height, data: out };
}

/** Raster → PNG RGBA 8 bits. */
export function toPng(image: Rgba): Uint8Array {
  return encode({
    width: image.width,
    height: image.height,
    data: image.data,
    depth: 8,
    channels: 4,
  });
}

/** Détoure une posture et l'écrit dans `catalogue/` (note publique) ou `data/catalogue/`. */
export async function exoImage(
  root: string,
  src: string,
  slug: string,
  posture?: number,
  opts: { couleur?: boolean } = {},
): Promise<ExoImageResult> {
  if (!SLUG.test(slug)) throw new ImageError("slug invalide (a-z, 0-9, -)");
  if (posture !== undefined && (!Number.isInteger(posture) || posture < 2)) {
    throw new ImageError("--posture : entier ≥ 2");
  }
  const input = new Uint8Array(await readFile(src));
  const { image, notes } = cleanPosture(decodeToRgba(input), opts);
  const dir = existsSync(join(root, "catalogue", `${slug}.md`))
    ? "catalogue"
    : join("data", "catalogue");
  const path = join(dir, posture === undefined ? `${slug}.png` : `${slug}-${posture}.png`);
  const replaced = existsSync(join(root, path));
  const png = toPng(image);
  const allNotes = [...notes];
  if (png.length > HEAVY) allNotes.push(`fichier lourd (${Math.round(png.length / 1024)} Ko)`);
  await mkdir(join(root, dir), { recursive: true });
  await writeFileAtomic(join(root, path), png);
  return {
    path,
    width: image.width,
    height: image.height,
    bytes: png.length,
    replaced,
    notes: allNotes,
  };
}
