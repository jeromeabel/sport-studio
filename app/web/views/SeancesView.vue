<script setup lang="ts">
import BackHome from "@/components/BackHome.vue";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { Star } from "@lucide/vue";
import type { SeanceType } from "../../domain/schema";
import { OTHER_GROUP_LABEL, SEANCE_TYPE_LABEL, seanceIcon } from "../lib/seance-icons";
import { useFavorites } from "../composables/useFavorites";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const { isFavorite } = useFavorites();
const onlyFavorites = ref(false);

const groups = computed(() => {
  const by = new Map<string, NonNullable<typeof store.bundle>["seances"]>();
  for (const s of store.bundle?.seances ?? []) {
    if (onlyFavorites.value && !isFavorite(s.slug)) continue;
    const label = s.type ? SEANCE_TYPE_LABEL[s.type as SeanceType] : OTHER_GROUP_LABEL;
    by.set(label, [...(by.get(label) ?? []), s]);
  }
  return [...by].map(([label, seances]) => ({ label, seances }));
});
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <BackHome />
    <h1 class="text-xl font-semibold">Séances</h1>
    <button
      type="button"
      data-testid="chip-favoris"
      :aria-pressed="onlyFavorites"
      class="flex min-h-12 items-center gap-2 self-start rounded-full border border-border px-4 text-base aria-pressed:bg-foreground aria-pressed:text-background"
      @click="onlyFavorites = !onlyFavorites"
    >
      <Star class="size-5" aria-hidden="true" />
      Favoris
    </button>

    <section v-for="g in groups" :key="g.label" data-testid="group" class="flex flex-col gap-2">
      <h2 class="text-base font-semibold text-muted-foreground">{{ g.label }}</h2>
      <ul class="flex flex-col gap-2">
        <li v-for="s in g.seances" :key="s.slug">
          <RouterLink
            :to="{ name: 'seance', params: { slug: s.slug } }"
            data-testid="seance-link"
            class="flex min-h-12 items-center gap-3 rounded-2xl bg-surface p-3"
          >
            <component :is="seanceIcon(s.type)" class="size-6 shrink-0" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate text-lg font-semibold">{{ s.title }}</span>
            <span v-if="s.minutes !== undefined" class="text-sm text-muted-foreground"
              >{{ s.minutes }} min</span
            >
          </RouterLink>
        </li>
      </ul>
    </section>

    <nav class="flex gap-4 border-t border-border pt-4">
      <RouterLink
        :to="{ name: 'calendar' }"
        class="flex min-h-12 items-center underline underline-offset-4"
        >Calendrier</RouterLink
      >
      <RouterLink
        :to="{ name: 'data' }"
        class="flex min-h-12 items-center underline underline-offset-4"
        >Données</RouterLink
      >
    </nav>
  </section>
</template>
