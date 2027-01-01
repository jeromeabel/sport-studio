<script setup lang="ts">
import { computed } from "vue";
import { reperePart, type RepereView } from "../../domain/reperes";
import { partIcon } from "../lib/seance-icons";

/**
 * Rangée du test de la semaine (accueil et Progrès, lot 21) : pointillé, sans signe, car elle
 * ouvre une feuille (la saisie), pas une page.
 */
const props = defineProps<{ view: RepereView }>();
defineEmits<{ open: [] }>();

const icon = computed(() => partIcon(reperePart(props.view.repere)));

/** Espace insécable entre le nombre et son unité : « 20 s » ne se coupe pas. */
const glue = (text: string | undefined) => text?.replace(/(\d) /g, "$1\u00a0");
const line = computed(() => {
  const { repere, last } = props.view;
  if (repere.kind === "longueur")
    return last ? `Dernière fois : ${glue(last.text)}` : "Pas encore fait";
  const next = glue(props.view.next);
  return next ? `Prochain palier : ${next}` : "Une minute, sans forcer";
});
</script>

<template>
  <button
    type="button"
    data-testid="weekly-test"
    class="hover-tint flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-border-strong px-4 py-3 text-left"
    @click="$emit('open')"
  >
    <component :is="icon" class="size-6 shrink-0" aria-hidden="true" />
    <span class="min-w-0 flex-1">
      <span class="block text-lg font-semibold">{{ view.repere.label }}</span>
      <span class="block text-sm text-muted-foreground">{{ line }}</span>
    </span>
  </button>
</template>
