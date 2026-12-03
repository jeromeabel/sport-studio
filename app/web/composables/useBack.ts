import { computed } from "vue";
import {
  useRoute,
  useRouter,
  type RouteLocationNormalized,
  type RouteLocationRaw,
  type Router,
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
    case "day":
      return { name: "calendar" };
    case "entry":
      return { name: "day", params: { date: String(route.params.date) } };
    case "seance":
    case "autre": {
      const date = isoDate(route.query.date);
      return date && date !== today ? { name: "day", params: { date } } : { name: "home" };
    }
    default:
      return { name: "home" };
  }
}

const LABELS: Record<string, string> = {
  home: "Accueil",
  calendar: "Calendrier",
  seances: "Séances",
  programme: "Programme",
  data: "Données",
  seance: "Séance",
  entry: "Entrée",
  autre: "Autre chose",
};

/** Nom de la page visée (« Mardi 1 » pour un jour). */
export function backLabel(router: Router, target: RouteLocationRaw | string): string {
  const r = router.resolve(target);
  if (r.name === "day") return dayHeading(String(r.params.date), "");
  return LABELS[String(r.name)] ?? "Retour";
}

const previous = (router: Router): string | null => {
  const b = router.options.history.state.back;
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

/** Attend la fin de la prochaine navigation. */
const nextNavigation = (router: Router): Promise<void> =>
  new Promise((resolve) => {
    const off = router.afterEach(() => {
      off();
      resolve();
    });
  });

/** Après un geste : retour à la cible, sans empiler (en sautant « Autre chose » déjà traité). */
export async function returnTo(router: Router, target: RouteLocationRaw): Promise<unknown> {
  const prev = previous(router);
  const resolved = router.resolve(target);
  if (prev === resolved.fullPath) {
    router.back();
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
 * lecteur ni la fiche séance close ; ouvert à froid, simple replace.
 */
export async function leavePlayer(router: Router): Promise<unknown> {
  const prev = previous(router);
  if (prev !== null && router.resolve(prev).name === "seance") {
    const done = nextNavigation(router);
    router.back();
    await done;
    return returnTo(router, { name: "home" });
  }
  return router.replace({ name: "home" });
}
