import { computed } from "vue";
import type { CalInput } from "../../domain/calendar";
import { cardSession } from "../../domain/day-card";
import { useAppStore } from "../stores/app";

/** Entrée des calculs du calendrier depuis le magasin ; `null` sans bundle. */
export function useCalendarInput() {
  const store = useAppStore();
  return computed<CalInput | null>(() =>
    store.bundle
      ? {
          bundle: store.bundle,
          entries: store.journal,
          adjustments: store.adjustments,
          today: store.today,
          session: cardSession(store.session),
        }
      : null,
  );
}
