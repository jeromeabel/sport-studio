import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type BundleEndroit, bundleEndroits } from "../domain/endroit-notes.ts";
import { FICHE_PATH, parseFiche } from "../domain/fiche.ts";

/**
 * Seule lecture du profil pour le téléphone : noms des endroits et dernière intensité.
 * L'erreur ne cite jamais le contenu de la fiche.
 */
export async function loadEndroits(
  root: string,
): Promise<{ endroits: BundleEndroit[]; warnings: string[] }> {
  let raw: string;
  try {
    raw = await readFile(join(root, FICHE_PATH), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { endroits: [], warnings: [] };
    throw e;
  }
  const { fiche } = parseFiche(raw);
  return fiche
    ? { endroits: bundleEndroits(fiche), warnings: [] }
    : { endroits: [], warnings: [`${FICHE_PATH} : illisible, endroits pas envoyés`] };
}
