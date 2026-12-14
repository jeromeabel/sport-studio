<script setup lang="ts">
import { Button } from "@/components/ui/button";

/**
 * Pied d'une feuille où l'on écrit : « Annuler » à gauche, l'action (slot) prend le reste.
 * Une seule rangée, pour laisser la place au clavier du téléphone.
 */
const emit = defineEmits<{ cancel: [] }>();
</script>

<template>
  <div class="flex items-center gap-2" data-testid="sheet-actions">
    <Button
      type="button"
      variant="ghost"
      size="xl"
      class="shrink-0"
      data-testid="sheet-cancel"
      @click="emit('cancel')"
    >
      Annuler
    </Button>
    <slot />
  </div>
</template>
