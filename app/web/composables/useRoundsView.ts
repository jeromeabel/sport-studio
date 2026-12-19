import { useStorage } from "@vueuse/core";

/** Affichage d'une séance en tours (lot 20) : la liste du tour, ou l'exercice en grande image. */
export type RoundsView = "liste" | "image";

export const ROUNDS_VIEWS: { id: RoundsView; label: string }[] = [
  { id: "liste", label: "Liste" },
  { id: "image", label: "Grande image" },
];

export function useRoundsView() {
  return useStorage<RoundsView>("affichage-tours", "liste");
}
