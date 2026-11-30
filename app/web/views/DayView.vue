<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { ChevronLeft } from "@lucide/vue";
import { dayDone } from "../../domain/calendar";
import { DAY_NAMES } from "../../domain/home";
import { MONTHS_FR } from "../../domain/print";
import { dayOf } from "../../domain/week";
import DayPanel from "@/components/DayPanel.vue";
import { Button } from "@/components/ui/button";
import { activityIcon, seanceIcon } from "../lib/seance-icons";
import { useAppStore } from "../stores/app";

/** Page d'un jour passé ou à venir : la carte du jour, puis ce qui a aussi été fait. */
const store = useAppStore();
const route = useRoute();
const router = useRouter();

const date = computed(() => String(route.params.date));
const title = computed(
  () =>
    `${DAY_NAMES[dayOf(date.value)]} ${Number(date.value.slice(8, 10))} ${MONTHS_FR[Number(date.value.slice(5, 7)) - 1] ?? ""}`,
);

/** Entrées séance (hors `quick`) et activité du jour, sauf celles déjà montrées au-dessus. */
const also = (shownIds: string[]) => {
  const b = store.bundle;
  if (!b) return [];
  return dayDone({ date: date.value, entries: store.journal, bundle: b })
    .filter((l) => !shownIds.includes(l.id))
    .map((l) => ({
      ...l,
      icon:
        l.subject.kind === "seance" ? seanceIcon(l.subject.type) : activityIcon(l.subject.activity),
    }));
};
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4 pb-8">
    <RouterLink
      :to="{ name: 'calendar' }"
      class="flex min-h-12 items-center gap-1 self-start underline underline-offset-4"
    >
      <ChevronLeft class="size-5" aria-hidden="true" />
      Calendrier
    </RouterLink>
    <h1 class="text-xl font-semibold">{{ title }}</h1>

    <p v-if="!store.bundle" class="text-muted-foreground">Aucune séance pour l'instant.</p>
    <DayPanel v-else v-slot="{ shownIds }" :date="date">
      <div v-if="also(shownIds).length" data-testid="also" class="flex flex-col gap-2">
        <h2 class="text-base font-semibold text-muted-foreground">Aussi ce jour-là</h2>
        <!-- Fait : carte inversée, comme les mini-cartes faites. -->
        <div
          v-for="l in also(shownIds)"
          :key="l.id"
          class="flex items-center gap-2 rounded-2xl bg-foreground p-3 text-background"
        >
          <component :is="l.icon" class="size-6 shrink-0" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-lg font-semibold">{{ l.title }}</p>
            <p class="truncate text-sm">{{ l.sub }}</p>
          </div>
          <Button
            v-if="l.detail"
            type="button"
            variant="outline"
            size="xl"
            class="min-w-12 border-background/60 bg-transparent px-3 text-base text-background hover:bg-transparent hover:text-background"
            @click="router.push({ name: 'entry', params: { date, id: l.id } })"
            >Voir</Button
          >
        </div>
      </div>
    </DayPanel>
  </section>
</template>
