<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronLeft } from "@lucide/vue";
import { useBack } from "../composables/useBack";

/**
 * Le seul contrôle de retour de l'appli (lot 14d) : rond plein de 48 px, le même partout ;
 * `plate` : posé sur une plaque papier, la flèche en prend la couleur. Le nom de la page visée reste dit
 * aux lecteurs d'écran.
 */
const props = defineProps<{ fallback?: RouteLocationRaw; plate?: boolean }>();
const { label, to, go } = useBack(props.fallback);
</script>

<template>
  <RouterLink
    :to="to"
    data-testid="back"
    class="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full"
    :class="plate ? 'bg-foreground text-plate' : 'hover-tint bg-surface text-foreground'"
    @click.prevent="go"
  >
    <ChevronLeft class="size-6" aria-hidden="true" />
    <span class="sr-only">{{ label }}</span>
  </RouterLink>
</template>
