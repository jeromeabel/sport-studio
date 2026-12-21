<script setup lang="ts">
import { CalendarDays } from "@lucide/vue";
import { computed } from "vue";
import { dayRelation, headDate } from "../../domain/home";

/**
 * Tête d'un jour, la même pour l'accueil et pour tout autre jour : surtitre, date sur une ligne
 * (mois abrégé si elle est longue), et le rond « Calendrier » à droite. Aucune page de jour n'a ‹ :
 * on navigue par la bande, le Calendrier et le retour d'Android.
 */
const props = defineProps<{ date: string; today: string }>();

const isToday = computed(() => props.date === props.today);
const relation = computed(() =>
  isToday.value ? "Aujourd'hui" : dayRelation(props.date, props.today),
);
const title = computed(() => headDate(props.date));
</script>

<template>
  <div data-stable="tete" class="flex items-start justify-between gap-3">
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
      :to="{ name: 'calendrier', query: { mois: date.slice(0, 7) } }"
      data-testid="to-calendar"
      aria-label="Calendrier"
      class="hover-tint flex size-12 shrink-0 items-center justify-center rounded-full bg-surface"
    >
      <CalendarDays class="size-5" aria-hidden="true" />
    </RouterLink>
  </div>
</template>
