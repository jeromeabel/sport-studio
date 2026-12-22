<script setup lang="ts">
import { computed } from "vue";
import { Check, Plus } from "@lucide/vue";
import { studioImageUrl } from "../store";
import { useOpenSeance } from "../useOpenSeance";

/** Un exercice cité (réponse de Claude, référence) : voir sa fiche, l'ajouter à la séance ouverte. */
const props = defineProps<{ slug: string }>();
const seance = useOpenSeance();
const exercise = computed(() => seance.find(props.slug));
const image = computed(() => exercise.value?.postures[0]?.image);
</script>

<template>
  <li v-if="exercise" class="flex items-center gap-1" data-testid="exercise-line">
    <button
      type="button"
      class="hover-tint flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-lg pr-2 text-left"
      @click="seance.show(slug)"
    >
      <span class="grid size-11 shrink-0 place-items-center rounded-lg bg-plate-paper p-0.5">
        <img
          v-if="image"
          :src="studioImageUrl(exercise, image)"
          alt=""
          loading="lazy"
          class="size-full object-contain"
        />
      </span>
      <span class="text-sm leading-tight font-semibold">{{ exercise.name }}</span>
    </button>
    <button
      v-if="seance.open.value"
      type="button"
      class="hover-tint grid size-10 shrink-0 place-items-center rounded-full border border-border-strong"
      :aria-label="`Ajouter ${exercise.name} à la séance${seance.has(slug) ? ' (elle y est déjà)' : ''}`"
      :title="seance.has(slug) ? 'Déjà dans la séance' : 'Ajouter à la séance'"
      data-testid="line-add"
      @click="seance.add(exercise)"
    >
      <component :is="seance.has(slug) ? Check : Plus" class="size-4.5" aria-hidden="true" />
    </button>
  </li>
</template>
