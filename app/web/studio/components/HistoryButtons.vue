<script setup lang="ts">
import { Redo2, Undo2 } from "@lucide/vue";
import "./moi/profil.css";

/** Annuler et refaire, toujours au même endroit de l'en-tête. */
defineProps<{ canUndo: boolean; canRedo: boolean }>();
const emit = defineEmits<{ undo: []; redo: [] }>();
</script>

<template>
  <div class="profil tools">
    <slot />
    <button
      type="button"
      class="round"
      aria-label="Annuler la dernière modification"
      title="Annuler (Ctrl+Z)"
      :disabled="!canUndo"
      data-testid="undo"
      @click="emit('undo')"
    >
      <Undo2 aria-hidden="true" />
    </button>
    <button
      type="button"
      class="round"
      aria-label="Refaire"
      title="Refaire (Ctrl+Maj+Z)"
      :disabled="!canRedo"
      data-testid="redo"
      @click="emit('redo')"
    >
      <Redo2 aria-hidden="true" />
    </button>
  </div>
</template>
