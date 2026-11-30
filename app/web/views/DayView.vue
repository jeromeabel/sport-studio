<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { ChevronLeft } from "@lucide/vue";
import { DAY_NAMES } from "../../domain/home";
import { MONTHS_FR } from "../../domain/print";
import { dayOf } from "../../domain/week";
import AlsoDone from "@/components/AlsoDone.vue";
import DayPanel from "@/components/DayPanel.vue";
import { useAppStore } from "../stores/app";

/** Page d'un jour passé ou à venir : la carte du jour, puis ce qui a aussi été fait. */
const store = useAppStore();
const route = useRoute();

const date = computed(() => String(route.params.date));
const title = computed(
  () =>
    `${DAY_NAMES[dayOf(date.value)]} ${Number(date.value.slice(8, 10))} ${MONTHS_FR[Number(date.value.slice(5, 7)) - 1] ?? ""}`,
);
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4 pb-8">
    <RouterLink
      :to="{ name: 'calendar' }"
      class="flex min-h-12 items-center gap-1 self-start underline underline-offset-4"
    >
      <ChevronLeft class="size-5" aria-hidden="true" />
      Calendrier
    </RouterLink>
    <h1 class="text-xl font-semibold">{{ title }}</h1>

    <p v-if="!store.bundle" class="text-muted-foreground">Aucune séance pour l'instant.</p>
    <DayPanel v-else v-slot="{ shownIds }" :date="date">
      <AlsoDone :date="date" :shown-ids="shownIds" />
    </DayPanel>
  </section>
</template>
