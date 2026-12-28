import { ref } from "vue";
import type { ReleveEntry, Sides } from "../../domain/journal";
import { markRemoved } from "../../domain/gestures";
import { newPalier, releveAt, releveChanges, type RepereView } from "../../domain/reperes";
import { useAppStore } from "../stores/app";
import { useCelebrationStore } from "../stores/celebration";

/**
 * Noter, corriger ou effacer le résultat d'un test (lot 17) : seul endroit qui l'enregistre.
 * Un résultat existe déjà aujourd'hui : « Noter » s'ouvre en correction de celui-ci, tant que la date
 * reste la sienne ; une autre date ajoute un résultat. Toucher une ligne d'historique le déplace.
 */
export function useReleve() {
  const store = useAppStore();
  const celebration = useCelebrationStore();
  const view = ref<RepereView>();
  const editing = ref<ReleveEntry>();
  // Trouvé tout seul à l'ouverture, pas choisi dans l'historique.
  const implicit = ref(false);

  function open(v: RepereView, e?: ReleveEntry): void {
    view.value = v;
    editing.value = e ?? releveAt(store.journal, v.repere.slug, store.today);
    implicit.value = !e && !!editing.value;
  }
  function close(): void {
    view.value = undefined;
    editing.value = undefined;
    implicit.value = false;
  }

  async function save(p: {
    value: number;
    date: string;
    sides?: Sides;
    time?: string;
    fasting?: true;
    note?: string;
  }): Promise<void> {
    const repere = view.value?.repere;
    // La feuille se ferme dès l'émission : lire l'état avant l'attente.
    const found = editing.value;
    const correcting = implicit.value && found?.date !== p.date ? undefined : found;
    if (!repere) return;
    // Corriger garde le mode et la quantité du relevé : un déclaré ne devient pas un palier atteint.
    // « Je ne sais pas » ou « Passé » corrigé par une vraie valeur : c'est un résultat, sans mode.
    const mode =
      correcting?.mode && (correcting.mode === "declare" || (p.value === 0 && !p.sides))
        ? correcting.mode
        : undefined;
    const changes = releveChanges({
      repere,
      ...p,
      ...(correcting && {
        editing: correcting,
        ...(mode && { mode }),
        ...(correcting.amount !== undefined && { amount: correcting.amount }),
      }),
      now: new Date().toISOString(),
    });
    await store.saveEntries(changes);
    const saved = changes[0]!;
    if (!correcting && p.date === store.today && newPalier(repere, store.journal, saved.id))
      celebration.show(saved.id);
  }

  async function remove(): Promise<void> {
    const e = editing.value;
    if (!e) return;
    await store.saveEntries([markRemoved(e, new Date().toISOString())]);
  }

  return { view, editing, open, close, save, remove };
}
