import { useStorage } from "@vueuse/core";
import type { Ref } from "vue";

export type CalendarMode = "mois" | "liste";

/** Vue du calendrier mémorisée ; toute valeur stockée inconnue retombe sur « mois ». */
export function useCalendarView(): Ref<CalendarMode> {
  return useStorage<CalendarMode>("calendrier-vue", "mois", undefined, {
    serializer: {
      read: (raw) => (raw === "liste" ? "liste" : "mois"),
      write: (v) => v,
    },
  });
}
