<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { CalendarDays } from "@lucide/vue";
import { dayRelation, headDate } from "../../domain/home";

/**
 * Tête d'un jour, la même pour l'accueil et pour tout autre jour : surtitre, date sur une ligne
 * (mois abrégé si elle est longue), bouton « Calendrier » de 48 px au mois du jour montré.
 */
const props = defineProps<{ date: string; today: string }>();

const isToday = computed(() => props.date === props.today);
const relation = computed(() =>
  isToday.value ? "Aujourd'hui" : dayRelation(props.date, props.today),
);
const title = computed(() => headDate(props.date));
</script>

<template>
  <div class="flex items-start justify-between gap-3">
    <div class="min-w-0 flex-1">
      <p data-testid="day-relation" class="text-sm font-semibold text-muted-foreground">
        {{ relation }}
      </p>
      <p v-if="isToday" data-testid="today-date" class="text-xl font-bold whitespace-nowrap">
        {{ title }}
      </p>
      <h1 v-else class="text-xl font-bold whitespace-nowrap">{{ title }}</h1>
    </div>
    <RouterLink
      data-testid="month"
      :to="{ name: 'calendar', query: { mois: date.slice(0, 7) } }"
      aria-label="Calendrier"
      class="hover-tint flex size-12 shrink-0 items-center justify-center rounded-lg border border-border-strong"
    >
      <CalendarDays class="size-6" aria-hidden="true" />
    </RouterLink>
  </div>
</template>
