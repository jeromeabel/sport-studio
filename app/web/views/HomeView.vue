<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { DAY_NAMES } from "../../domain/home";
import { ChevronRight } from "@lucide/vue";
import { MONTHS_FR } from "../../domain/print";
import { dayOf } from "../../domain/week";
import { Button } from "@/components/ui/button";
import DayPanel from "@/components/DayPanel.vue";
import WeekStrip from "@/components/WeekStrip.vue";
import { useWeekStrip } from "../composables/useWeekStrip";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const router = useRouter();

const bundle = computed(() => store.bundle);
const today = computed(() => store.today);
const programme = computed(() => bundle.value?.programme ?? null);

/** « Lundi 7 décembre » : une seule ligne de date, lien vers le calendrier. */
const dateLink = computed(
  () =>
    `${DAY_NAMES[dayOf(today.value)]} ${Number(today.value.slice(8, 10))} ${
      MONTHS_FR[Number(today.value.slice(5, 7)) - 1] ?? ""
    }`,
);

const stripDays = useWeekStrip(today);

/** Aujourd'hui : rien (c'est l'accueil) ; un autre jour : sa page. */
function onSelect(date: string): void {
  if (date !== today.value) void router.push({ name: "day", params: { date } });
}
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4 pb-8">
    <h1 class="sr-only">Accueil</h1>

    <template v-if="!bundle">
      <div class="flex flex-col gap-3">
        <p class="text-xl font-semibold">Aucune séance pour l'instant.</p>
        <p class="text-muted-foreground">
          Les séances viennent de l'ordinateur, dans un fichier <code>bundle.zip</code>.
        </p>
        <Button variant="default" size="primary-action" @click="router.push({ name: 'data' })"
          >Importer les séances</Button
        >
      </div>

      <nav
        aria-label="Pied"
        class="sticky bottom-0 mt-auto flex gap-6 border-t border-border bg-background pt-1"
      >
        <RouterLink
          :to="{ name: 'settings' }"
          class="flex min-h-12 items-center underline underline-offset-4"
          >Paramètres</RouterLink
        >
      </nav>
    </template>

    <template v-else>
      <RouterLink
        data-testid="month"
        :to="{ name: 'calendar', query: { mois: today.slice(0, 7) } }"
        class="flex min-h-12 items-center gap-1 self-start text-xl font-semibold underline underline-offset-4"
        >{{ dateLink }}<ChevronRight class="size-5" aria-hidden="true"
      /></RouterLink>

      <WeekStrip :days="stripDays" :selected="today" @select="onSelect" />

      <DayPanel :date="today" />

      <nav
        aria-label="Pied"
        class="sticky bottom-0 mt-auto flex gap-6 border-t border-border bg-background pt-1"
      >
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
        <RouterLink
          :to="{ name: 'settings' }"
          class="flex min-h-12 items-center underline underline-offset-4"
          >Paramètres</RouterLink
        >
      </nav>
    </template>
  </section>
</template>
