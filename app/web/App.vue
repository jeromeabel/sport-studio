<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from "vue";
import { useEventListener, useMediaQuery } from "@vueuse/core";
import { RouterView, useRoute } from "vue-router";
import { msToNextMidnight } from "../domain/home";
import { useAppStore } from "./stores/app";
import { useSync } from "./composables/useSync";
import { useThemePrefs } from "./composables/useThemePrefs";
import { applyTheme } from "./lib/theme";
import BottomNav from "@/components/BottomNav.vue";
import CelebrationOverlay from "@/components/CelebrationOverlay.vue";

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
const { auto: autoSync } = useSync();
onMounted(async () => {
  await store.load();
  if (store.status === "ready") await autoSync(true);
});

// PWA laissée ouverte d'un jour à l'autre : « aujourd'hui » relu au retour et à minuit.
const refresh = () => void store.refreshToday();
useEventListener(document, "visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  refresh();
  void autoSync();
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
// Navigation du bas : pages de premier niveau seulement (accueil, exercices, paramètres).
const topLevel = computed(() => route.meta.nav === true && store.status === "ready");
// Téléphone : colonne posée au milieu du grand écran. Studio (dev) et impression restent pleine largeur.
const columnar = computed(
  () =>
    !immersive.value && !route.path.startsWith("/studio") && !route.path.startsWith("/imprimer"),
);
</script>

<template>
  <div class="min-h-dvh bg-page">
    <div
      :class="[
        'flex min-h-dvh flex-col',
        columnar && 'mx-auto w-full max-w-xl border-border bg-background sm:border-x',
      ]"
    >
      <main :class="['flex-1', !topLevel && 'pb-[env(safe-area-inset-bottom)]']">
        <p v-if="store.status === 'loading'" role="status" class="p-4">Chargement…</p>
        <p v-else-if="store.status === 'error'" role="alert" class="p-4">
          Données locales inaccessibles : {{ store.loadError }}
        </p>
        <RouterView v-else />
      </main>
      <BottomNav v-if="topLevel" />
      <CelebrationOverlay />
    </div>
  </div>
</template>
