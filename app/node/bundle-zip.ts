import { strToU8, zipSync } from "fflate";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { BUNDLE_FILES, buildBundle } from "../domain/bundle.ts";
import { checkStudio, type Studio } from "../domain/studio.ts";
import { loadEndroits } from "./endroits.ts";
import { loadStudioFiles } from "./load.ts";

/** Résultat de compilation : le zip prêt à écrire, ou les erreurs (alors aucun zip). */
export type ZipResult =
  | { zip: Uint8Array; count: number; sources: string[]; errors: []; warnings: string[] }
  | { errors: string[] };

/**
 * Compile le studio situé sous `root` (notes + PNG) en `bundle.zip`, en mémoire.
 * `guard` : défauts de contenu qui refusent la compilation (aucun par défaut, ex. la démo).
 */
export async function compileBundleZip(
  root: string,
  today: string,
  nowIso: string,
  guard: (studio: Studio) => string[] = () => [],
): Promise<ZipResult> {
  const loaded = await loadStudioFiles(root);
  const { studio, errors } = checkStudio(loaded);
  if (errors.length > 0) return { errors };
  const faults = guard(studio);
  if (faults.length > 0) return { errors: faults };

  const bundle = buildBundle(studio, today, nowIso);
  if (bundle.errors.length > 0) return { errors: bundle.errors };

  const { endroits, warnings } = await loadEndroits(root);
  const files: Record<string, Uint8Array> = {
    ...bundle.files,
    ...(endroits.length > 0 && { [BUNDLE_FILES.endroits]: strToU8(JSON.stringify(endroits)) }),
  };
  for (const [target, source] of Object.entries(bundle.postures)) {
    try {
      files[target] = new Uint8Array(await readFile(join(root, source)));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
      return { errors: [`${source} : PNG introuvable`] };
    }
  }
  const sources = [...loaded.notes.map((n) => n.path), ...loaded.images].sort();
  return {
    zip: zipSync(files),
    count: Object.keys(files).length,
    sources,
    errors: [],
    warnings: [...bundle.warnings, ...warnings],
  };
}
