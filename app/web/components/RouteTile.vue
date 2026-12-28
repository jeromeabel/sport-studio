<script setup lang="ts">
import { kmText, type Parcours } from "../../domain/parcours";
import { usePostureUrl } from "../composables/usePostureUrl";
import { appDeps } from "../stores/app";
import RouteTrace from "./RouteTrace.vue";

/** Un parcours à choisir : son tracé, son nom, sa distance. */
const props = defineProps<{ parcours: Parcours; on: boolean }>();
const emit = defineEmits<{ toggle: [] }>();
const map = usePostureUrl(appDeps.db, () => props.parcours.carte?.image);
</script>

<template>
  <button
    type="button"
    :aria-pressed="on"
    data-testid="route-tile"
    class="min-w-0 rounded-xl border px-1 py-2 text-center"
    :class="on ? 'border-foreground bg-foreground text-background' : 'border-border-strong'"
    @click="emit('toggle')"
  >
    <RouteTrace :parcours="parcours" :width="100" :height="76" :map="map" />
    <span class="mt-1 block truncate font-semibold">{{ parcours.nom }}</span>
    <span class="block text-sm whitespace-nowrap">{{ kmText(parcours.km) }}</span>
  </button>
</template>
