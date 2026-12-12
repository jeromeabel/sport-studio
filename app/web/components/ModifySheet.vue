<script setup lang="ts">
import type { ModifyChoice } from "../../domain/modify";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * Feuille « Modifier » de la carte du jour : reporter, changer de séance, retirer. Aucun choix
 * n'est plein (le bouton plein de l'écran reste celui de la carte) ; un tap choisit et ferme.
 */
const open = defineModel<boolean>("open", { required: true });
defineProps<{ title: string; choices: ModifyChoice[]; help?: string }>();
const emit = defineEmits<{ pick: [ModifyChoice] }>();

function pick(c: ModifyChoice): void {
  open.value = false;
  emit("pick", c);
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="modify-sheet"
      class="top-auto bottom-0 left-0 max-h-[90dvh] max-w-none translate-x-0 translate-y-0 gap-3 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <DialogTitle>Modifier la séance</DialogTitle>
      <DialogDescription class="text-base text-muted-foreground">
        {{ title }}<template v-if="help"> · {{ help }}</template>
      </DialogDescription>
      <Button
        v-for="c in choices"
        :key="c.id"
        type="button"
        variant="outline"
        size="xl"
        class="w-full justify-start"
        :data-testid="`modify-${c.id}`"
        @click="pick(c)"
      >
        {{ c.label }}
      </Button>
    </DialogContent>
  </Dialog>
</template>
