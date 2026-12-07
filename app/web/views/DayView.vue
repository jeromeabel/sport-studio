<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { DAY_NAMES } from "../../domain/home";
import { MONTHS_FR, daySheets } from "../../domain/print";
import { dayOf, weekAt } from "../../domain/week";
import { Printer } from "@lucide/vue";
import { Button } from "@/components/ui/button";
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

const day = computed(() => dayOf(date.value));
const printWeek = computed(() => weekAt(store.bundle?.programme, date.value));
const hasSheet = computed(
  () =>
    !!store.bundle &&
    daySheets(store.bundle, printWeek.value, store.adjustments).some((s) => s.day === day.value),
);
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4 pb-8">
    <ViewHeader :title="title" />

    <p v-if="!store.bundle" class="text-muted-foreground">Aucune séance pour l'instant.</p>
    <DayPanel v-else v-slot="{ shownIds }" :date="date">
      <AlsoDone :date="date" :shown-ids="shownIds" />
    </DayPanel>

    <Button v-if="hasSheet" as-child variant="outline" size="xl" class="self-start">
      <RouterLink
        :to="{ name: 'print-day', params: { jour: day }, query: { semaine: String(printWeek) } }"
        data-testid="print-day"
      >
        <Printer aria-hidden="true" />
        Imprimer
      </RouterLink>
    </Button>
  </section>
</template>
