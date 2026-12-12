<script setup lang="ts">
import type { Component } from "vue";
import { RouterLink } from "vue-router";
import { Star } from "@lucide/vue";

/**
 * Carte de séance de la grille « Exercices » (maquette E4) : couverture sur plaque papier,
 * titre, « durée · exos ». Sans couverture (séance sans type) : l'icône sur la surface.
 */
defineProps<{
  slug: string;
  title: string;
  sub: string;
  cover: string | null;
  icon: Component;
  favorite: boolean;
}>();
</script>

<template>
  <RouterLink
    :to="{ name: 'seance', params: { slug } }"
    data-testid="seance-link"
    class="hover-tint flex h-full flex-col gap-2 rounded-2xl bg-surface p-2"
  >
    <div
      class="relative flex aspect-4/3 items-center justify-center overflow-hidden rounded-xl"
      :class="cover ? 'plate bg-plate' : 'bg-surface-2'"
    >
      <img
        v-if="cover"
        :src="cover"
        alt=""
        data-testid="tile-cover"
        class="size-full object-contain"
      />
      <component :is="icon" v-else class="size-8 text-muted-foreground" aria-hidden="true" />
      <span v-if="favorite" data-testid="tile-favorite" class="absolute top-2 right-2 text-accent">
        <Star class="size-5 fill-current" aria-hidden="true" />
        <span class="sr-only">Favori</span>
      </span>
    </div>
    <div class="flex flex-col px-1 pb-1">
      <span class="line-clamp-2 font-semibold">{{ title }}</span>
      <span v-if="sub" class="text-sm text-muted-foreground">{{ sub }}</span>
    </div>
  </RouterLink>
</template>
