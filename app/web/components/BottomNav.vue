<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { Dumbbell, House, Settings } from "@lucide/vue";

/**
 * Navigation du bas (lot 14a) : les trois pages de premier niveau. Rendue par `App.vue` sur les
 * routes `meta.nav` seulement, jamais sur une page de détail ni sur un écran immersif.
 */
const TABS = [
  { name: "home", label: "Accueil", icon: House },
  { name: "seances", label: "Exercices", icon: Dumbbell },
  { name: "settings", label: "Paramètres", icon: Settings },
] as const;

const route = useRoute();
/** Un jour passé ou à venir se lit comme l'accueil : même onglet. */
const current = computed(() => (route.name === "day" ? "home" : route.name));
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
          :class="current === t.name ? 'font-semibold text-accent' : 'text-muted-foreground'"
        >
          <component :is="t.icon" class="size-6" aria-hidden="true" />
          {{ t.label }}
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
