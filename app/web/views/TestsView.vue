<script setup lang="ts">
import { computed } from "vue";
import { dayMonth, fullDay } from "../../domain/home";
import { levels } from "../../domain/depart";
import { nextBilan } from "../../domain/bilan";
import { isOldMeasure, repereGroups, repereViews, weekTest } from "../../domain/reperes";
import ReleveSheet from "@/components/ReleveSheet.vue";
import TestRow from "@/components/TestRow.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { Button } from "@/components/ui/button";
import { useReleve } from "../composables/useReleve";
import { useAppStore } from "../stores/app";

/** Mes tests (lot 17a) : celui de la semaine, puis tous par partie, ceux en pause à part. */
const store = useAppStore();
const releve = useReleve();

const views = computed(() => repereViews(store.bundle?.reperes ?? [], store.journal, store.today));
const week = computed(() =>
  weekTest({ bundle: store.bundle, entries: store.journal, today: store.today }),
);
const bilan = computed(() =>
  nextBilan({ bundle: store.bundle, entries: store.journal, today: store.today }),
);
const bilanSub = computed(() => {
  const b = bilan.value;
  if (!b) return "";
  const parts = [b.date === store.today ? "Aujourd'hui" : fullDay(b.date)];
  parts.push(`${b.tests} ${b.tests > 1 ? "tests" : "test"}`);
  if (b.minutes !== null) parts.push(`${b.minutes} min`);
  return parts.join(" · ");
});
const levelOf = computed(
  () => new Map(levels(store.bundle?.reperes ?? [], store.journal).map((l) => [l.repere.slug, l])),
);
const groups = computed(() => repereGroups(views.value));
const paused = computed(() => views.value.filter((v) => v.paused));

const sheetOpen = computed({
  get: () => !!releve.view.value,
  set: (o) => {
    if (!o) releve.close();
  },
});
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 p-4 pb-8">
    <ViewHeader title="Mes tests" />
    <p v-if="!views.length" class="text-muted-foreground">Aucun test pour l'instant.</p>

    <section v-if="week" data-testid="tests-week" class="flex flex-col gap-2">
      <h2 class="section-label">Cette semaine</h2>
      <div class="flex items-center gap-3 rounded-2xl bg-surface p-3 pl-4">
        <RouterLink
          :to="{ name: 'test', params: { slug: week.repere.slug } }"
          class="min-h-12 min-w-0 flex-1"
        >
          <p class="text-lg leading-tight font-semibold">{{ week.repere.label }}</p>
          <p class="text-sm text-muted-foreground">
            <template v-if="week.last"
              >{{ week.last.text }} · {{ dayMonth(week.last.date)
              }}<template v-if="isOldMeasure(week.repere, week.last)">
                (ancienne mesure)</template
              ></template
            >
            <template v-else>Pas encore fait</template>
          </p>
        </RouterLink>
        <Button
          type="button"
          variant="outline"
          size="xl"
          class="shrink-0"
          data-testid="week-note"
          :aria-label="`Noter : ${week.repere.label}`"
          @click="releve.open(week)"
          >Noter</Button
        >
      </div>
    </section>

    <section v-if="bilan" data-testid="tests-bilan" class="flex flex-col gap-2">
      <h2 class="section-label">Prochain bilan</h2>
      <RouterLink
        :to="{
          name: 'seance',
          params: { slug: bilan.seance },
          ...(bilan.date === store.today ? {} : { query: { jour: bilan.date } }),
        }"
        class="min-h-12 rounded-2xl bg-surface p-3 pl-4"
      >
        <p class="text-lg leading-tight font-semibold">{{ bilan.title }}</p>
        <p class="text-sm text-muted-foreground">{{ bilanSub }}</p>
      </RouterLink>
    </section>

    <section
      v-for="g in groups"
      :key="g.part"
      :data-testid="`tests-${g.part}`"
      class="flex flex-col gap-2"
    >
      <h2 class="section-label">{{ g.title }}</h2>
      <TestRow
        v-for="v in g.views"
        :key="v.repere.slug"
        :view="v"
        v-bind="levelOf.get(v.repere.slug) ? { level: levelOf.get(v.repere.slug)! } : {}"
      />
    </section>

    <section v-if="paused.length" data-testid="tests-paused" class="flex flex-col gap-2">
      <h2 class="section-label">En pause</h2>
      <RouterLink
        v-for="v in paused"
        :key="v.repere.slug"
        :to="{ name: 'test', params: { slug: v.repere.slug } }"
        class="hover-tint flex min-h-12 flex-col justify-center rounded-2xl bg-surface p-3"
      >
        <span class="text-lg leading-tight font-semibold">{{ v.repere.label }}</span>
        <span class="text-sm text-muted-foreground">{{ v.repere.statusNote ?? "En pause." }}</span>
      </RouterLink>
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
