<script setup lang="ts">
import { Check } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { BODY_ZONES, type BodyZone } from "../../domain/hub";
import SheetHandle from "./SheetHandle.vue";

/** Feuille « Filtrer » du catalogue : une partie du corps, ou tout ; un tap choisit et ferme. */
const open = defineModel<boolean>("open", { required: true });
const zone = defineModel<BodyZone | null>("zone", { required: true });

const choices: { id: BodyZone | null; label: string }[] = [
  { id: null, label: "Tout" },
  ...BODY_ZONES,
];

function pick(id: BodyZone | null): void {
  zone.value = id;
  open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="body-sheet"
      class="top-auto bottom-0 left-0 max-h-[90dvh] max-w-none translate-x-0 translate-y-0 gap-3 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <SheetHandle />
      <DialogTitle>Filtrer</DialogTitle>
      <DialogDescription class="sr-only">Choisis une partie du corps.</DialogDescription>
      <Button
        v-for="c in choices"
        :key="c.label"
        type="button"
        variant="outline"
        size="xl"
        class="w-full justify-between"
        :aria-pressed="zone === c.id"
        :data-testid="`body-${c.id ?? 'tout'}`"
        @click="pick(c.id)"
      >
        {{ c.label }}
        <Check v-if="zone === c.id" aria-hidden="true" />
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
