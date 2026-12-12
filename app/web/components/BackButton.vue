<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronLeft } from "@lucide/vue";
import { useBack } from "../composables/useBack";

/**
 * Le seul contrôle de retour de l'appli (lot 14d) : bouton d'icône de 48 px, à contour ; rond
 * plein quand il est posé sur une plaque papier (`plate`). Le nom de la page visée reste dit
 * aux lecteurs d'écran.
 */
const props = defineProps<{ fallback?: RouteLocationRaw; plate?: boolean }>();
const { label, to, go } = useBack(props.fallback);
</script>

<template>
  <RouterLink
    :to="to"
    data-testid="back"
    class="flex size-12 shrink-0 cursor-pointer items-center justify-center"
    :class="
      plate
        ? 'rounded-full bg-foreground text-plate'
        : 'hover-tint rounded-lg border border-border-strong'
    "
    @click.prevent="go"
  >
    <ChevronLeft class="size-6" aria-hidden="true" />
    <span class="sr-only">{{ label }}</span>
  </RouterLink>
</template>
