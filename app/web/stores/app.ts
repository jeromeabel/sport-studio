import { defineStore } from "pinia";
import { computed, ref, shallowRef, toRaw } from "vue";
import { BundleSchema, type Bundle } from "../../domain/bundle";
import { pruneAdjustments, type Adjustment } from "../../domain/dose-view";
import { markRemoved, undeclare } from "../../domain/gestures";
import {
  isLive,
  liveEntries,
  type ActivityEntry,
  type JournalEntry,
  type SeanceEntry,
} from "../../domain/journal";
import { settle } from "../../domain/settle";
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
export const appDeps: { db: SportDb; today: () => string; checkMs: number } = {
  db: defaultDb,
  today: () => localToday(),
  /** Lecteur : le temps que le rond d'une série reste coché avant la suite (0 dans les tests). */
  checkMs: 400,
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
  /** Entrées effacées : seulement pour savoir si un effacement reste à exporter. */
  const removedEntries = ref<JournalEntry[]>([]);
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
        await appDeps.db.adjustments.bulkDelete(
          gone.map((a) => adjustmentKey(a.seance, a.step, a.date)),
        );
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
    if (status.value !== "ready") return;
    adjustments.value = await pruneStale(adjustments.value);
    await settleSession();
  }

  /**
   * Écrit une entrée de séance (fin, arrêt). Même id = même séance (reprise après arrêt) : la note
   * et la douleur déjà ajoutées depuis l'accueil sont gardées.
   */
  async function saveSessionEntry(e: SeanceEntry): Promise<void> {
    const prev = journal.value.find((x) => x.id === e.id);
    // Reprise après arrêt : même entrée réécrite, datée de sa mise à jour.
    const keep =
      prev?.kind === "seance"
        ? {
            ...(prev.note !== "" && { note: prev.note }),
            ...(prev.pain !== undefined && { pain: prev.pain }),
            updatedAt: new Date().toISOString(),
          }
        : {};
    await addEntry({ ...e, ...keep });
  }

  /**
   * Séance trouvée finie (appli tuée à la fin) ou d'un jour passé : écrite seule puis jetée. Une
   * écriture qui échoue laisse la séance en base : on réessaiera au prochain chargement.
   */
  async function settleSession(): Promise<void> {
    // Brut : IndexedDB ne clone pas les proxys réactifs.
    const row = session.value ? toRaw(session.value) : null;
    if (!row) return;
    const { entry, discard: drop } = settle(row, today.value, Date.now());
    try {
      if (entry) await saveSessionEntry(entry);
      if (drop) await discard();
    } catch {
      // Séance gardée telle quelle.
    }
  }

  /** Seul point de filtre des entrées effacées. */
  async function readJournal(db: SportDb = appDeps.db): Promise<JournalEntry[]> {
    const all = await db.journal.orderBy("date").toArray();
    removedEntries.value = all.filter((e) => !isLive(e));
    return liveEntries(all);
  }

  async function load(): Promise<void> {
    const { db } = appDeps;
    try {
      today.value = appDeps.today();
      const row = await db.bundle.get("current");
      bundle.value = row ? normalize(row.bundle) : null;
      importedAt.value = row?.importedAt ?? null;
      journal.value = await readJournal(db);
      adjustments.value = await pruneStale(await db.adjustments.toArray());
      session.value = (await db.session.get("current")) ?? null;
      loadError.value = null;
      status.value = "ready";
      await settleSession();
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
    journal.value = await readJournal();
  }

  /** Plusieurs entrées d'un coup (une transaction), puis relecture. */
  async function saveEntries(entries: JournalEntry[]): Promise<void> {
    await appDeps.db.journal.bulkPut(entries);
    journal.value = await readJournal();
  }

  /** Relecture après une écriture faite ailleurs (bilan : séance et relevé d'une transaction). */
  async function refreshJournal(db: SportDb = appDeps.db): Promise<void> {
    journal.value = await readJournal(db);
  }

  /** Tout le journal, effacements compris : pour l'export et le dossier de synchronisation. */
  function exportEntries(): Promise<JournalEntry[]> {
    return appDeps.db.journal.orderBy("date").toArray();
  }

  /** Marque l'entrée effacée, sans la supprimer : sinon l'ordinateur garderait un « Fait » annulé. */
  async function removeEntry(id: string): Promise<void> {
    const e = await appDeps.db.journal.get(id);
    if (e) await appDeps.db.journal.put(markRemoved(e, new Date().toISOString()));
    journal.value = await readJournal();
  }

  /** Défait un « Fait » : la note d'abord (gardée au jour), puis l'entrée s'efface. */
  async function undoDone(e: SeanceEntry | ActivityEntry): Promise<void> {
    const undone = undeclare(e, journal.value, new Date().toISOString());
    if (!undone) return;
    if (undone.keep) await addEntry(undone.keep);
    await removeEntry(undone.remove);
  }

  /** Seul chemin d'effacement de la séance en cours (le lecteur passe sa propre base). */
  async function discard(target: SportDb = appDeps.db): Promise<void> {
    // D'abord le store : le lecteur ouvert lâche la séance avant l'effacement en base.
    session.value = null;
    await target.session.delete("current");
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
    saveEntries,
    refreshJournal,
    exportEntries,
    removedEntries,
    saveSessionEntry,
    removeEntry,
    undoDone,
    setAdjustment,
    clearAdjustment,
    discard,
  };
});
