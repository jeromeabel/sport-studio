<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { ChevronLeft } from "@lucide/vue";
import { ddmm } from "../../domain/home";
import { dayOf, programmeAhead } from "../../domain/week";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const programme = computed(() => store.bundle?.programme ?? null);
const titleOf = (slug: string) => store.bundle?.seances.find((s) => s.slug === slug)?.title ?? slug;
const weeks = computed(() =>
  programme.value
    ? programmeAhead({ programme: programme.value, today: store.today, titleOf })
    : [],
);
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <RouterLink
      :to="{ name: 'home' }"
      class="flex min-h-12 items-center gap-1 self-start underline underline-offset-4"
    >
      <ChevronLeft class="size-5" aria-hidden="true" />
      Accueil
    </RouterLink>
    <h1 class="text-xl font-semibold">Programme</h1>

    <p v-if="!programme">Aucun programme.</p>

    <template v-else>
      <p class="text-muted-foreground">{{ programme.goal }}</p>
      <p v-if="weeks.length === 0">Programme terminé.</p>
      <section v-for="w in weeks" :key="w.week" data-testid="week" class="flex flex-col gap-2">
        <h2 class="text-base font-semibold">
          Semaine {{ w.week }}/{{ w.of }} · du {{ ddmm(w.monday) }}
        </h2>
        <ul class="flex flex-col divide-y divide-border">
          <li
            v-for="d in w.days"
            :key="d.date"
            :data-day="dayOf(d.date)"
            class="flex min-h-12 items-center gap-3"
          >
            <span class="w-9 shrink-0 self-start pt-3 text-muted-foreground">{{
              dayOf(d.date)
            }}</span>
            <span v-if="d.items.length === 0" class="text-muted-foreground">Repos</span>
            <ul v-else class="flex flex-1 flex-col">
              <li
                v-for="(item, i) in d.items"
                :key="i"
                class="flex min-h-12 flex-wrap items-center gap-x-2"
              >
                <RouterLink
                  v-if="item.seance"
                  :to="{ name: 'seance', params: { slug: item.seance } }"
                  :class="[
                    'inline-flex min-h-12 items-center underline underline-offset-4',
                    item.principal && 'font-semibold',
                  ]"
                  >{{ item.label }}</RouterLink
                >
                <span v-else :class="item.principal && 'font-semibold'">{{ item.label }}</span>
                <span v-if="!item.principal" class="text-sm text-muted-foreground">optionnel</span>
              </li>
            </ul>
            <span
              v-if="d.changed"
              class="shrink-0 rounded-sm bg-accent px-1.5 text-sm text-accent-foreground"
              >changé</span
            >
          </li>
        </ul>
      </section>
    </template>
  </section>
</template>
