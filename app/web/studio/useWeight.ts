import { computed, onMounted, ref } from "vue";
import type { Fiche } from "../../domain/fiche";
import { weighIns } from "../../domain/fiche";
import type { JournalEntry } from "../../domain/journal";
import { goalTest } from "../../domain/objectif-view";
import { weightLines } from "../../domain/weight-chart";
import { useMoi } from "./moi";
import { useStudioStore } from "./store";

/** Pesées (la plus récente en premier) et lignes de la courbe : test du poids et objectif qui le suit. */
export function useWeight(
  fiche: () => Pick<Fiche, "pesees"> | null,
  entries: () => JournalEntry[] | null,
) {
  const store = useStudioStore();
  const moi = useMoi();
  /** Les lignes changent l'échelle : la courbe attend de les connaître, sinon elle saute. */
  const loaded = ref(false);
  const ready = computed(() => loaded.value && (store.state !== null || store.error !== null));
  onMounted(async () => {
    if (!moi.objectifsNote) await moi.load("objectifs");
    loaded.value = true;
  });
  const points = computed(() => {
    const f = fiche();
    if (!f) return [];
    // Une pesée en cours de correction peut n'avoir ni date ni poids.
    return weighIns({ pesees: f.pesees.filter((p) => p.date && p.kg) }, entries() ?? []);
  });
  const lines = computed(() => {
    const reperes = store.state?.studio.reperes ?? [];
    const goals = moi.objectifsNote?.data?.objectifs ?? [];
    const goal = goals.find((o) => goalTest(o, reperes)?.kind === "poids") ?? null;
    const test = goal ? goalTest(goal, reperes) : (reperes.find((r) => r.kind === "poids") ?? null);
    return weightLines(test, goal);
  });
  return { points, lines, ready };
}
