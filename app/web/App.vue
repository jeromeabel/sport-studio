<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from "vue";
import { useEventListener, useMediaQuery } from "@vueuse/core";
import { RouterLink, RouterView, useRoute } from "vue-router";
import { msToNextMidnight } from "../domain/home";
import { useAppStore } from "./stores/app";
import { useThemePrefs } from "./composables/useThemePrefs";
import { applyTheme } from "./lib/theme";

const themePrefs = useThemePrefs();
// Le schéma du système est une source : `theme-color` suit un changement à chaud en mode Système.
const systemDark = useMediaQuery("(prefers-color-scheme: dark)");
watch(
  [themePrefs, systemDark],
  () => applyTheme(document.documentElement, themePrefs.value, systemDark.value),
  { immediate: true, deep: true },
);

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
// Téléphone : colonne posée au milieu du grand écran. Studio (dev) et impression restent pleine largeur.
const columnar = computed(
  () =>
    !immersive.value && !route.path.startsWith("/studio") && !route.path.startsWith("/imprimer"),
);

// Studio : dev seulement (la route n'existe pas dans le build).
const devStudio = import.meta.env.DEV;
</script>

<template>
  <div class="min-h-dvh bg-page">
    <div
      :class="[
        'flex min-h-dvh flex-col',
        columnar && 'mx-auto w-full max-w-xl border-border bg-background sm:border-x',
      ]"
    >
      <!-- Studio : sa propre navigation, pas d'en-tête de la PWA au-dessus. -->
      <header
        v-if="!immersive && !route.path.startsWith('/studio')"
        class="flex items-center justify-between gap-4 border-b border-border px-4 py-2"
      >
        <p class="text-base font-semibold">Sport Studio</p>
        <RouterLink
          v-if="devStudio"
          to="/studio"
          class="flex min-h-12 min-w-12 items-center justify-center text-sm text-muted-foreground underline underline-offset-4"
          >Studio</RouterLink
        >
      </header>
      <main class="flex-1 pb-[env(safe-area-inset-bottom)]">
        <p v-if="store.status === 'loading'" role="status" class="p-4">Chargement…</p>
        <p v-else-if="store.status === 'error'" role="alert" class="p-4">
          Données locales inaccessibles : {{ store.loadError }}
        </p>
        <RouterView v-else />
      </main>
    </div>
  </div>
</template>
