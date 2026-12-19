import { computed } from "vue";
import {
  useRoute,
  useRouter,
  type RouteLocationNormalized,
  type RouteLocationRaw,
  type Router,
  type RouterHistory,
} from "vue-router";
import { dayHeading } from "../../domain/home";
import { isDate } from "../../domain/week";
import { useAppStore } from "../stores/app";

const isoDate = (v: unknown): string | null => (typeof v === "string" && isDate(v) ? v : null);

/** Parent logique d'une page, quand l'historique ne dit rien (ouverte à froid). */
export function parentOf(
  route: Pick<RouteLocationNormalized, "params" | "query"> & { name?: unknown },
  today: string,
): RouteLocationRaw {
  switch (route.name) {
    case "tests":
    case "notes":
      return { name: "suivi" };
    case "test":
      return { name: "tests" };
    case "entry":
      return { name: "day", params: { date: String(route.params.date) } };
    case "seance":
    case "autre": {
      const date = isoDate(route.query.date ?? route.query.jour);
      return date && date !== today ? { name: "day", params: { date } } : { name: "home" };
    }
    case "exercice":
      return { name: "seances" };
    default:
      return { name: "home" };
  }
}

const LABELS: Record<string, string> = {
  home: "Accueil",
  suivi: "Progrès",
  tests: "Mes tests",
  test: "Test",
  notes: "Mes notes",
  seances: "Séances",
  programme: "Programme",
  settings: "Paramètres",
  seance: "Séance",
  exercice: "Exercice",
  entry: "Entrée",
  autre: "Autre séance",
};

/** Nom de la page visée (« Mardi 1 » pour un jour). */
export function backLabel(router: Router, target: RouteLocationRaw | string): string {
  const r = router.resolve(target);
  if (r.name === "day") return dayHeading(String(r.params.date), "");
  return LABELS[String(r.name)] ?? "Retour";
}

/**
 * Page précédente selon l'historique, sinon `null`. Depuis vue-router 5.7, `state` n'est plus dans le
 * type de `options.history`, mais les historiques de `createWeb(Hash)History` le portent toujours.
 */
export const previous = (router: Router): string | null => {
  const b = (router.options.history as RouterHistory).state.back;
  return typeof b === "string" ? b : null;
};

export function useBack(fallback?: RouteLocationRaw) {
  const router = useRouter();
  const route = useRoute();
  const store = useAppStore();
  // `route.fullPath` : l'historique n'est pas réactif, la page courante l'invalide.
  const to = computed<RouteLocationRaw>(() => {
    void route.fullPath;
    return previous(router) ?? fallback ?? parentOf(route, store.today);
  });
  const label = computed(() => backLabel(router, to.value));
  const go = (): void => {
    if (previous(router) !== null) router.back();
    else void router.push(to.value);
  };
  return { label, to, go };
}

/** Délai au-delà duquel un retour arrière qui n'a pas commencé de navigation est tenu pour fini. */
const BACK_TIMEOUT_MS = 1000;

/**
 * Attend la fin de la prochaine navigation. Le délai ne vaut que si aucune navigation ne commence
 * (`back` sans entrée) : une navigation commencée, même lente, est attendue jusqu'au bout.
 */
const nextNavigation = (router: Router): Promise<void> =>
  new Promise((resolve) => {
    const done = (): void => {
      offStart();
      offEnd();
      clearTimeout(timer);
      resolve();
    };
    const offStart = router.beforeEach(() => {
      clearTimeout(timer);
    });
    const offEnd = router.afterEach(done);
    const timer = setTimeout(done, BACK_TIMEOUT_MS);
  });

/** Après un geste : retour à la cible, sans empiler (en sautant « Autre chose » déjà traité). */
export async function returnTo(router: Router, target: RouteLocationRaw): Promise<unknown> {
  const prev = previous(router);
  const resolved = router.resolve(target);
  if (prev === resolved.fullPath) {
    const done = nextNavigation(router);
    router.back();
    await done;
    return;
  }
  if (prev !== null && resolved.name !== "autre" && router.resolve(prev).name === "autre") {
    const done = nextNavigation(router);
    router.back();
    await done;
    return returnTo(router, target);
  }
  return router.replace(target);
}

/**
 * Sortie du lecteur (fin ou arrêt) : la fiche séance d'où il a été lancé est retirée de
 * l'historique, puis retour à l'accueil sans empiler. Le retour arrière ne rouvre ni le
 * lecteur ni la fiche séance close ; lancé de l'accueil, retour arrière ; ouvert à froid, replace.
 * La séance est déjà écrite : si la navigation échoue ou ne mène pas à l'accueil, repli par
 * `replace` vers l'accueil (jamais d'écran d'erreur pour un retour).
 */
export async function leavePlayer(router: Router): Promise<unknown> {
  try {
    const prev = previous(router);
    if (prev !== null && router.resolve(prev).name === "seance") {
      const done = nextNavigation(router);
      router.back();
      await done;
    }
    await returnTo(router, { name: "home" });
  } catch {
    // Repli ci-dessous.
  }
  if (router.currentRoute.value.name === "home") return;
  return router.replace({ name: "home" });
}
