<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { dayCell, type MarkSubject } from "../../domain/calendar";
import { DAY_NAMES } from "../../domain/home";
import { MONTHS_FR } from "../../domain/print";
import { dayOf, weekDates } from "../../domain/week";
import { Button } from "@/components/ui/button";
import DayPanel from "@/components/DayPanel.vue";
import WeekStrip, { type StripDay } from "@/components/WeekStrip.vue";
import { activityIcon, seanceIcon } from "../lib/seance-icons";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const appBuild = __APP_BUILD__;
const router = useRouter();

const bundle = computed(() => store.bundle);
const today = computed(() => store.today);
const programme = computed(() => bundle.value?.programme ?? null);

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const month = computed(() => capitalize(MONTHS_FR[Number(today.value.slice(5, 7)) - 1] ?? ""));
const dateLine = computed(
  () => `${DAY_NAMES[dayOf(today.value)].toLowerCase()} ${Number(today.value.slice(8, 10))}`,
);

const iconOf = (s: MarkSubject | null) =>
  !s ? null : s.kind === "seance" ? seanceIcon(s.type) : activityIcon(s.activity);

/** Bande de la semaine : marque et icône de chaque jour, mêmes règles que le calendrier. */
const stripDays = computed<StripDay[]>(() => {
  const b = bundle.value;
  if (!b) return [];
  const row = store.session;
  const input = {
    bundle: b,
    entries: store.journal,
    adjustments: store.adjustments,
    today: today.value,
    session: row && {
      seance: row.seance,
      date: row.date,
      plan: row.plan,
      state: { stepIndex: row.state.stepIndex, finished: row.state.finished },
    },
  };
  return weekDates(today.value).map((date) => {
    const key = dayOf(date);
    const { mark, subject } = dayCell(input, date);
    return {
      key,
      date,
      letter: key.slice(0, 1),
      num: Number(date.slice(8, 10)),
      isToday: date === today.value,
      icon: iconOf(subject),
      mark,
    };
  });
});

/** Aujourd'hui : rien (c'est l'accueil) ; un autre jour : sa page. */
function onSelect(date: string): void {
  if (date !== today.value) void router.push({ name: "day", params: { date } });
}
</script>

<template>
  <section class="relative mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4 pb-8">
    <h1 class="sr-only">Accueil</h1>

    <div v-if="!bundle" class="flex flex-col gap-3">
      <p class="text-xl font-semibold">Aucune séance pour l'instant.</p>
      <p class="text-muted-foreground">
        Les séances viennent de l'ordinateur, dans un fichier <code>bundle.zip</code>.
      </p>
      <Button variant="default" size="primary-action" @click="router.push({ name: 'data' })"
        >Importer un bundle</Button
      >
    </div>

    <template v-else>
      <div class="flex items-center justify-between gap-2">
        <RouterLink
          data-testid="month"
          to="/calendrier"
          class="flex min-h-12 items-center text-xl font-semibold"
          >{{ month }} ›</RouterLink
        >
        <p class="text-muted-foreground">{{ dateLine }}</p>
      </div>

      <WeekStrip :days="stripDays" @select="onSelect" />

      <DayPanel :date="today" />

      <nav aria-label="Pied" class="mt-auto flex gap-6 pt-4">
        <RouterLink
          v-if="programme"
          :to="{ name: 'programme' }"
          class="flex min-h-12 items-center underline underline-offset-4"
          >Programme</RouterLink
        >
        <RouterLink
          :to="{ name: 'seances' }"
          class="flex min-h-12 items-center underline underline-offset-4"
          >Séances</RouterLink
        >
      </nav>
    </template>

    <p data-testid="version" class="absolute right-2 bottom-1 text-[10px] text-muted-foreground">
      {{ appBuild }}
    </p>
  </section>
</template>
