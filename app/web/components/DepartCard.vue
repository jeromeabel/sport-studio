<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { DEPART_LABEL, DEPART_MINUTES } from "../../domain/depart";

/**
 * Bilan de départ (lot 18), à l'accueil tant qu'il n'est pas fini : prend la place de la carte du
 * jour, avec ou sans programme (lot 20). Un seul bouton plein, vers le bilan ; « Reprendre » si des relevés sont déjà là.
 */
defineProps<{ resume: boolean; secondary?: boolean }>();
const emit = defineEmits<{ start: [] }>();
</script>

<template>
  <div
    data-testid="depart-card"
    class="relative flex min-h-54 flex-col gap-3 rounded-2xl border border-border bg-surface p-4"
  >
    <p class="text-sm font-semibold text-muted-foreground">Pour commencer</p>
    <div>
      <p class="text-xl leading-tight font-bold">{{ DEPART_LABEL }}</p>
      <p class="mt-0.5 text-sm text-muted-foreground">
        {{ DEPART_MINUTES }} min · ce que tu fais d'habitude, puis quelques essais
      </p>
    </div>
    <Button
      type="button"
      :variant="secondary ? 'outline' : 'default'"
      size="primary-action"
      class="mt-auto"
      @click="emit('start')"
    >
      {{ resume ? "Reprendre" : "Commencer" }}
    </Button>
  </div>
</template>
