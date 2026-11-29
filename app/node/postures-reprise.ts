import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageError } from "../domain/posture-bg.ts";
import { cleanPosture } from "../domain/posture-fit.ts";
import { decodeToRgba, toPng } from "./exo-image.ts";
import { writeFileAtomic } from "./write.ts";

export type RepriseRow = {
  path: string;
  before: number;
  after?: number;
  notes: string[];
  error?: string;
};

const DIRS = ["catalogue", join("data", "catalogue")];

async function pngs(root: string, dir: string): Promise<string[]> {
  const names = await readdir(join(root, dir)).catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return [];
    throw e;
  });
  return names
    .filter((n) => /\.png$/i.test(n))
    .sort()
    .map((n) => join(dir, n));
}

/**
 * Détoure en mode couleur toutes les postures de `catalogue/` et `data/catalogue/`.
 * `write` faux : à sec. Une image refusée n'arrête pas les autres.
 */
export async function reprise(root: string, write: boolean): Promise<RepriseRow[]> {
  const rows: RepriseRow[] = [];
  for (const dir of DIRS) {
    for (const path of await pngs(root, dir)) {
      const input = new Uint8Array(await readFile(join(root, path)));
      try {
        const { image, notes } = cleanPosture(decodeToRgba(input), { couleur: true });
        const png = toPng(image);
        if (write) await writeFileAtomic(join(root, path), png);
        rows.push({ path, before: input.length, after: png.length, notes });
      } catch (e) {
        if (!(e instanceof ImageError)) throw e;
        rows.push({ path, before: input.length, notes: [], error: e.message });
      }
    }
  }
  return rows;
}
