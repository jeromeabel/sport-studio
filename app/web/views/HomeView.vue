<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import DayHead from "@/components/DayHead.vue";
import DayPanel from "@/components/DayPanel.vue";
import WeekStrip from "@/components/WeekStrip.vue";
import { useWeekStrip } from "../composables/useWeekStrip";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const router = useRouter();

const bundle = computed(() => store.bundle);
const today = computed(() => store.today);

const stripDays = useWeekStrip(today);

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

      <WeekStrip :days="stripDays" :selected="today" @select="onSelect" />

      <DayPanel :date="today" />
    </template>
  </section>
</template>
