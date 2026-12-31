import { reactive } from "vue";
import { useRouter, type Router } from "vue-router";
import type { BodyZone, HubFilter } from "../../domain/hub";

/** Pages ouvertes depuis « Séances » : au retour, la page se retrouve comme on l'a laissée. */
const KEEP = new Set<unknown>(["seances", "exercice", "seance"]);

const fresh = () => ({
  filter: "toutes" as HubFilter,
  zone: null as BodyZone | null,
  open: [] as string[],
});

type Place = ReturnType<typeof fresh>;
const places = new WeakMap<Router, Place>();

/** Un état par routeur, donc un seul dans l'appli. */
function placeOf(router: Router): Place {
  const known = places.get(router);
  if (known) return known;
  const place = reactive(fresh());
  places.set(router, place);
  router.afterEach((to) => {
    if (!KEEP.has(to.name)) Object.assign(place, fresh());
  });
  return place;
}

/**
 * Filtres et replis ouverts de la page « Séances », gardés le temps d'une fiche. Sans eux, la page
 * revient plus courte et la position de défilement est perdue. Toute autre page remet à zéro.
 */
export function useSeancesPlace() {
  const place = placeOf(useRouter());
  const isOpen = (id: string): boolean => place.open.includes(id);
  const onToggle = (id: string, e: Event): void => {
    const others = place.open.filter((x) => x !== id);
    place.open = (e.target as HTMLDetailsElement).open ? [...others, id] : others;
  };
  return { place, isOpen, onToggle };
}
