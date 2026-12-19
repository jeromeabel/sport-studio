<script setup lang="ts">
import type { ModifyChoice } from "../../domain/modify";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import SheetHandle from "./SheetHandle.vue";

/**
 * Feuille « Modifier » de la carte du jour : reporter, changer de séance, retirer. Aucun choix
 * n'est plein (le bouton plein de l'écran reste celui de la carte) ; un tap choisit et ferme.
 * Poignée en tête et « Annuler » en bas : la feuille dit comment se refermer.
 */
const open = defineModel<boolean>("open", { required: true });
defineProps<{ choices: ModifyChoice[]; help?: string }>();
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
      <SheetHandle />
      <DialogTitle>Modifier</DialogTitle>
      <!-- Le nom de la séance se lit sur la carte, derrière la feuille. -->
      <DialogDescription :class="help ? 'text-base text-muted-foreground' : 'sr-only'">
        {{ help ?? "Choisis ce qui change pour ce jour." }}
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
      <Button
        type="button"
        variant="ghost"
        size="xl"
        class="self-center justify-self-center"
        data-testid="sheet-cancel"
        @click="open = false"
      >
        Annuler
      </Button>
    </DialogContent>
  </Dialog>
</template>
