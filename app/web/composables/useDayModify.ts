import { computed, ref } from "vue";
import { dropEntry, firstFreeDay, moveEntry, tomorrowTarget } from "../../domain/gestures";
import type { ActivityEntry } from "../../domain/journal";
import { modifyChoices, type ModifyChoice } from "../../domain/modify";
import { useAppStore } from "../stores/app";
import type { DayState } from "./useDayState";

/**
 * « Modifier » d'un jour (n'importe lequel) : les choix de la feuille et leur geste, sur l'élément
 * principal du jour. `onOther` ouvre la page des choix (« Changer ») ; `onEffort` la feuille d'une
 * activité faite (durée, distance) : sans lui, ce choix n'est pas proposé.
 */
export function useDayModify(
  state: DayState,
  opts: { onOther: () => void; onEffort?: (entry: ActivityEntry) => void },
) {
  const store = useAppStore();
  const open = ref(false);
  const busy = ref(false);

  async function once(fn: () => Promise<unknown>): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    try {
      await fn();
    } finally {
      busy.value = false;
    }
  }

  /**
   * Élément que la feuille « Modifier » vise (slug de séance ou identifiant d'activité) : le
   * principal du jour, ou la séance qu'une activité faite remplace et qui n'est pas déjà reportée.
   */
  const modifyKey = computed(() => {
    const c = state.card.value;
    if (c.state !== "done") return state.mainKey.value;
    const e = state.cardEntry.value;
    // Une activité principale remplacée ne se reporte pas : c'est un geste de séance.
    if (e?.kind !== "activity" || state.mainSlug.value === undefined) return undefined;
    const date = state.date.value;
    const moved = store.journal.some(
      (x) =>
        x.kind === "imprevu" && x.date === date && x.seance === e.replaces && x.choice === "moved",
    );
    return moved ? undefined : e.replaces;
  });

  const choices = computed<ModifyChoice[]>(() => {
    const b = store.bundle;
    const { state: cardState } = state.card.value;
    if (!b || cardState === "empty" || cardState === "running") return [];
    const key = modifyKey.value;
    const at =
      key !== undefined
        ? {
            bundle: b,
            date: state.date.value,
            today: store.today,
            seance: key,
            entries: store.journal,
          }
        : undefined;
    const to = at && firstFreeDay(at);
    // Demain se dit d'aujourd'hui seulement : un jour à venir ne recule pas.
    const e = state.cardEntry.value;
    const done = opts.onEffort && e?.kind === "activity" ? e : undefined;
    const tomorrow = at && state.mode.value === "today" ? tomorrowTarget(at) : undefined;
    return modifyChoices({
      state: cardState,
      mode: state.mode.value,
      today: store.today,
      target: key !== undefined,
      ...(to !== undefined && { moveTo: to }),
      ...(tomorrow !== undefined && { tomorrow }),
      undoable: state.undoable.value,
      ...(done && { effort: done.activity === "footing" ? "distance" : "duration" }),
    });
  });

  /**
   * Un seul choix : pas de feuille à une ligne. « Changer » mène à la page des choix ; une activité
   * faite ouvre sa durée (et sa distance), qui porte aussi « Pas fait ».
   */
  function modify(): void {
    const [only, ...others] = choices.value;
    const alone = others.every((c) => only?.id === "effort" && c.id === "undeclare");
    if (alone && (only?.id === "change" || only?.id === "effort")) void pick(only);
    else open.value = true;
  }

  async function pick(choice: ModifyChoice): Promise<void> {
    const c = state.card.value;
    const slug = modifyKey.value;
    switch (choice.id) {
      case "change":
        return opts.onOther();
      case "effort": {
        const e = state.cardEntry.value;
        if (e?.kind === "activity") opts.onEffort?.(e);
        return;
      }
      case "restore":
        if (c.state === "dropped" || c.state === "moved")
          return once(() => store.removeEntry(c.imprevuId));
        return;
      case "undeclare": {
        // « Pas fait » : la note d'abord (gardée au jour), puis l'entrée s'efface.
        const e = state.cardEntry.value;
        if (c.state !== "done" || (e?.kind !== "seance" && e?.kind !== "activity")) return;
        return once(() => store.undoDone(e));
      }
      case "drop":
        if (slug !== undefined) return once(() => store.addEntry(dropEntry(state.ctx(slug))));
        return;
      case "move":
        if (slug !== undefined)
          return once(() => store.addEntry(moveEntry({ ...state.ctx(slug), to: choice.to })));
    }
  }

  return { open, choices, modify, pick };
}
