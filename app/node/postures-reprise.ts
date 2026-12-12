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

/** Message lisible : refus du pipeline tel quel, sinon code système (EISDIR, EACCES…). */
export function message(e: unknown): string {
  if (e instanceof ImageError) return e.message;
  const code = (e as NodeJS.ErrnoException)?.code;
  if (code) return `fichier illisible ou non inscriptible (${code})`;
  return e instanceof Error ? e.message : String(e);
}

export const DIRS = ["catalogue", join("data", "catalogue")];

export async function pngs(root: string, dir: string): Promise<string[]> {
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
 * `write` faux : à sec. Une image refusée ou illisible n'arrête pas les autres.
 */
export async function reprise(root: string, write: boolean): Promise<RepriseRow[]> {
  const rows: RepriseRow[] = [];
  for (const dir of DIRS) {
    for (const path of await pngs(root, dir)) {
      let before = 0;
      try {
        const input = new Uint8Array(await readFile(join(root, path)));
        before = input.length;
        const { image, notes } = cleanPosture(decodeToRgba(input), { couleur: true });
        const png = toPng(image);
        if (write) await writeFileAtomic(join(root, path), png);
        rows.push({ path, before, after: png.length, notes });
      } catch (e) {
        rows.push({ path, before, notes: [], error: message(e) });
      }
    }
  }
  return rows;
}
