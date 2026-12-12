<script setup lang="ts">
import ListLink from "@/components/ListLink.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { Star } from "@lucide/vue";
import type { SeanceType } from "../../domain/schema";
import { OTHER_GROUP_LABEL, SEANCE_TYPE_LABEL, iconOfSeance } from "../lib/seance-icons";
import { Button } from "@/components/ui/button";
import { useFavorites } from "../composables/useFavorites";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const { isFavorite } = useFavorites();
const onlyFavorites = ref(false);
/** Le pied de l'accueil portait « Programme » ; il vit ici en attendant le hub (lot 14b). */
const programme = computed(() => store.bundle?.programme ?? null);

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
    <ViewHeader title="Séances" root />
    <ListLink
      v-if="programme"
      :to="{ name: 'programme' }"
      data-testid="programme-link"
      title="Programme"
      sub="Les semaines à venir"
    />
    <Button
      type="button"
      variant="outline"
      size="xl"
      data-testid="chip-favoris"
      :aria-pressed="onlyFavorites"
      class="self-start aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:hover:bg-foreground aria-pressed:hover:text-background"
      @click="onlyFavorites = !onlyFavorites"
    >
      <Star aria-hidden="true" />
      Favoris
    </Button>

    <section v-for="g in groups" :key="g.label" data-testid="group" class="flex flex-col gap-2">
      <h2 class="text-base font-semibold text-muted-foreground">{{ g.label }}</h2>
      <ul class="flex flex-col gap-2">
        <li v-for="s in g.seances" :key="s.slug">
          <RouterLink
            :to="{ name: 'seance', params: { slug: s.slug } }"
            data-testid="seance-link"
            class="hover-tint cursor-pointer flex min-h-12 items-center gap-3 rounded-2xl bg-surface p-3"
          >
            <component :is="iconOfSeance(s)" class="size-6 shrink-0" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate text-lg font-semibold">{{ s.title }}</span>
            <span v-if="s.minutes !== undefined" class="text-sm text-muted-foreground"
              >{{ s.minutes }} min</span
            >
          </RouterLink>
        </li>
      </ul>
    </section>
  </section>
</template>
