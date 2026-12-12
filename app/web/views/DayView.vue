<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { DAY_NAMES, dayRelation } from "../../domain/home";
import { MONTHS_FR, daySheets } from "../../domain/print";
import { dayOf, weekAt } from "../../domain/week";
import { ChevronLeft, Printer } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import AlsoDone from "@/components/AlsoDone.vue";
import DayPanel from "@/components/DayPanel.vue";
import WeekStrip from "@/components/WeekStrip.vue";
import { useBack } from "../composables/useBack";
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
const title = computed(
  () =>
    `${DAY_NAMES[dayOf(date.value)]} ${Number(date.value.slice(8, 10))} ${MONTHS_FR[Number(date.value.slice(5, 7)) - 1] ?? ""}`,
);

const relation = computed(() => dayRelation(date.value, store.today));
const back = useBack();

const stripDays = useWeekStrip(date);

/** Remplace la page (jamais d'empilement : un seul retour ramène d'où l'on vient). */
function onSelect(target: string): void {
  const to = target === store.today ? { name: "home" } : { name: "day", params: { date: target } };
  // Venu de l'accueil : un retour arrière, sinon l'historique garderait deux accueils.
  const back = router.options.history.state.back;
  if (to.name === "home" && typeof back === "string" && router.resolve(back).name === "home") {
    router.back();
    return;
  }
  void router.replace(to);
}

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
    <!-- Même tête que l'accueil : surtitre + date ; le retour (48 px) remplace le bouton calendrier. -->
    <header data-testid="day-head" class="flex items-start gap-3">
      <RouterLink
        :to="back.to.value"
        data-testid="back"
        class="hover-tint flex size-12 shrink-0 items-center justify-center rounded-lg border border-border-strong"
        @click.prevent="back.go"
      >
        <ChevronLeft class="size-6" aria-hidden="true" />
        <span class="sr-only">{{ back.label.value }}</span>
      </RouterLink>
      <div class="min-w-0 flex-1">
        <p data-testid="day-relation" class="text-sm font-semibold text-muted-foreground">
          {{ relation }}
        </p>
        <h1 class="text-xl font-bold text-balance">{{ title }}</h1>
      </div>
    </header>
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
