<script setup lang="ts">
import { Button } from "@/components/ui/button";

/** Rien à enregistrer : un état en texte, pas un bouton ; la place reste la même. */
defineProps<{ dirty: boolean; saving?: boolean; blocked?: boolean }>();
const emit = defineEmits<{ save: [] }>();
</script>

<template>
  <Button
    :variant="dirty ? 'default' : 'ghost'"
    class="h-11 w-32 shrink-0 rounded-full"
    :class="!dirty && 'pointer-events-none font-normal text-muted-foreground'"
    :aria-disabled="!dirty || saving || blocked"
    data-testid="save"
    @click="emit('save')"
  >
    {{ saving ? "Enregistre…" : dirty ? "Enregistrer" : "Enregistré" }}
  </Button>
</template>
