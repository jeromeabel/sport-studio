import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { StudioFiles } from "../domain/studio";

const FOLDERS = ["catalogue", "data/catalogue", "data/seances", "data/programmes"];

/** Lit les notes et PNG des quatre dossiers du studio (jamais `data/profil/`). */
export async function loadStudioFiles(root: string): Promise<StudioFiles> {
  const notes: StudioFiles["notes"] = [];
  const images = new Set<string>();
  for (const folder of FOLDERS) {
    const entries = await readdir(join(root, folder), { withFileTypes: true }).catch(() => []);
    const names = entries
      .filter((e) => e.isFile())
      .map((e) => e.name)
      .sort();
    for (const name of names) {
      const path = `${folder}/${name}`;
      if (name.endsWith(".md")) {
        notes.push({ path, text: await readFile(join(root, path), "utf8") });
      } else if (name.endsWith(".png")) {
        images.add(path);
      }
    }
  }
  return { notes, images };
}
