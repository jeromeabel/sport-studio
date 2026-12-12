import { defineStore } from "pinia";
import { ref } from "vue";

/** Durée du bandeau « Annuler » : 6 s, remises à zéro à chaque nouvelle déclaration. */
export const UNDO_MS = 6000;

/**
 * Dernière déclaration annulable (« Déjà fait » sur la fiche, « Fait » d'une pause) : l'accueil
 * montre le bandeau « Annuler » même si le geste a été fait sur un autre écran.
 */
export const useUndoStore = defineStore("undo", () => {
  const current = ref<{ id: string; text: string } | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function clear(): void {
    clearTimeout(timer);
    current.value = null;
  }
  function show(id: string, text: string): void {
    clearTimeout(timer);
    current.value = { id, text };
    timer = setTimeout(clear, UNDO_MS);
  }
  return { current, show, clear };
});
