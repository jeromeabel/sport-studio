import { inject, ref, type Ref } from "vue";
import {
  matchedRouteKey,
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  type RouteLocationNormalized,
} from "vue-router";
import { useEventListener } from "@vueuse/core";
import type { ApiResult } from "./api";
import { useStudioStore } from "./store";

export type ApiFailure = Extract<ApiResult<unknown>, { ok: false }>;

export const LEAVE_MESSAGE = "Modifications non enregistrées. Quitter quand même ?";
export const COMMENTS_MESSAGE =
  "Le frontmatter de cette note contient des commentaires YAML : ils seront perdus. Enregistrer quand même ?";

/**
 * Garde de sortie : formulaire modifié → confirmation avant de changer de page, et
 * `beforeunload` (fermer l'onglet, recharger). `leave` couvre les navigations voulues
 * (après une création ou une suppression), qui ne demandent rien. `pass` laisse passer sans
 * rien demander les destinations qui ne perdent rien (détour séance → exercice, brouillon gardé).
 */
export function useLeaveGuard(
  dirty: Readonly<Ref<boolean>>,
  pass: (to: RouteLocationNormalized) => boolean = () => false,
) {
  let released = false;
  const allow = (to: RouteLocationNormalized) =>
    released || !dirty.value || pass(to) || window.confirm(LEAVE_MESSAGE);
  // Hors d'un RouterView (tests qui montent l'éditeur seul), vue-router ignorerait les gardes
  // en avertissant : on ne les pose que sous une route.
  if (inject(matchedRouteKey, null)) {
    onBeforeRouteLeave(allow);
    onBeforeRouteUpdate(allow);
  }
  useEventListener(window, "beforeunload", (e: BeforeUnloadEvent) => {
    if (!released && dirty.value) e.preventDefault();
  });

  async function leave<T>(go: () => Promise<T>): Promise<T> {
    released = true;
    try {
      return await go();
    } finally {
      released = false;
    }
  }
  return { leave };
}

/** État commun des éditeurs de note : erreurs d'API, conflit (409), garde de sortie. */
export function useNoteEditor(opts: {
  creating: Readonly<Ref<boolean>>;
  dirty: Readonly<Ref<boolean>>;
  /** Message principal d'un échec (hors 409). */
  describe: (res: ApiFailure) => string;
  /** Destinations sans confirmation (voir `useLeaveGuard`). */
  pass?: (to: RouteLocationNormalized) => boolean;
}) {
  const store = useStudioStore();
  const busy = ref(false);
  const conflict = ref(false);
  const message = ref<string | null>(null);
  const errors = ref<string[]>([]);
  const fields = ref<Record<string, string>>({});

  function resetErrors(): void {
    message.value = null;
    errors.value = [];
    fields.value = {};
  }

  /** Erreur d'API → bandeau (409), champs, liste ou message. */
  function showFailure(res: ApiFailure): void {
    if (res.status === 409 && !opts.creating.value) {
      conflict.value = true;
      void store.load();
      return;
    }
    fields.value = res.fields ?? {};
    errors.value = res.errors ?? [];
    message.value = opts.describe(res);
  }

  /** Les commentaires YAML du frontmatter sont perdus à l'enregistrement : on demande. */
  const confirmComments = (path: string) =>
    opts.creating.value || !store.state?.comments[path] || window.confirm(COMMENTS_MESSAGE);

  return {
    busy,
    conflict,
    message,
    errors,
    fields,
    resetErrors,
    showFailure,
    confirmComments,
    ...useLeaveGuard(opts.dirty, opts.pass),
  };
}
