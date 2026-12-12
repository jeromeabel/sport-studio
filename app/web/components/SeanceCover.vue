<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronLeft, Printer, Star } from "@lucide/vue";
import { useBack } from "../composables/useBack";

/**
 * Tête illustrée de la fiche séance (maquette E5) : couverture sur une plaque papier pleine
 * largeur, trois contrôles ronds posés dessus (retour ; « Imprimer », « Favori »).
 */
defineProps<{ cover: string; printTo: RouteLocationRaw; favorite: boolean }>();
const emit = defineEmits<{ favorite: [] }>();
const { label, to, go } = useBack();

const ROUND =
  "flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-foreground text-plate";
</script>

<template>
  <header
    data-testid="seance-cover"
    class="plate relative -mx-4 -mt-4 h-52 overflow-hidden rounded-b-3xl"
  >
    <img :src="cover" alt="" class="absolute inset-0 size-full object-contain pt-4" />
    <div class="absolute inset-x-0 top-0 flex items-center justify-between p-4">
      <RouterLink :to="to" data-testid="back" :class="ROUND" @click.prevent="go">
        <ChevronLeft class="size-6" aria-hidden="true" />
        <span class="sr-only">{{ label }}</span>
      </RouterLink>
      <div class="flex gap-2">
        <RouterLink :to="printTo" data-testid="print-seance" :class="ROUND">
          <Printer class="size-5" aria-hidden="true" />
          <span class="sr-only">Imprimer</span>
        </RouterLink>
        <button
          type="button"
          data-testid="favorite"
          :aria-pressed="favorite"
          :class="ROUND"
          @click="emit('favorite')"
        >
          <Star class="size-5" :class="{ 'fill-current': favorite }" aria-hidden="true" />
          <span class="sr-only">Favori</span>
        </button>
      </div>
    </div>
  </header>
</template>
