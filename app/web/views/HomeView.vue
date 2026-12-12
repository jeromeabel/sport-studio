<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { DAY_NAMES } from "../../domain/home";
import { CalendarDays } from "@lucide/vue";
import { MONTHS_FR } from "../../domain/print";
import { dayOf } from "../../domain/week";
import { Button } from "@/components/ui/button";
import DayPanel from "@/components/DayPanel.vue";
import WeekStrip from "@/components/WeekStrip.vue";
import { useWeekStrip } from "../composables/useWeekStrip";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const router = useRouter();

const bundle = computed(() => store.bundle);
const today = computed(() => store.today);

/** « Lundi 7 décembre » : la date du jour, en titre. Le calendrier s'ouvre par le bouton d'icône. */
const dateLabel = computed(
  () =>
    `${DAY_NAMES[dayOf(today.value)]} ${Number(today.value.slice(8, 10))} ${
      MONTHS_FR[Number(today.value.slice(5, 7)) - 1] ?? ""
    }`,
);

const stripDays = useWeekStrip(today);

/** Aujourd'hui : rien (c'est l'accueil) ; un autre jour : sa page. */
function onSelect(date: string): void {
  if (date !== today.value) void router.push({ name: "day", params: { date } });
}
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-4 p-4 pb-6">
    <h1 class="sr-only">Accueil</h1>

    <template v-if="!bundle">
      <div class="flex flex-col gap-3">
        <p class="text-xl font-semibold">Aucune séance pour l'instant.</p>
        <p class="text-muted-foreground">
          Les séances viennent de l'ordinateur, dans un fichier <code>bundle.zip</code>.
        </p>
        <Button variant="default" size="primary-action" @click="router.push({ name: 'data' })"
          >Importer les séances</Button
        >
      </div>
    </template>

    <template v-else>
      <!-- Pas de `header` : l'accueil n'a pas d'en-tête d'appli. Une date longue passe sur deux
           lignes ; le bouton garde 48 px, aligné en haut. -->
      <div data-testid="home-head" class="flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <p class="text-sm font-semibold text-muted-foreground">Aujourd'hui</p>
          <p data-testid="today-date" class="text-xl font-bold text-balance">{{ dateLabel }}</p>
        </div>
        <RouterLink
          data-testid="month"
          :to="{ name: 'calendar', query: { mois: today.slice(0, 7) } }"
          aria-label="Calendrier"
          class="hover-tint flex size-12 shrink-0 items-center justify-center rounded-lg border border-border-strong"
        >
          <CalendarDays class="size-6" aria-hidden="true" />
        </RouterLink>
      </div>

      <WeekStrip :days="stripDays" :selected="today" @select="onSelect" />

      <DayPanel :date="today" />
    </template>
  </section>
</template>
