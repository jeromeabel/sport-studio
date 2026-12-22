import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { MATERIEL_PATH, parseMateriel, type Materiel } from "../domain/materiel.ts";

/** Matériel du profil ; note absente = `null` sans erreur (aucun contrôle). */
export async function loadMateriel(
  root: string,
): Promise<{ materiel: Materiel | null; errors: string[] }> {
  let text: string;
  try {
    text = await readFile(join(root, MATERIEL_PATH), "utf8");
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return { materiel: null, errors: [] };
    return { materiel: null, errors: [`${MATERIEL_PATH} : illisible (${code ?? String(e)})`] };
  }
  return parseMateriel(MATERIEL_PATH, text);
}
