import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";
import { BundleSchema, type Bundle } from "../../domain/bundle";
import { pruneAdjustments, type Adjustment } from "../../domain/dose-view";
import type { JournalEntry } from "../../domain/journal";
import { programmeWeek } from "../../domain/week";
import {
  adjustmentKey,
  db as defaultDb,
  importBundle,
  type ImportResult,
  type SessionRow,
  type SportDb,
} from "../db";

/** Date locale `AAAA-MM-JJ` : seule source de « aujourd'hui » pour l'interface. */
export function localToday(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Dépendances injectables (les tests remplacent `db` et `today`). */
export const appDeps: { db: SportDb; today: () => string } = {
  db: defaultDb,
  today: () => localToday(),
};

/**
 * Bundle relu de la base : repassé par le schéma pour appliquer les défauts (un bundle importé
 * avant que l'import ne garde la sortie de zod peut manquer `equipment` ou `conseils`). Invalide : tel quel.
 */
function normalize(b: Bundle): Bundle {
  // Bundle format 1 stocké avant les conseils : `conseils` manque, on le complète par [].
  const r = BundleSchema.safeParse({ ...b, conseils: b.conseils ?? [] });
  return r.success ? r.data : b;
}

export const useAppStore = defineStore("app", () => {
  const bundle = shallowRef<Bundle | null>(null);
  const importedAt = ref<string | null>(null);
  const journal = ref<JournalEntry[]>([]);
  const adjustments = ref<Adjustment[]>([]);
  const session = ref<SessionRow | null>(null);
  const status = ref<"loading" | "ready" | "error">("loading");
  const loadError = ref<string | null>(null);
  const importing = ref(false);
  const today = ref(appDeps.today());

  const currentWeek = computed<number | null>(() =>
    bundle.value?.programme ? programmeWeek(bundle.value.programme, today.value).week : null,
  );

  /**
   * Un ajustement dont la base n'est plus la dose prévue (semaine changée) est supprimé. Un échec
   * d'effacement en base ne bloque rien : la liste filtrée vaut en mémoire, on réessaiera au
   * prochain chargement.
   */
  async function pruneStale(all: Adjustment[]): Promise<Adjustment[]> {
    if (!bundle.value) return all;
    const kept = pruneAdjustments(all, bundle.value, currentWeek.value, today.value);
    const gone = all.filter((a) => !kept.includes(a));
    if (gone.length > 0) {
      try {
        await appDeps.db.adjustments.bulkDelete(gone.map((a) => adjustmentKey(a.seance, a.step, a.date)));
      } catch {
        // Ajustements périmés restés en base : jamais appliqués (effectiveDose compare la base).
      }
    }
    return kept;
  }

  /**
   * L'appli peut rester ouverte d'un jour à l'autre : « aujourd'hui » est relu au retour au
   * premier plan, et les ajustements devenus périmés (nouvelle semaine) sont élagués.
   */
  async function refreshToday(): Promise<void> {
    const t = appDeps.today();
    if (t === today.value) return;
    today.value = t;
    if (status.value === "ready") adjustments.value = await pruneStale(adjustments.value);
  }

  async function load(): Promise<void> {
    const { db } = appDeps;
    try {
      today.value = appDeps.today();
      const row = await db.bundle.get("current");
      bundle.value = row ? normalize(row.bundle) : null;
      importedAt.value = row?.importedAt ?? null;
      journal.value = await db.journal.orderBy("date").toArray();
      adjustments.value = await pruneStale(await db.adjustments.toArray());
      session.value = (await db.session.get("current")) ?? null;
      loadError.value = null;
      status.value = "ready";
    } catch (e) {
      loadError.value = e instanceof Error ? e.message : String(e);
      status.value = "error";
    }
  }

  async function importFile(file: File | Blob): Promise<ImportResult> {
    importing.value = true;
    try {
      let bytes: Uint8Array;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch {
        return { ok: false, errors: ["Le fichier n'a pas pu être lu."] };
      }
      const result = await importBundle(appDeps.db, bytes, today.value);
      if (result.ok) await load();
      return result;
    } finally {
      importing.value = false;
    }
  }

  async function addEntry(e: JournalEntry): Promise<void> {
    await appDeps.db.journal.put(e);
    journal.value = await appDeps.db.journal.orderBy("date").toArray();
  }

  async function removeEntry(id: string): Promise<void> {
    await appDeps.db.journal.delete(id);
    journal.value = journal.value.filter((e) => e.id !== id);
  }

  /** Seul chemin d'effacement de la séance en cours (le lecteur passe sa propre base). */
  async function discard(target: SportDb = appDeps.db): Promise<void> {
    await target.session.delete("current");
    session.value = null;
  }

  async function setAdjustment(a: Adjustment): Promise<void> {
    await appDeps.db.adjustments.put({ ...a, key: adjustmentKey(a.seance, a.step, a.date) });
    adjustments.value = await appDeps.db.adjustments.toArray();
  }

  async function clearAdjustment(seance: string, step: string, date?: string): Promise<void> {
    await appDeps.db.adjustments.delete(adjustmentKey(seance, step, date));
    adjustments.value = adjustments.value.filter(
      (a) => !(a.seance === seance && a.step === step && a.date === date),
    );
  }

  return {
    bundle,
    importedAt,
    journal,
    adjustments,
    session,
    status,
    loadError,
    importing,
    today,
    currentWeek,
    load,
    refreshToday,
    importFile,
    addEntry,
    removeEntry,
    setAdjustment,
    clearAdjustment,
    discard,
  };
});
