import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { MODELES_DIR, parseModele, type Modele } from "../domain/modeles.ts";

/** Séances types de `data/modeles/` ; dossier absent = aucune. */
export async function loadModeles(root: string): Promise<{ items: Modele[]; errors: string[] }> {
  const names = await readdir(join(root, MODELES_DIR)).catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return [] as string[];
    throw e;
  });
  const items: Modele[] = [];
  const errors: string[] = [];
  for (const name of names.filter((n) => n.endsWith(".md")).sort()) {
    const path = `${MODELES_DIR}/${name}`;
    const r = parseModele(path, await readFile(join(root, path), "utf8"));
    if (r.modele) items.push(r.modele);
    errors.push(...r.errors);
  }
  return { items, errors };
}
