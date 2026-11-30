<script setup lang="ts">
import { ref, watch } from "vue";
import type { SkipReason } from "../../domain/journal";
import PainScale from "./PainScale.vue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ choose: [{ reason: SkipReason; pain?: number }] }>();

const askPain = ref(false);
watch(open, (o) => {
  if (o) askPain.value = false;
});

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
      <DialogDescription class="sr-only"
        >Choisir la raison pour passer cette étape.</DialogDescription
      >
      <div v-if="!askPain" class="flex flex-col gap-3">
        <Button size="xl" variant="outline" @click="askPain = true">Douleur</Button>
        <Button size="xl" variant="outline" @click="choose('time')">Pas le temps</Button>
        <Button size="xl" variant="outline" @click="choose('other')">Autre</Button>
      </div>
      <PainScale
        v-else
        :model-value="null"
        @update:model-value="(n) => n !== null && choose('pain', n)"
      />
      <Button size="xl" variant="secondary" @click="open = false">Annuler</Button>
    </DialogContent>
  </Dialog>
</template>
