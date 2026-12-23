<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronRight } from "@lucide/vue";
import DataPanel from "@/components/DataPanel.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import Segmented from "@/components/Segmented.vue";
import ReminderRow from "@/components/ReminderRow.vue";
import SwitchRow from "@/components/SwitchRow.vue";
import VoiceRow from "@/components/VoiceRow.vue";
import { useAdjustPref } from "../composables/useAdjustPref";
import { useConseilPrefs } from "../composables/useConseilPrefs";
import { ROUNDS_VIEWS, useRoundsView, type RoundsView } from "../composables/useRoundsView";
import { useShowWeek } from "../composables/useShowWeek";
import { usePrintDayPref } from "../composables/usePrintDayPref";
import { useSignalPrefs, useSignals } from "../composables/useSignals";
import { useThemePrefs } from "../composables/useThemePrefs";
import { SOUND_FAMILIES, type SoundFamily } from "../lib/sounds";
import type { ThemePrefs } from "../lib/theme";

const appBuild = __APP_BUILD__;
const dev = import.meta.env.DEV;

const { sound, family, vibration } = useSignalPrefs();
const signals = useSignals();
/** Choisir, c'est entendre. */
function pickFamily(id: string): void {
  family.value = id as SoundFamily;
  signals.preview();
}
const conseilPrefs = useConseilPrefs();
const CONSEIL_SOURCES = [
  { id: "moi", label: "Moi" },
  { id: "soignant", label: "Soignant" },
  { id: "coach", label: "Coach" },
] as const;
const adjustPref = useAdjustPref();
const roundsView = useRoundsView();
const printDayPref = usePrintDayPref();
const showWeek = useShowWeek();
const themePrefs = useThemePrefs();
const MODE_CHOICES = [
  { id: "system", label: "Système" },
  { id: "dark", label: "Sombre" },
  { id: "light", label: "Clair" },
];

type LinkRow = { id: string; to: RouteLocationRaw; label: string };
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
    <div>
      <ViewHeader title="Paramètres" root />
      <p class="text-sm text-muted-foreground" data-testid="version">Version {{ appBuild }}</p>
    </div>

    <DataPanel />

    <section class="flex flex-col gap-2" data-testid="group-seance">
      <h2 class="section-label">Séance</h2>
      <div :class="CARD">
        <SwitchRow v-model="sound" label="Son" data-testid="sound" />
        <div v-if="sound" class="flex flex-col gap-2 px-4 py-3" data-testid="sound-family">
          <p>Sonorité</p>
          <Segmented
            :options="SOUND_FAMILIES"
            :model-value="family"
            @update:model-value="pickFamily"
          />
        </div>
        <SwitchRow v-model="vibration" label="Vibration" data-testid="vibration" />
        <VoiceRow />
        <SwitchRow
          v-model="adjustPref"
          label="Ajuster les doses sur le téléphone"
          data-testid="adjust-pref"
        />
        <div class="flex flex-col gap-2 px-4 py-3" data-testid="rounds-view">
          <p>Séance en tours</p>
          <Segmented
            :options="ROUNDS_VIEWS"
            :model-value="roundsView"
            @update:model-value="roundsView = $event as RoundsView"
          />
        </div>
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
        <ReminderRow />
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
        <SwitchRow
          v-model="showWeek"
          label="Montrer la semaine"
          hint="Sur l'accueil"
          data-testid="pref-show-week"
        />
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
  </section>
</template>
