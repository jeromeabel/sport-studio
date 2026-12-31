import { useStorage } from "@vueuse/core";
import { computed, ref } from "vue";
import { Published, PUBLISHED_URL } from "../../domain/published";
import { useAppStore } from "../stores/app";

/** Date lue en ligne ; `null` : rien de publié ; une erreur : pas de réseau. */
export const publishedDeps = {
  /** Dans l'appli publiée seulement : ni le studio, ni les captures, ni les tests n'appellent le réseau. */
  read: async (): Promise<string | null> => {
    if (!import.meta.env.PROD) return null;
    const res = await fetch(PUBLISHED_URL, {
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const parsed = Published.safeParse(await res.json());
    return parsed.success ? parsed.data.compiledAt : null;
  },
};

export type PublishedState = "newer" | "same" | "offline";

/** Dernière date lue : des données en attente se savent encore sans réseau. */
const publishedAt = useStorage<string | null>("publishedAt", null);
/** Dernier contrôle : fait, sans réseau, ou `null` (pas encore, ou rien de publié). */
const reached = ref<boolean | null>(null);

/** Les données du téléphone face aux dernières envoyées depuis l'ordinateur. */
export function usePublished() {
  const store = useAppStore();

  const published = computed((): PublishedState | null => {
    const mine = store.bundle?.manifest.compiledAt;
    if (!mine) return null;
    if (publishedAt.value && publishedAt.value > mine) return "newer";
    if (reached.value === null) return null;
    return reached.value ? "same" : "offline";
  });

  async function check(): Promise<void> {
    try {
      const at = await publishedDeps.read();
      reached.value = at === null ? null : true;
      if (at !== null) publishedAt.value = at;
    } catch {
      reached.value = false;
    }
  }

  /** Oublier la dernière date lue (tests). */
  function reset(): void {
    publishedAt.value = null;
    reached.value = null;
  }

  return { published, check, reset };
}
