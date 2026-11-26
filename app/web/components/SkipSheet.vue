<script setup lang="ts">
import { ref, watch } from "vue";
import type { SkipReason } from "../../domain/journal";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ choose: [{ reason: SkipReason; pain?: number }] }>();

const askPain = ref(false);
watch(open, (o) => {
  if (o) askPain.value = false;
});

// TODO(Task 10) : PainScale remplace ces 11 boutons.
const rows = [
  [0, 1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10],
];

function choose(reason: SkipReason, pain?: number): void {
  emit("choose", pain === undefined ? { reason } : { reason, pain });
  open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="skip-sheet"
      class="top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 gap-3 rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <DialogTitle>Passer cette étape</DialogTitle>
      <div v-if="!askPain" class="flex flex-col gap-3">
        <Button size="xl" variant="outline" @click="askPain = true">Douleur</Button>
        <Button size="xl" variant="outline" @click="choose('time')">Pas le temps</Button>
        <Button size="xl" variant="outline" @click="choose('other')">Autre</Button>
      </div>
      <div v-else role="group" aria-label="Douleur, de 0 à 10" class="flex flex-col gap-3">
        <div v-for="(row, i) in rows" :key="i" class="grid grid-cols-6 gap-2">
          <Button
            v-for="n in row"
            :key="n"
            size="xl"
            variant="outline"
            class="px-0 tabular-nums"
            :aria-label="`Douleur ${n} sur 10`"
            :data-testid="`pain-${n}`"
            @click="choose('pain', n)"
          >
            {{ n }}
          </Button>
        </div>
      </div>
      <Button size="xl" variant="secondary" @click="open = false">Annuler</Button>
    </DialogContent>
  </Dialog>
</template>
