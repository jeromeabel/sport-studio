import { importBundle } from "../db";
import { appDeps } from "../stores/app";
import { compile, getBundle } from "./api";
import { ddmmyyyy } from "./text";

export type LoadResult = { ok: true; text: string } | { ok: false; lines: string[] };

/**
 * Prépare le bundle et le charge dans l'appli de ce navigateur, sans le téléphone. Même chemin que
 * « Importer » (validation, tout ou rien), sans `useAppStore().load()` qui réglerait aussi une
 * séance en cours ici.
 */
export async function loadInApp(): Promise<LoadResult> {
  try {
    const built = await compile();
    if (!built.ok) return { ok: false, lines: built.errors?.length ? built.errors : [built.error] };
    const res = await getBundle();
    if (!res.ok) return { ok: false, lines: [res.error] };
    const bytes = new Uint8Array(await res.data.arrayBuffer());
    const done = await importBundle(appDeps.db, bytes, appDeps.today());
    if (!done.ok) return { ok: false, lines: done.errors };
    const at = (await appDeps.db.bundle.get("current"))?.importedAt;
    return { ok: true, text: at ? `Bundle du ${ddmmyyyy(at)} chargé ici` : done.summary };
  } catch (e) {
    return { ok: false, lines: [e instanceof Error ? e.message : String(e)] };
  }
}
