<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import DayHead from "@/components/DayHead.vue";
import DayPanel from "@/components/DayPanel.vue";
import DepartCard from "@/components/DepartCard.vue";
import DayRow from "@/components/DayRow.vue";
import ReleveSheet from "@/components/ReleveSheet.vue";
import WeekStrip from "@/components/WeekStrip.vue";
import WeekTestRow from "@/components/WeekTestRow.vue";
import { ClipboardList } from "@lucide/vue";
import { DEPART_LABEL, DEPART_MINUTES, departMissing, departReperes } from "../../domain/depart";
import { weekTest } from "../../domain/reperes";
import { useReleve } from "../composables/useReleve";
import { useShowWeek } from "../composables/useShowWeek";
import { useWeekStrip } from "../composables/useWeekStrip";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const router = useRouter();

const bundle = computed(() => store.bundle);
const today = computed(() => store.today);

/** Bilan de départ (lot 18) : repères sans relevé ; « Reprendre » si certains en ont un. */
const departTodo = computed(
  () => departMissing(bundle.value?.reperes ?? [], store.journal).length > 0,
);
const departStarted = computed(
  () =>
    departMissing(bundle.value?.reperes ?? [], store.journal).length <
    departReperes(bundle.value?.reperes ?? []).length,
);

const showWeek = useShowWeek();
const weekDays = useWeekStrip(today);

/** Test de la semaine (lot 15) : une seule proposition, dans la semaine ; rien quand elle est faite. */
const test = computed(() =>
  weekTest({ bundle: bundle.value, entries: store.journal, today: today.value }),
);
const releve = useReleve();
const sheetOpen = computed({
  get: () => !!releve.view.value,
  set: (o) => {
    if (!o) releve.close();
  },
});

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
        <Button variant="default" size="primary-action" @click="router.push({ name: 'settings' })"
          >Importer les séances</Button
        >
      </div>
    </template>

    <template v-else>
      <DayHead data-testid="home-head" :date="today" :today="today" />

      <WeekStrip v-if="showWeek" :days="weekDays" :selected="today" @select="onSelect" />

      <!-- Le bilan de départ passe avant la séance du jour ; une séance déjà faite garde sa carte. -->
      <DayPanel :date="today" :replace-card="departTodo">
        <template #card="{ sessionShown }">
          <DepartCard
            :resume="departStarted"
            :secondary="sessionShown"
            @start="router.push({ name: 'depart' })"
          />
        </template>
        <template #under-card="{ replaced }">
          <DayRow
            v-if="departTodo && !replaced"
            data-testid="depart-row"
            :title="DEPART_LABEL"
            :icon="ClipboardList"
            :done="false"
            :can-toggle="false"
            :sub="`${DEPART_MINUTES} min`"
            :to="{ name: 'depart' }"
            play
          />
        </template>
      </DayPanel>

      <section v-if="test" class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <h2 class="section-label">Le test de la semaine</h2>
          <RouterLink
            :to="{ name: 'suivi' }"
            data-testid="other-tests"
            class="flex min-h-12 items-center text-base underline underline-offset-4"
            >Autre test</RouterLink
          >
        </div>
        <WeekTestRow :view="test" @open="releve.open(test)" />
      </section>
      <ReleveSheet
        v-if="releve.view.value"
        v-model:open="sheetOpen"
        :view="releve.view.value"
        :today="today"
        v-bind="releve.editing.value ? { editing: releve.editing.value } : {}"
        @save="releve.save"
        @remove="releve.remove"
      />
    </template>
  </section>
</template>
