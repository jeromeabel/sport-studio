<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { headDate } from "../../domain/home";
import { CalendarDays } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import DayPanel from "@/components/DayPanel.vue";
import WeekStrip from "@/components/WeekStrip.vue";
import { useWeekStrip } from "../composables/useWeekStrip";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const router = useRouter();

const bundle = computed(() => store.bundle);
const today = computed(() => store.today);

/** « Lundi 7 décembre » : la date du jour, en titre, sur une ligne (mois abrégé si elle est longue). */
const dateLabel = computed(() => headDate(today.value));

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
          Importe le fichier des séances préparé sur l'ordinateur.
        </p>
        <Button variant="default" size="primary-action" @click="router.push({ name: 'data' })"
          >Importer les séances</Button
        >
      </div>
    </template>

    <template v-else>
      <!-- Pas de `header` : l'accueil n'a pas d'en-tête d'appli. La date tient sur une ligne (pas de
           décalage d'un jour à l'autre) ; le bouton garde 48 px, aligné en haut. -->
      <div data-testid="home-head" class="flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <p class="text-sm font-semibold text-muted-foreground">Aujourd'hui</p>
          <p data-testid="today-date" class="text-xl font-bold whitespace-nowrap">
            {{ dateLabel }}
          </p>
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
