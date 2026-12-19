<script setup lang="ts">
import { Button } from "@/components/ui/button";

/** `undoable` : après la dernière étape seulement ; ailleurs, « Précédent » fait le même geste. */
defineProps<{ label: string; undoable?: boolean }>();
const emit = defineEmits<{ undo: []; note: [] }>();
</script>

<template>
  <div
    role="status"
    class="flex items-center gap-1 rounded-lg bg-surface-2 pl-3 text-foreground"
    data-testid="skip-banner"
  >
    <p class="min-w-0 flex-1 truncate text-base">Passé : {{ label }}</p>
    <Button
      v-if="undoable"
      variant="ghost"
      class="min-h-12 px-3 text-base"
      data-testid="skip-undo"
      @click="emit('undo')"
    >
      Annuler
    </Button>
    <Button
      variant="ghost"
      class="min-h-12 px-3 text-base"
      data-testid="skip-note"
      @click="emit('note')"
    >
      Note
    </Button>
  </div>
</template>
