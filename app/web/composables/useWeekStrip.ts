import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from "vue";
import { dayCell, type MarkSubject } from "../../domain/calendar";
import { cardSession } from "../../domain/day-card";
import { dayOf, isDate, weekDates } from "../../domain/week";
import type { StripDay } from "@/components/WeekStrip.vue";
import { activityIcon, seanceDotIcon } from "../lib/seance-icons";
import { useAppStore } from "../stores/app";

const iconOf = (s: MarkSubject | null) =>
  !s ? null : s.kind === "seance" ? seanceDotIcon(s.type) : activityIcon(s.activity);

/** Bande de la semaine de `date` : marque et icône de chaque jour, mêmes règles que le calendrier. */
export function useWeekStrip(date: MaybeRefOrGetter<string>): ComputedRef<StripDay[]> {
  const store = useAppStore();
  return computed<StripDay[]>(() => {
    const b = store.bundle;
    const base = toValue(date);
    // Date invalide (page en cours de départ) : pas de bande plutôt qu'une erreur de rendu.
    if (!b || !isDate(base)) return [];
    const input = {
      bundle: b,
      entries: store.journal,
      adjustments: store.adjustments,
      today: store.today,
      session: cardSession(store.session),
    };
    return weekDates(base).map((d) => {
      const key = dayOf(d);
      const { mark, subject } = dayCell(input, d);
      return {
        key,
        date: d,
        letter: key.slice(0, 1),
        num: Number(d.slice(8, 10)),
        isToday: d === store.today,
        icon: iconOf(subject),
        mark,
      };
    });
  });
}
