<script setup lang="ts">
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "@lucide/vue";

/**
 * Statut de système (lot 19e, vote A1) : import, saisie, avertissement. Carte à fond pastel (lot 20),
 * icône + titre + texte ; erreur rouge, avertissement orange, réussite vert, information bleu
 * (jetons `--status-*`). Jamais pour « fait » ni pour un jour : l'état d'un jour reste une inversion.
 */
type Kind = "error" | "warning" | "success" | "info";
defineProps<{ kind: Kind; title: string }>();

const ICONS = { error: CircleAlert, warning: TriangleAlert, success: CircleCheck, info: Info };
const TINT = {
  error: "bg-status-error/12",
  warning: "bg-status-warning/12",
  success: "bg-status-success/12",
  info: "bg-status-info/12",
};
const INK = {
  error: "text-status-error",
  warning: "text-status-warning",
  success: "text-status-success",
  info: "text-status-info",
};
</script>

<template>
  <div
    :data-kind="kind"
    :role="kind === 'error' || kind === 'warning' ? 'alert' : 'status'"
    class="flex gap-3 rounded-xl p-3"
    :class="TINT[kind]"
  >
    <component
      :is="ICONS[kind]"
      class="mt-0.5 size-5 shrink-0"
      :class="INK[kind]"
      aria-hidden="true"
    />
    <div class="min-w-0">
      <p class="font-semibold" :class="INK[kind]">{{ title }}</p>
      <div v-if="$slots.default" class="flex flex-col gap-1 text-sm text-foreground"><slot /></div>
    </div>
  </div>
</template>
