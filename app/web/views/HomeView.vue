<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import DayHead from "@/components/DayHead.vue";
import DayPanel from "@/components/DayPanel.vue";
import ListLink from "@/components/ListLink.vue";
import WeekStrip from "@/components/WeekStrip.vue";
import { Footprints } from "@lucide/vue";
import { repereViews, weeklyTest } from "../../domain/reperes";
import { useWeekStrip } from "../composables/useWeekStrip";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const router = useRouter();

const bundle = computed(() => store.bundle);
const today = computed(() => store.today);

const stripDays = useWeekStrip(today);

/** Repères (lot 15) : une seule proposition, dans la semaine ; rien quand elle est faite. */
const test = computed(() =>
  weeklyTest(repereViews(bundle.value?.reperes ?? [], store.journal, today.value), today.value),
);

/** Au moins un repère à noter (pas tous en pause). */
const canNote = computed(() => (bundle.value?.reperes ?? []).some((r) => r.status !== "paused"));

/** Aujourd'hui : rien (c'est l'accueil) ; un autre jour : sa page. */
function onSelect(date: string): void {
  if (date !== today.value) void router.push({ name: "day", params: { date } });
}
/** Espace insécable entre le nombre et son unité : « 20 s » ne se coupe pas. */
const testLine = computed(() => {
  const next = test.value?.next?.replace(/(\d) /g, "$1\u00a0");
  return next ? `Le test de la semaine · palier : ${next}` : "Le test de la semaine";
});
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

      <WeekStrip :days="stripDays" :selected="today" @select="onSelect" />

      <DayPanel :date="today" />

      <ListLink
        v-if="test"
        data-testid="weekly-test"
        :to="{ name: 'reperes' }"
        :icon="Footprints"
        :title="test.repere.label"
        :sub="testLine"
      />
      <!-- Le test proposé n'oblige à rien : les autres se notent le jour qu'on veut. -->
      <RouterLink
        v-if="canNote"
        :to="{ name: 'reperes' }"
        data-testid="other-repere"
        class="-mt-2 flex min-h-12 items-center self-start text-base underline underline-offset-4"
      >
        {{ test ? "Noter un autre repère" : "Noter un repère" }}
      </RouterLink>
    </template>
  </section>
</template>
