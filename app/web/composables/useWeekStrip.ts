import { computed, ref, toValue, watch, type ComputedRef, type MaybeRefOrGetter } from "vue";
import { addDays, dayCell, type MarkSubject } from "../../domain/calendar";
import { cardSession } from "../../domain/day-card";
import { dayMonth } from "../../domain/home";
import { dayOf, isDate, mondayOf, weekDates } from "../../domain/week";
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

/**
 * Bande qui se feuillette par semaine (lot 20) : glisser change la semaine montrée, jamais la page.
 * `label` : « Semaine du … » hors de la semaine de `date`, sinon `null`.
 */
export function useWeekNav(date: MaybeRefOrGetter<string>) {
  const offset = ref(0);
  watch(
    () => toValue(date),
    () => (offset.value = 0),
  );
  const base = computed(() => {
    const d = toValue(date);
    return isDate(d) ? addDays(d, offset.value * 7) : d;
  });
  return {
    days: useWeekStrip(base),
    label: computed(() =>
      offset.value === 0 ? null : `Semaine du ${dayMonth(mondayOf(base.value))}`,
    ),
    shift: (by: number) => (offset.value += by),
    reset: () => (offset.value = 0),
  };
}
