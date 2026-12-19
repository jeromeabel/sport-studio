<script setup lang="ts">
import { ChevronLeft } from "@lucide/vue";

import { Button } from "@/components/ui/button";

// « ‹ Précédent » : une seule forme dans le lecteur, le bilan et le départ (lot 19c) ;
// `short` : « ‹ Préc. » au lecteur (lot 20).
defineProps<{ label: string; short?: boolean; disabled?: boolean }>();
defineEmits<{ click: [] }>();
</script>

<template>
  <Button
    variant="ghost"
    size="xl"
    class="px-2 text-base"
    :aria-label="label"
    :disabled="disabled"
    data-testid="action-back"
    @click="$emit('click')"
  >
    <ChevronLeft class="size-5" aria-hidden="true" />{{ short ? "Préc." : "Précédent" }}
  </Button>
</template>
