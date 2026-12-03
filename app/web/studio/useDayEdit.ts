import { computed, ref, watch, type Ref } from "vue";
import type { Day, DayItem, Programme, Seance } from "../../domain/schema";
import { dayOf } from "../../domain/week";
import { dayPanelModel } from "./day";
import type { PhoneTarget } from "./phone";
import { addDayItem, removeDayItem, setDayMain, setDayNote } from "./programme";

type Days = Programme["blocks"][number]["days"];

/**
 * Panneau du jour d'un programme en cours d'édition (accueil du studio, éditeur de programme).
 * Aujourd'hui s'ouvre d'office une fois `ready` vrai, s'il est ouvrable ; à minuit, le jour ouvert
 * d'office suit tant qu'il n'est ni changé à la main ni modifié. Le jour ouvert vise le téléphone.
 */
export function useDayEdit(o: {
  /** Programme vu (formulaire en cours) ; `null` tant qu'il n'existe pas. */
  programme: () => Programme | null | undefined;
  seances: () => Seance[];
  /** Blocs du formulaire, édités en place. */
  blocks: () => { days: Days }[];
  today: Readonly<Ref<string>>;
  dirty: Readonly<Ref<boolean>>;
  phoneTarget: Ref<PhoneTarget>;
  /** Source surveillée : vraie (non nulle) une fois les données arrivées. */
  ready: () => unknown;
  /** Un jour qui peut s'ouvrir d'office. */
  canOpen: (date: string) => boolean;
}) {
  const openDate = ref<string | null>(null);
  let defaulted = false;
  watch(
    o.ready,
    (r) => {
      if (defaulted || !r) return;
      defaulted = true;
      if (o.canOpen(o.today.value)) openDate.value = o.today.value;
    },
    { immediate: true },
  );
  watch(o.today, (t, old) => {
    if (openDate.value !== old || o.dirty.value) return;
    openDate.value = o.canOpen(t) ? t : null;
  });
  watch(
    openDate,
    (date) => (o.phoneTarget.value = date ? { kind: "jour", date } : { kind: "accueil" }),
    { immediate: true },
  );

  const panel = computed(() => {
    const p = o.programme();
    return p && openDate.value
      ? dayPanelModel(p, o.seances(), openDate.value, o.today.value)
      : null;
  });

  function editDay(f: (days: Days, day: Day) => Days): void {
    const m = panel.value;
    const block = m ? o.blocks()[m.blockIndex] : undefined;
    if (!block || !openDate.value) return;
    block.days = f(block.days, dayOf(openDate.value));
  }

  return {
    openDate,
    panel,
    setMain: (seance: string) => editDay((days, day) => setDayMain(days, day, seance)),
    addOptional: (item: DayItem) => editDay((days, day) => addDayItem(days, day, item)),
    removeOptional: (index: number) => editDay((days, day) => removeDayItem(days, day, index)),
    setNote: (note: string) => editDay((days, day) => setDayNote(days, day, note)),
  };
}
