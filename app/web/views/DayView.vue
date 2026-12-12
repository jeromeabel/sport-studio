<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { daySheets } from "../../domain/print";
import { dayOf, weekAt } from "../../domain/week";
import { Printer } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import AlsoDone from "@/components/AlsoDone.vue";
import DayHead from "@/components/DayHead.vue";
import DayPanel from "@/components/DayPanel.vue";
import WeekStrip from "@/components/WeekStrip.vue";
import { previous } from "../composables/useBack";
import { usePrintDayPref } from "../composables/usePrintDayPref";
import { useWeekStrip } from "../composables/useWeekStrip";
import { useAppStore } from "../stores/app";

/**
 * Page d'un jour passé ou à venir : même présentation que l'accueil (surtitre, date, bande, carte,
 * rangées), en lecture — rien ne s'y lance (lot 14b).
 */
const store = useAppStore();
const route = useRoute();
const router = useRouter();

const date = computed(() => String(route.params.date));
const stripDays = useWeekStrip(date);

/** Remplace la page (jamais d'empilement : un seul retour ramène d'où l'on vient). */
function onSelect(target: string): void {
  const to = target === store.today ? { name: "home" } : { name: "day", params: { date: target } };
  // Venu de l'accueil : un retour arrière, sinon l'historique garderait deux accueils.
  const back = previous(router);
  if (to.name === "home" && back !== null && router.resolve(back).name === "home") {
    router.back();
    return;
  }
  void router.replace(to);
}

const day = computed(() => dayOf(date.value));
const printWeek = computed(() => weekAt(store.bundle?.programme, date.value));
const printDayPref = usePrintDayPref();
const hasSheet = computed(
  () =>
    printDayPref.value &&
    !!store.bundle &&
    daySheets(store.bundle, printWeek.value, store.adjustments).some((s) => s.day === day.value),
);
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-4 p-4 pb-6">
    <DayHead data-testid="day-head" :date="date" :today="store.today" />
    <WeekStrip v-if="store.bundle" :days="stripDays" :selected="date" @select="onSelect" />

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
