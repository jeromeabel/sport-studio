import { useStorage } from "@vueuse/core";

export type TimerStyle = "chiffres" | "anneau";

export const TIMER_STYLES: { id: TimerStyle; label: string }[] = [
  { id: "chiffres", label: "Chiffres" },
  { id: "anneau", label: "Anneau" },
];

/**
 * « Minuteur : Chiffres / Anneau » (lot 14c) : grands chiffres et fine barre par défaut ; l'anneau
 * reste au choix. Une valeur inconnue en mémoire vaut « chiffres ».
 */
export function useTimerPref() {
  return useStorage<TimerStyle>("minuteur", "chiffres");
}
