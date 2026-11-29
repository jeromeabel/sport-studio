<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from "vue";
import { useEventListener, useMediaQuery } from "@vueuse/core";
import { RouterLink, RouterView, useRoute } from "vue-router";
import { BookOpen, Database, House, Wrench } from "@lucide/vue";
import { msToNextMidnight } from "../domain/home";
import { useAppStore } from "./stores/app";
import { useThemePrefs } from "./composables/useThemePrefs";
import { applyTheme } from "./lib/theme";

const themePrefs = useThemePrefs();
// Le schéma du système est une source : `theme-color` suit un changement à chaud en mode Système.
const systemDark = useMediaQuery("(prefers-color-scheme: dark)");
watch([themePrefs, systemDark], () => applyTheme(document.documentElement, themePrefs.value), {
  immediate: true,
  deep: true,
});

const route = useRoute();
const store = useAppStore();
onMounted(() => void store.load());

// PWA laissée ouverte d'un jour à l'autre : « aujourd'hui » relu au retour et à minuit.
const refresh = () => void store.refreshToday();
useEventListener(document, "visibilitychange", () => {
  if (document.visibilityState === "visible") refresh();
});
useEventListener(window, "focus", refresh);
let midnight: ReturnType<typeof setTimeout> | undefined;
function armMidnight(): void {
  midnight = setTimeout(
    () => {
      refresh();
      armMidnight();
    },
    msToNextMidnight(Date.now()) + 1000,
  );
}
armMidnight();
onUnmounted(() => clearTimeout(midnight));
const immersive = computed(() => route.meta.immersive === true);

const baseTabs = [
  { to: { name: "home" }, label: "Accueil", icon: House },
  { to: { name: "journal" }, label: "Journal", icon: BookOpen },
  { to: { name: "data" }, label: "Données", icon: Database },
] as const;
// Onglet du studio : dev seulement (la route n'existe pas dans le build).
const tabs = import.meta.env.DEV
  ? [...baseTabs, { to: "/studio", label: "Studio", icon: Wrench }]
  : baseTabs;
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <header v-if="!immersive" class="border-b border-border px-4 py-2">
      <p class="text-base font-semibold">Sport Studio</p>
    </header>
    <main class="flex-1">
      <p v-if="store.status === 'loading'" role="status" class="p-4">Chargement…</p>
      <p v-else-if="store.status === 'error'" role="alert" class="p-4">
        Données locales inaccessibles : {{ store.loadError }}
      </p>
      <RouterView v-else />
    </main>
    <nav
      v-if="!immersive"
      aria-label="Navigation principale"
      :style="{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }"
      class="grid border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <RouterLink
        v-for="tab in tabs"
        :key="tab.label"
        :to="tab.to"
        class="flex min-h-14 flex-col items-center justify-center gap-0.5 text-sm text-muted-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=page]:underline aria-[current=page]:underline-offset-4"
      >
        <component :is="tab.icon" class="size-5" aria-hidden="true" />
        <span>{{ tab.label }}</span>
      </RouterLink>
    </nav>
  </div>
</template>
