<script setup lang="ts">
import { computed } from "vue";
import { repereViews, weeklyTest } from "../../domain/reperes";
import { MONTHS_FR } from "../../domain/print";
import RepereCard from "@/components/RepereCard.vue";
import ReleveSheet from "@/components/ReleveSheet.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { useAppStore } from "../stores/app";
import { useReleve } from "../composables/useReleve";

/** Mes repères (lot 15) : le test de la semaine en tête, puis tous les chemins. */
const store = useAppStore();
const releve = useReleve();

const views = computed(() => repereViews(store.bundle?.reperes ?? [], store.journal, store.today));
const week = computed(() => weeklyTest(views.value, store.today));
const groups = computed(() =>
  [
    { key: "week", title: "Cette semaine", rows: week.value ? [week.value] : [] },
    {
      key: "all",
      title: week.value ? "Les autres" : "Tous les repères",
      rows: views.value.filter((v) => v !== week.value && !v.paused),
    },
    { key: "paused", title: "En pause", rows: views.value.filter((v) => v.paused) },
  ].filter((g) => g.rows.length > 0),
);

const dateText = (date: string): string =>
  date === store.today
    ? "aujourd'hui"
    : `${Number(date.slice(8, 10))} ${MONTHS_FR[Number(date.slice(5, 7)) - 1] ?? ""}`;

const sheetOpen = computed({
  get: () => !!releve.view.value,
  set: (o) => {
    if (!o) releve.close();
  },
});
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 p-4 pb-8">
    <ViewHeader title="Mes repères" />
    <p v-if="!views.length" class="text-muted-foreground">Aucun repère pour l'instant.</p>
    <p v-else class="text-muted-foreground">
      Un petit test par semaine, à chaud et sans forcer. Un palier atteint le reste.
    </p>
    <section
      v-for="g in groups"
      :key="g.key"
      :data-testid="`reperes-${g.key}`"
      class="flex flex-col gap-2"
    >
      <h2 class="section-label">{{ g.title }}</h2>
      <RepereCard
        v-for="v in g.rows"
        :key="v.repere.slug"
        :view="v"
        :today="v.last?.date === store.today"
        v-bind="v.last ? { lastDate: dateText(v.last.date) } : {}"
        @note="releve.open(v)"
      />
    </section>
    <ReleveSheet
      v-if="releve.view.value"
      v-model:open="sheetOpen"
      :view="releve.view.value"
      :today="store.today"
      v-bind="releve.editing.value ? { editing: releve.editing.value } : {}"
      @save="releve.save"
      @remove="releve.remove"
    />
  </section>
</template>
