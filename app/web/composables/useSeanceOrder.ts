import { useStorage } from "@vueuse/core";
import type { SeanceOrder } from "../../domain/hub";

/** Ordre de la grille « Séances » (lot 20), retenu sur le téléphone. */
export function useSeanceOrder() {
  return useStorage<SeanceOrder>("ordre-seances", "programme");
}
