<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronRight } from "@lucide/vue";
import ViewHeader from "@/components/ViewHeader.vue";
import Segmented from "@/components/Segmented.vue";
import SwitchRow from "@/components/SwitchRow.vue";
import { useAdjustPref } from "../composables/useAdjustPref";
import { useConseilPrefs } from "../composables/useConseilPrefs";
import { usePrintDayPref } from "../composables/usePrintDayPref";
import { useSignalPrefs } from "../composables/useSignals";
import { useThemePrefs } from "../composables/useThemePrefs";
import { TIMER_STYLES, useTimerPref, type TimerStyle } from "../composables/useTimerPref";
import type { ThemePrefs } from "../lib/theme";
import { useAppStore } from "../stores/app";

const appBuild = __APP_BUILD__;
const dev = import.meta.env.DEV;
const store = useAppStore();

const { sound, vibration } = useSignalPrefs();
const conseilPrefs = useConseilPrefs();
const CONSEIL_SOURCES = [
  { id: "moi", label: "Moi" },
  { id: "soignant", label: "Soignant" },
  { id: "coach", label: "Coach" },
] as const;
const adjustPref = useAdjustPref();
const printDayPref = usePrintDayPref();
const timerPref = useTimerPref();
const themePrefs = useThemePrefs();
const MODE_CHOICES = [
  { id: "system", label: "Système" },
  { id: "dark", label: "Sombre" },
  { id: "light", label: "Clair" },
];

const p2 = (n: number) => String(n).padStart(2, "0");
const importValue = computed(() => {
  if (!store.importedAt) return "Aucun fichier";
  const d = new Date(store.importedAt);
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`;
});
const journalValue = computed(() => {
  const n = store.journal.length;
  return n === 0 ? "Vide" : `${n} ${n > 1 ? "entrées" : "entrée"}`;
});

type LinkRow = { id: string; to: RouteLocationRaw; label: string; value?: string };
const phoneRows = computed<LinkRow[]>(() => [
  { id: "import", to: { name: "data" }, label: "Importer les séances", value: importValue.value },
  { id: "export", to: { name: "data" }, label: "Exporter le journal", value: journalValue.value },
]);
const PRINT_ROWS: LinkRow[] = [
  { id: "print-seances", to: { name: "print-seances" }, label: "Fiches séance" },
  { id: "print-month", to: { name: "print-month" }, label: "Calendrier du mois" },
  { id: "print-day", to: { name: "print-day" }, label: "Fiche du jour" },
];
const CARD = "flex flex-col divide-y divide-border overflow-hidden rounded-2xl bg-surface";
const LINK = "hover-tint flex min-h-14 items-center gap-3 px-4 py-2";
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <ViewHeader title="Paramètres" root />

    <section class="flex flex-col gap-2" data-testid="group-phone">
      <h2 class="section-label">Téléphone</h2>
      <div :class="CARD">
        <RouterLink
          v-for="r in phoneRows"
          :key="r.id"
          :to="r.to"
          :class="LINK"
          :data-testid="`row-${r.id}`"
        >
          <span class="min-w-0 flex-1">{{ r.label }}</span>
          <span class="text-sm text-muted-foreground" data-testid="row-value">{{ r.value }}</span>
          <ChevronRight class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </RouterLink>
      </div>
    </section>

    <section class="flex flex-col gap-2" data-testid="group-seance">
      <h2 class="section-label">Séance</h2>
      <div :class="CARD">
        <SwitchRow v-model="sound" label="Son" data-testid="sound" />
        <SwitchRow v-model="vibration" label="Vibration" data-testid="vibration" />
        <div class="flex flex-col gap-2 px-4 py-3" data-testid="timer-pref">
          <p>Minuteur</p>
          <Segmented
            :options="TIMER_STYLES"
            :model-value="timerPref"
            @update:model-value="timerPref = $event as TimerStyle"
          />
        </div>
        <SwitchRow
          v-model="adjustPref"
          label="Ajuster les doses sur le téléphone"
          data-testid="adjust-pref"
        />
        <SwitchRow v-model="conseilPrefs.all" label="Conseils" data-testid="conseil-all" />
        <SwitchRow
          v-for="s in CONSEIL_SOURCES"
          :key="s.id"
          v-model="conseilPrefs[s.id]"
          :label="s.label"
          :disabled="!conseilPrefs.all"
          indent
          :data-testid="`conseil-${s.id}`"
        />
      </div>
    </section>

    <section class="flex flex-col gap-2" data-testid="group-display">
      <h2 class="section-label">Affichage</h2>
      <div :class="CARD">
        <div class="flex flex-col gap-2 px-4 py-3" data-testid="theme-pref">
          <p>Thème</p>
          <Segmented
            :options="MODE_CHOICES"
            :model-value="themePrefs.mode"
            @update:model-value="themePrefs.mode = $event as ThemePrefs['mode']"
          />
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-2" data-testid="group-print">
      <h2 class="section-label">Impression</h2>
      <div :class="CARD" data-testid="print-links">
        <RouterLink
          v-for="r in PRINT_ROWS"
          :key="r.id"
          :to="r.to"
          :class="LINK"
          :data-testid="`row-${r.id}`"
        >
          <span class="min-w-0 flex-1">{{ r.label }}</span>
          <ChevronRight class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </RouterLink>
        <SwitchRow
          v-model="printDayPref"
          label="Bouton « Imprimer » sur chaque jour"
          data-testid="print-day-pref"
        />
      </div>
    </section>

    <div v-if="dev" :class="CARD">
      <RouterLink to="/studio" :class="LINK">
        <span class="min-w-0 flex-1">Studio</span>
        <ChevronRight class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </RouterLink>
    </div>
    <p class="section-label" data-testid="version">Version {{ appBuild }}</p>
  </section>
</template>
