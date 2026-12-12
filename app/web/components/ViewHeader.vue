<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronLeft } from "@lucide/vue";
import { useBack } from "../composables/useBack";

/** En-tête commun : retour nommé à gauche, titre, sous-titre, puis le contenu propre à la vue. */
/** `root` : page de premier niveau (onglet de la navigation du bas), sans lien de retour. */
const props = defineProps<{
  title: string;
  sub?: string;
  fallback?: RouteLocationRaw;
  root?: boolean;
}>();
const { label, to, go } = useBack(props.fallback);
</script>

<template>
  <header class="flex flex-col gap-1">
    <RouterLink
      v-if="!root"
      :to="to"
      data-testid="back"
      class="flex min-h-12 items-center gap-1 self-start underline underline-offset-4"
      @click.prevent="go"
    >
      <ChevronLeft class="size-5" aria-hidden="true" />
      {{ label }}
    </RouterLink>
    <h1 class="text-xl font-bold">{{ title }}</h1>
    <p v-if="sub" data-testid="sub" class="text-muted-foreground">{{ sub }}</p>
    <slot />
  </header>
</template>
