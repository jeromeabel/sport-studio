import { useStorage } from "@vueuse/core";

/** Séances favorites : liste de slugs en localStorage (`favoris`), jamais dans le bundle. */
export function useFavorites() {
  const favorites = useStorage("favoris", [] as string[]);
  const isFavorite = (slug: string): boolean => favorites.value.includes(slug);
  const toggle = (slug: string): void => {
    favorites.value = isFavorite(slug)
      ? favorites.value.filter((s) => s !== slug)
      : [...favorites.value, slug];
  };
  return { favorites, isFavorite, toggle };
}
