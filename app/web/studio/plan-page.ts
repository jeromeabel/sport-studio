import { computed, onScopeDispose, ref, toRaw, toValue, watch, type MaybeRefOrGetter } from "vue";
import { useRoute, useRouter, type LocationQuery } from "vue-router";
import { weekCoverage } from "../../domain/coverage";
import { groupAlerts, planAlerts, splitAlerts } from "../../domain/plan-alerts";
import { planGrid, type PlanContext } from "../../domain/plan-grid";
import { resolveSchedule } from "../../domain/programme";
import { DAYS, MUSCLES, type Day, type Muscle } from "../../domain/schema";
import { DAY_NAME, formProgramme } from "./programme";
import { draftForm, useProgrammeDrafts } from "./programme-drafts";
import { useStudioStore } from "./store";

/** Ce que montre le volet de droite ; il se lit dans l'adresse, donc Retour le ferme. */
export type Pane =
  { kind: "jour"; week: number; day: Day } | { kind: "regles" } | { kind: "reglages" } | null;

export function readPane(query: LocationQuery, weeks: number): Pane {
  if (query.volet === "regles" || query.volet === "reglages") return { kind: query.volet };
  if (query.volet !== "jour") return null;
  const day = DAYS.find((d) => DAY_NAME[d] === query.jour);
  const week = typeof query.semaine === "string" ? Number(query.semaine) : NaN;
  if (!day || !Number.isInteger(week) || week < 1 || week > weeks) return null;
  return { kind: "jour", week, day };
}

export function paneQuery(p: Pane): Record<string, string> {
  if (!p) return {};
  if (p.kind !== "jour") return { volet: p.kind };
  return { volet: "jour", semaine: String(p.week), jour: DAY_NAME[p.day] };
}

export type StrengthDays = { count: number; muscles: { muscle: Muscle; days: Day[] }[] };

/**
 * Les parties du corps en force, par nombre de jours : un jour compte s'il fait travailler le
 * muscle au premier plan au moins une semaine sur deux. Le dernier groupe (0) = pas de force.
 */
export function strengthDays(c: PlanContext): StrengthDays[] {
  const { weeks } = resolveSchedule(c.programme, c.seances);
  const seen = new Map<string, number>();
  for (const w of weeks)
    for (const m of weekCoverage(w, c.seances, c.exercises).muscles)
      for (const day of DAYS)
        if (m.days[day] === "principal") {
          const key = `${m.muscle}/${day}`;
          seen.set(key, (seen.get(key) ?? 0) + 1);
        }
  const rows = MUSCLES.map((muscle) => ({
    muscle,
    days: DAYS.filter(
      (day) => (seen.get(`${muscle}/${day}`) ?? 0) * 2 >= Math.max(1, weeks.length),
    ),
  }));
  return [...new Set(rows.map((r) => r.days.length))]
    .sort((a, b) => b - a)
    .map((count) => ({ count, muscles: rows.filter((r) => r.days.length === count) }));
}

/** L'état de la page Plan : appelé une fois par la page, passé aux composants. */
export function usePlanPage(slug: MaybeRefOrGetter<string>) {
  const store = useStudioStore();
  const drafts = useProgrammeDrafts();
  const route = useRoute();
  const router = useRouter();

  drafts.live = true;
  watch(
    [() => toValue(slug), () => store.state],
    ([s], [before]) => {
      if (before && before !== s) drafts.flushQuietly();
      drafts.open(s);
      // Commencé sur l'ancienne page : ici rien n'attend « Enregistrer ».
      if (before !== s && drafts.isDirty(s) && drafts.status(s) !== "error") void drafts.flush(s);
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    drafts.flushQuietly();
    drafts.live = false;
  });

  const context = computed<PlanContext | null>(() => {
    const e = drafts.entry;
    if (!e || !store.state) return null;
    const { seances, exercises } = toRaw(store.state).studio;
    return { programme: formProgramme(draftForm(e.draft), e.slug), seances, exercises };
  });
  const grid = computed(() => context.value && planGrid(context.value));
  const alerts = computed(() => {
    if (!context.value || !store.state) return [];
    const all = planAlerts(context.value, toRaw(store.state).regles.items);
    return groupAlerts(splitAlerts(all, context.value.programme.voulu ?? []).open);
  });

  const pane = computed(() => readPane(route.query, context.value?.programme.weeks ?? 0));
  let opener: HTMLElement | null = null;
  function open(p: Pane): void {
    if (!p) return close();
    const from = document.activeElement;
    if (from instanceof HTMLElement && !from.closest("[data-testid=plan-pane]")) opener = from;
    // Un volet déjà ouvert change de sujet sans empiler : Retour le ferme toujours.
    void router[pane.value ? "replace" : "push"]({ query: paneQuery(p) });
  }
  function close(): void {
    const bare = router.resolve({ path: route.path }).fullPath;
    if (window.history.state?.back === bare) router.back();
    else void router.replace({ query: {} });
  }
  watch(
    pane,
    (p) => {
      if (p) return;
      const at = document.activeElement;
      if ((!at || at === document.body) && opener?.isConnected) opener.focus();
      opener = null;
    },
    { flush: "post" },
  );

  const goal = ref<string | null>(null);
  return { context, grid, alerts, pane, open, close, goal };
}
