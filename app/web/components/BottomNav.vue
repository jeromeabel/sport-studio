<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { previous } from "@/composables/useBack";
import { backToWeek } from "@/composables/useWeekStrip";
import { Dumbbell, House, Settings, TrendingUp } from "@lucide/vue";

/**
 * Navigation du bas (lot 14a) : les quatre pages de premier niveau. Rendue par `App.vue` sur les
 * routes `meta.nav` seulement, jamais sur une page de détail ni sur un écran immersif.
 */
const TABS = [
  { name: "home", label: "Accueil", icon: House },
  { name: "seances", label: "Séances", icon: Dumbbell },
  { name: "suivi", label: "Progrès", icon: TrendingUp },
  { name: "settings", label: "Paramètres", icon: Settings },
] as const;

const route = useRoute();
const router = useRouter();
/** Un jour passé ou à venir se lit comme l'accueil, sauf s'il est ouvert depuis Progrès. */
const current = computed(() => {
  if (route.name !== "day") return route.name;
  void route.fullPath;
  return previous(router)?.startsWith("/suivi") ? "suivi" : "home";
});
</script>

<template>
  <nav
    aria-label="Navigation principale"
    class="sticky bottom-0 z-10 bg-background px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
  >
    <ul class="flex rounded-3xl bg-surface-2 p-2">
      <li v-for="t in TABS" :key="t.name" class="min-w-0 flex-1">
        <RouterLink
          :to="{ name: t.name }"
          :data-testid="`tab-${t.name}`"
          :aria-current="current === t.name ? 'page' : undefined"
          class="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-sm"
          :class="
            current === t.name
              ? 'bg-primary font-semibold text-primary-foreground'
              : 'text-muted-foreground'
          "
          @click="t.name === 'home' && backToWeek()"
        >
          <component :is="t.icon" class="size-6" aria-hidden="true" />
          {{ t.label }}
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
