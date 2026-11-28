import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { FOLDERS, type StudioFiles } from "../domain/studio.ts";

/** Lit les notes et PNG des quatre dossiers du studio (jamais `data/profil/`). */
export async function loadStudioFiles(root: string): Promise<StudioFiles> {
  const notes: StudioFiles["notes"] = [];
  const images = new Set<string>();
  for (const folder of FOLDERS) {
    const entries = await readdir(join(root, folder), { withFileTypes: true }).catch(
      (e: NodeJS.ErrnoException) => {
        if (e.code === "ENOENT") return [];
        throw e;
      },
    );
    const names = entries
      .filter((e) => e.isFile())
      .map((e) => e.name)
      .sort();
    for (const name of names) {
      const path = `${folder}/${name}`;
      if (name.endsWith(".md")) {
        notes.push({ path, text: await readFile(join(root, path), "utf8") });
      } else if (/\.png$/i.test(name)) {
        images.add(path);
      }
    }
  }
  return { notes, images };
}
