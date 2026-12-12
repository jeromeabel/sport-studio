<script setup lang="ts">
import { Button } from "@/components/ui/button";

defineProps<{ text: string }>();
const emit = defineEmits<{ undo: [] }>();
</script>

<template>
  <div
    role="status"
    class="flex items-center gap-1 rounded-lg border border-border-strong bg-surface-2 pl-3"
  >
    <p class="min-w-0 flex-1 text-base">{{ text }}</p>
    <Button
      variant="ghost"
      class="min-h-12 px-3 text-base"
      data-testid="undo"
      @click="emit('undo')"
    >
      Annuler
    </Button>
  </div>
</template>
