<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import BackButton from "./BackButton.vue";

/**
 * En-tête commun, deux formes. Détail : barre compacte de 56 px, bouton de retour (icône, 48 px) à gauche puis titre (20 px, une ligne), sous-titre, puis le contenu
 * propre à la vue. `root` : page de premier niveau (onglet de la navigation du bas), sans retour.
 * `actions` : contrôles à droite du titre.
 */
defineProps<{
  title: string;
  sub?: string;
  fallback?: RouteLocationRaw;
  root?: boolean;
}>();
</script>

<template>
  <header class="flex flex-col gap-2">
    <div v-if="root" class="flex min-h-12 items-center gap-3">
      <h1 class="min-w-0 flex-1 text-xl font-bold text-balance">{{ title }}</h1>
      <slot name="actions" />
    </div>
    <div v-else data-testid="detail-bar" class="flex h-14 items-center gap-3">
      <BackButton :fallback="fallback" />
      <h1 class="min-w-0 flex-1 truncate text-lg font-bold">{{ title }}</h1>
      <slot name="actions" />
    </div>
    <p v-if="sub" data-testid="sub" class="text-muted-foreground">{{ sub }}</p>
    <slot />
  </header>
</template>
