<script setup lang="ts">
import { Star } from "@lucide/vue";
import BackButton from "./BackButton.vue";

/**
 * Tête illustrée de la fiche séance (maquette E5) : couverture sur une plaque papier pleine
 * largeur, retour et « Favori » posés dessus (« Imprimer » est en bas de la fiche, lot 20).
 */
defineProps<{ cover: string; favorite: boolean }>();
const emit = defineEmits<{ favorite: [] }>();
</script>

<template>
  <header
    data-testid="seance-cover"
    class="plate relative -mx-4 -mt-4 h-52 overflow-hidden rounded-b-3xl"
  >
    <img :src="cover" alt="" class="absolute inset-0 size-full object-contain pt-4" />
    <div class="absolute inset-x-0 top-0 flex items-center justify-between p-4">
      <BackButton plate />
      <button
        type="button"
        data-testid="favorite"
        :aria-pressed="favorite"
        class="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border-strong"
        @click="emit('favorite')"
      >
        <Star class="size-5" :class="{ 'fill-current': favorite }" aria-hidden="true" />
        <span class="sr-only">Favori</span>
      </button>
    </div>
  </header>
</template>
