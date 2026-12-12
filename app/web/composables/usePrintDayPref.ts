import { useStorage } from "@vueuse/core";

/**
 * « Bouton Imprimer sur chaque jour » (lot 14f) : coupé par défaut, la page d'un jour ne propose
 * pas sa fiche. Paramètres → Impression → « Fiche du jour » reste toujours là.
 */
export function usePrintDayPref() {
  return useStorage<boolean>("imprimer-jour", false);
}
