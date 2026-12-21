<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import CalendarDaySheet from "@/components/CalendarDaySheet.vue";
import MonthGrid from "@/components/MonthGrid.vue";
import ProgrammeCard from "@/components/ProgrammeCard.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { calendarMonth } from "../../domain/calendar";
import { programmeSummary } from "../../domain/programme-view";
import { useCalendarInput } from "../composables/useCalendarInput";
import { useAppStore } from "../stores/app";

/**
 * Calendrier (lot 21), page de détail : la carte programme (dépliée sur place), le mois en tuiles
 * (`?mois=AAAA-MM`), et la feuille d'un jour quand on en touche un. Remplace la page Programme
 * et le mois de Progrès.
 */
const store = useAppStore();
const route = useRoute();
const router = useRouter();
const input = useCalendarInput();

const summary = computed(() =>
  store.bundle ? programmeSummary({ bundle: store.bundle, today: store.today }) : null,
);

/** Le mois affiché vit dans l'URL : le retour depuis un jour le retrouve. */
const month = computed(() =>
  input.value
    ? calendarMonth(
        input.value,
        typeof route.query.mois === "string" ? route.query.mois : undefined,
      )
    : null,
);
function showMonth(m: string): void {
  void router.replace({ query: { ...route.query, mois: m } });
}

const selected = ref<string | null>(null);
const sheetOpen = ref(false);
function openDay(date: string): void {
  selected.value = date;
  sheetOpen.value = true;
}
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 p-4 pb-8">
    <ViewHeader title="Calendrier" />

    <p v-if="!store.bundle" class="text-muted-foreground">Aucune séance pour l'instant.</p>

    <template v-else>
      <ProgrammeCard v-if="summary" :summary="summary" />
      <MonthGrid v-if="month" :month="month" @open="openDay" @month="showMonth" />
      <CalendarDaySheet v-if="selected" v-model:open="sheetOpen" :date="selected" />
    </template>
  </section>
</template>
