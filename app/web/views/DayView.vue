<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { DAY_NAMES } from "../../domain/home";
import { MONTHS_FR } from "../../domain/print";
import { dayOf } from "../../domain/week";
import ViewHeader from "@/components/ViewHeader.vue";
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
    <ViewHeader :title="title" />

    <p v-if="!store.bundle" class="text-muted-foreground">Aucune séance pour l'instant.</p>
    <DayPanel v-else v-slot="{ shownIds }" :date="date">
      <AlsoDone :date="date" :shown-ids="shownIds" />
    </DayPanel>
  </section>
</template>
