import { computed, onScopeDispose, toRaw, toValue, watch, type MaybeRefOrGetter } from "vue";
import { useRoute, useRouter, type LocationQuery } from "vue-router";
import type { Seance } from "../../domain/schema";
import type { ListContext } from "../../domain/seance-list";
import { useDesk } from "./desk";
import { listContext } from "./list-context";
import { seancePayload } from "./seance";
import { useSeanceDrafts } from "./seance-drafts";
import { useStudioStore } from "./store";
import { useStudioToday } from "./useStudioToday";

/** Ce que montre le volet de droite ; il se lit dans l'adresse, donc Retour le ferme. */
export type SeancePaneState = { kind: "step"; id: string } | { kind: "add"; phase: number } | null;

export function readSeancePane(query: LocationQuery, seance: Seance | null): SeancePaneState {
  if (!seance) return null;
  const id = query.etape;
  if (typeof id === "string" && seance.phases.some((p) => p.steps.some((s) => s.id === id)))
    return { kind: "step", id };
  if (typeof query.ajout !== "string" || !/^\d+$/.test(query.ajout)) return null;
  const phase = Number(query.ajout);
  return seance.phases[phase] ? { kind: "add", phase } : null;
}

const paneQuery = (p: NonNullable<SeancePaneState>): Record<string, string> =>
  p.kind === "step" ? { etape: p.id } : { ajout: String(p.phase) };

/** L'état de la page Séance : appelé une fois par la page. */
export function useSeancePage(slug: MaybeRefOrGetter<string>) {
  const store = useStudioStore();
  const drafts = useSeanceDrafts();
  const desk = useDesk();
  const route = useRoute();
  const router = useRouter();
  const today = useStudioToday();

  drafts.live = true;
  watch(
    [() => toValue(slug), () => store.state],
    ([s], [before]) => {
      if (before && before !== s) drafts.flushQuietly();
      drafts.open(s);
      // La coquille (téléphone, Ctrl+S, Ctrl+Z) lit la séance ouverte ici.
      desk.open(s);
      // Commencé sur l'ancien écran : ici rien n'attend « Enregistrer ».
      if (before !== s && drafts.isDirty(s) && drafts.status(s) !== "error") void drafts.flush(s);
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    drafts.flushQuietly();
    drafts.live = false;
  });

  const seance = computed<Seance | null>(() => {
    const e = drafts.get(toValue(slug));
    if (!e) return null;
    const { data, body } = seancePayload(toRaw(e.draft.form));
    return { ...data, slug: e.slug, notes: body } as Seance;
  });
  /** Le plan enregistré, avec la séance telle qu'elle est à l'écran. */
  const context = computed<ListContext | null>(() => {
    const c = listContext(store.state, today.value);
    const s = seance.value;
    if (!c || !s) return null;
    const known = c.seances.some((x) => x.slug === s.slug);
    return {
      ...c,
      seances: known ? c.seances.map((x) => (x.slug === s.slug ? s : x)) : [...c.seances, s],
    };
  });

  const pane = computed(() => readSeancePane(route.query, seance.value));
  let opener: HTMLElement | null = null;
  function open(p: NonNullable<SeancePaneState>): void {
    const from = document.activeElement;
    if (from instanceof HTMLElement && !from.closest("[data-testid=seance-pane]")) opener = from;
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
      // Exercice retiré : sa rangée n'est plus là, le focus revient au titre.
      const back = opener?.isConnected
        ? opener
        : document.querySelector<HTMLElement>("[data-seance-title]");
      if (!at || at === document.body) back?.focus({ preventScroll: true });
      opener = null;
    },
    { flush: "post" },
  );

  return { seance, context, pane, open, close };
}
