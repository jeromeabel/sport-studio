import { computed, toValue, type MaybeRefOrGetter } from "vue";
import { cardSession, dayCard, type DayCard, type DayMode } from "../../domain/day-card";
import { undeclare } from "../../domain/gestures";
import { dayOf, effectiveItems, itemKey, principalItem, programmeWeek } from "../../domain/week";
import { useAppStore } from "../stores/app";

/**
 * Un jour vu par l'appli : son mode (aujourd'hui, passé, à venir), sa carte, ses éléments et
 * l'élément principal. Le même pour l'accueil, la page d'un jour et la feuille du Calendrier.
 */
export function useDayState(date: MaybeRefOrGetter<string>) {
  const store = useAppStore();
  const day = computed(() => toValue(date));
  const bundle = computed(() => store.bundle);
  const today = computed(() => store.today);
  const programme = computed(() => bundle.value?.programme ?? null);

  const mode = computed<DayMode>(() =>
    day.value === today.value ? "today" : day.value < today.value ? "past" : "future",
  );

  /** Semaine du programme au jour vu ; hors programme, `null` et rien de prévu. */
  const pw = computed<ReturnType<typeof programmeWeek> | null>(() => {
    const p = programme.value;
    if (!p) return null;
    const w = programmeWeek(p, day.value);
    return w.phase === "during" ? w : null;
  });

  /** Séance en cours vue par la carte. */
  const sessionView = computed(() => cardSession(store.session));

  const card = computed<DayCard>(() => {
    const b = bundle.value;
    if (!b) return { state: "empty" };
    return dayCard({
      bundle: b,
      entries: store.journal,
      adjustments: store.adjustments,
      date: day.value,
      today: today.value,
      week: pw.value?.week ?? null,
      session: sessionView.value,
    });
  });

  const cardEntry = computed(() => {
    const c = card.value;
    return c.state === "done" || c.state === "stopped"
      ? store.journal.find((e) => e.id === c.entryId)
      : undefined;
  });
  /** « Fait » déclaré (séance ou activité), avec ou sans note : il se défait. */
  const undoable = computed(() => {
    const e = cardEntry.value;
    if (card.value.state !== "done" || (e?.kind !== "seance" && e?.kind !== "activity"))
      return false;
    return undeclare(e, store.journal, new Date().toISOString()) !== undefined;
  });

  /** Éléments du jour vu (programme ou décalés), hors programme : aucun. */
  const items = computed(() => {
    const b = bundle.value;
    const w = pw.value;
    if (!b || !w) return [];
    return effectiveItems(w.plan.days[dayOf(day.value)], day.value, store.journal, b);
  });
  const mainItem = computed(() => principalItem({ items: items.value }));
  const mainKey = computed(() => (mainItem.value ? itemKey(mainItem.value) : undefined));
  const mainSlug = computed(() =>
    mainItem.value && "seance" in mainItem.value ? mainItem.value.seance : undefined,
  );

  /** Contexte d'un geste sur une séance du jour (date, et programme + semaine s'il y en a). */
  const ctx = (seance: string) => {
    const week = pw.value?.week;
    const slug = programme.value?.slug;
    return {
      date: day.value,
      seance,
      ...(week !== undefined && slug !== undefined && { programme: slug, week }),
    };
  };

  return {
    date: day,
    mode,
    pw,
    card,
    cardEntry,
    undoable,
    items,
    mainItem,
    mainKey,
    mainSlug,
    ctx,
  };
}

export type DayState = ReturnType<typeof useDayState>;
