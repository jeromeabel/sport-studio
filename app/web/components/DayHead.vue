<script setup lang="ts">
import { computed } from "vue";
import { dayRelation, headDate } from "../../domain/home";

/**
 * Tête d'un jour, la même pour l'accueil et pour tout autre jour : surtitre, date sur une ligne
 * (mois abrégé si elle est longue).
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
  </div>
</template>
