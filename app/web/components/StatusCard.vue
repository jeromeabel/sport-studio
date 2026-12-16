<script setup lang="ts">
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "@lucide/vue";

/**
 * Statut de système (lot 19e, vote A1) : import, saisie, avertissement. Carte à bord gauche épais,
 * icône + titre + texte ; erreur rouge, avertissement orange, réussite vert, information bleu
 * (jetons `--status-*`). Jamais pour « fait » ni pour un jour : l'état d'un jour reste une inversion.
 */
type Kind = "error" | "warning" | "success" | "info";
defineProps<{ kind: Kind; title: string }>();

const ICONS = { error: CircleAlert, warning: TriangleAlert, success: CircleCheck, info: Info };
const BORDER = {
  error: "border-status-error",
  warning: "border-status-warning",
  success: "border-status-success",
  info: "border-status-info",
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
    class="flex gap-3 rounded-xl border-l-4 bg-surface p-3"
    :class="BORDER[kind]"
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
