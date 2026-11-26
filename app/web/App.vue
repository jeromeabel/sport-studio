<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, RouterView, useRoute } from "vue-router";
import { BookOpen, Database, House } from "@lucide/vue";

const route = useRoute();
const immersive = computed(() => route.meta.immersive === true);

const tabs = [
  { name: "home", label: "Accueil", icon: House },
  { name: "journal", label: "Journal", icon: BookOpen },
  { name: "data", label: "Données", icon: Database },
] as const;
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <header v-if="!immersive" class="border-b border-border px-4 py-2">
      <p class="text-base font-semibold">Sport Studio</p>
    </header>
    <main class="flex-1">
      <RouterView />
    </main>
    <nav
      v-if="!immersive"
      aria-label="Navigation principale"
      class="grid grid-cols-3 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <RouterLink
        v-for="tab in tabs"
        :key="tab.name"
        :to="{ name: tab.name }"
        class="flex min-h-14 flex-col items-center justify-center gap-0.5 text-sm text-muted-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=page]:underline aria-[current=page]:underline-offset-4"
      >
        <component :is="tab.icon" class="size-5" aria-hidden="true" />
        <span>{{ tab.label }}</span>
      </RouterLink>
    </nav>
  </div>
</template>
