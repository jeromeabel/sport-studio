<script setup lang="ts">
import ViewHeader from "@/components/ViewHeader.vue";
import Segmented from "@/components/Segmented.vue";
import { useAdjustPref } from "../composables/useAdjustPref";
import { useConseilPrefs } from "../composables/useConseilPrefs";
import { useSignalPrefs } from "../composables/useSignals";
import { useThemePrefs } from "../composables/useThemePrefs";
import { TIMER_STYLES, useTimerPref, type TimerStyle } from "../composables/useTimerPref";
import type { ThemePrefs } from "../lib/theme";

const { sound, vibration } = useSignalPrefs();
const conseilPrefs = useConseilPrefs();
const CONSEIL_SOURCES = [
  { id: "moi", label: "Moi" },
  { id: "soignant", label: "Soignant" },
  { id: "coach", label: "Coach" },
] as const;
const adjustPref = useAdjustPref();
const timerPref = useTimerPref();
const themePrefs = useThemePrefs();
const MODE_CHOICES = [
  { id: "system", label: "Système" },
  { id: "dark", label: "Sombre" },
  { id: "light", label: "Clair" },
];
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-4 p-4">
    <ViewHeader title="Réglages" />
    <div class="flex flex-col gap-1" data-testid="theme-pref">
      <p class="text-sm text-muted-foreground">Affichage</p>
      <Segmented
        :options="MODE_CHOICES"
        :model-value="themePrefs.mode"
        @update:model-value="themePrefs.mode = $event as ThemePrefs['mode']"
      />
    </div>
    <div class="flex flex-col gap-1" data-testid="timer-pref">
      <p class="text-sm text-muted-foreground">Minuteur</p>
      <Segmented
        :options="TIMER_STYLES"
        :model-value="timerPref"
        @update:model-value="timerPref = $event as TimerStyle"
      />
    </div>
    <label class="flex min-h-12 items-center justify-between">
      <span>Son</span>
      <input v-model="sound" type="checkbox" class="size-6" data-testid="sound" />
    </label>
    <label class="flex min-h-12 items-center justify-between">
      <span>Vibration</span>
      <input v-model="vibration" type="checkbox" class="size-6" data-testid="vibration" />
    </label>
    <label class="flex min-h-12 items-center justify-between">
      <span>Conseils</span>
      <input v-model="conseilPrefs.all" type="checkbox" class="size-6" data-testid="conseil-all" />
    </label>
    <label
      v-for="s in CONSEIL_SOURCES"
      :key="s.id"
      class="flex min-h-12 items-center justify-between pl-4"
      :class="{ 'opacity-50': !conseilPrefs.all }"
    >
      <span>{{ s.label }}</span>
      <input
        v-model="conseilPrefs[s.id]"
        type="checkbox"
        class="size-6"
        :disabled="!conseilPrefs.all"
        :data-testid="`conseil-${s.id}`"
      />
    </label>
    <label class="flex min-h-12 items-center justify-between gap-3">
      <span>Ajuster les doses sur le téléphone</span>
      <input
        v-model="adjustPref"
        type="checkbox"
        class="size-6 shrink-0"
        data-testid="adjust-pref"
      />
    </label>
  </section>
</template>
