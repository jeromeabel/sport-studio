import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { savoirTitle, type RefSource, type RefTargets } from "../domain/refs.ts";
import { SAVOIR_PARTS } from "../domain/savoir.ts";
import { parseFiche } from "../domain/source-fiche.ts";
import { parseSourceMd } from "../domain/source.ts";

const orNone =
  <T>(none: T) =>
  (e: NodeJS.ErrnoException): T => {
    if (e.code === "ENOENT" || e.code === "ENOTDIR") return none;
    throw e;
  };

/** Une source illisible est sautée : `pnpm source:index` la signale déjà. */
async function loadSource(dir: string, id: string): Promise<RefSource | null> {
  const text = await readFile(join(dir, id, "source.md"), "utf8").catch(orNone(null));
  if (text === null) return null;
  const fiche = await readFile(join(dir, id, "fiche.md"), "utf8").catch(orNone(null));
  try {
    const { titre, url } = parseSourceMd(text);
    let exercices: string[] = [];
    try {
      exercices = fiche
        ? parseFiche(fiche).exercices.flatMap((e) =>
            e.slug && e.statut !== "refuse" ? e.slug : [],
          )
        : [];
    } catch {
      // Fiche illisible : la source reste proposable, sans rapprochement.
    }
    return { id, titre, ...(url ? { url } : {}), exercices: [...new Set(exercices)] };
  } catch {
    return null;
  }
}

/** Sources et notes de savoir qu'une référence peut viser ; dossiers absents = aucune. */
export async function loadRefTargets(root: string): Promise<RefTargets> {
  const dir = join(root, "data/sources");
  const ids = (await readdir(dir).catch(orNone([] as string[]))).filter((n) => !n.startsWith("."));
  const sources = await Promise.all(ids.sort().map((id) => loadSource(dir, id)));
  const savoir = await Promise.all(
    SAVOIR_PARTS.map(async (part) =>
      (await readdir(join(root, "data/savoir", part)).catch(orNone([] as string[])))
        .filter((n) => n.endsWith(".md"))
        .sort()
        .map((n) => `${part}/${n.slice(0, -3)}`),
    ),
  );
  return {
    sources: sources.filter((s) => s !== null),
    savoir: savoir.flat().map((note) => ({ note, titre: savoirTitle(note) })),
  };
}
