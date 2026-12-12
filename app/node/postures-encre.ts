import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { inkPosture, isDoubtful, isInked, type Marks } from "../domain/posture-ink.ts";
import { decodeToRgba, toPng } from "./exo-image.ts";
import { DIRS, message, pngs } from "./postures-reprise.ts";
import { writeFileAtomic } from "./write.ts";

/** Originaux en couleur : la conversion n'est pas réversible. */
export const ORIGINALS = join("data", "archives", "postures-couleur");

export type EncreRow = {
  path: string;
  state: "converted" | "already" | "error";
  arrowShare?: number;
  doubtful?: boolean;
  error?: string;
};

/**
 * Passe à l'encre les postures de `catalogue/` et `data/catalogue/` (toutes, ou celles de `only`,
 * noms de PNG). `write` : l'original est d'abord copié sous `ORIGINALS`. Une image déjà à l'encre
 * est laissée telle quelle ; une image illisible n'arrête pas les autres. Avec `marks` (flèches
 * désignées, texte à effacer), l'image est refaite depuis son original en couleur.
 */
export async function encre(
  root: string,
  write: boolean,
  only: string[] = [],
  marks?: Marks,
): Promise<EncreRow[]> {
  const rows: EncreRow[] = [];
  for (const dir of DIRS) {
    for (const path of await pngs(root, dir)) {
      const name = basename(path);
      if (only.length && !only.includes(name)) continue;
      try {
        const original = join(root, ORIGINALS, name);
        const redo = marks !== undefined && existsSync(original);
        const input = new Uint8Array(await readFile(redo ? original : join(root, path)));
        const img = decodeToRgba(input);
        if (isInked(img)) {
          rows.push({ path, state: "already" });
          continue;
        }
        const { image, arrowShare } = inkPosture(img, marks);
        if (write) {
          if (!redo) {
            await mkdir(join(root, ORIGINALS), { recursive: true });
            await writeFileAtomic(original, input);
          }
          await writeFileAtomic(join(root, path), toPng(image));
        }
        rows.push({ path, state: "converted", arrowShare, doubtful: isDoubtful(arrowShare) });
      } catch (e) {
        rows.push({ path, state: "error", error: message(e) });
      }
    }
  }
  return rows;
}
