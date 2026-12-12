import { computed } from "vue";
import { useRoute } from "vue-router";
import { isDate } from "../../domain/week";
import { useAppStore } from "../stores/app";

/**
 * Jour vu par `?date=AAAA-MM-JJ` (défaut, ou date invalide : aujourd'hui) et son mode.
 * `?jour=` est accepté comme alias (lot 14b) ; l'appli n'écrit que `?date=`.
 */
export function useViewedDate() {
  const route = useRoute();
  const store = useAppStore();
  const date = computed(() => {
    const q = route.query.date ?? route.query.jour;
    return typeof q === "string" && isDate(q) ? q : store.today;
  });
  const mode = computed<"today" | "past" | "future">(() =>
    date.value === store.today ? "today" : date.value < store.today ? "past" : "future",
  );
  /** Après un geste : la page du jour vu, l'accueil si c'est aujourd'hui. */
  const back = computed(() =>
    mode.value === "today"
      ? { name: "home" as const }
      : { name: "day" as const, params: { date: date.value } },
  );
  return { date, mode, back };
}
