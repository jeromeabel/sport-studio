<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { HEALTH_LINE } from "../../domain/imprevu";
import PainScale from "./PainScale.vue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import SheetHandle from "./SheetHandle.vue";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  note: string;
  pain?: number;
  /** Note de l'exercice en cours : au-delà de 3, proposer de le passer. */
  offerSkip?: boolean;
}>();
const emit = defineEmits<{ save: [{ note: string; pain?: number }]; skip: [] }>();

const text = ref(props.note);
const pain = ref<number | null>(props.pain ?? null);
watch(open, (o) => {
  if (!o) return;
  text.value = props.note;
  pain.value = props.pain ?? null;
});

function save(): void {
  emit("save", { note: text.value.trim(), ...(pain.value !== null && { pain: pain.value }) });
  open.value = false;
}

const stopHere = computed(() => !!props.offerSkip && pain.value !== null && pain.value > 3);

/** Enregistre la note, puis passe l'exercice. */
function saveAndSkip(): void {
  save();
  emit("skip");
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="note-sheet"
      class="top-auto bottom-0 left-0 max-h-[90dvh] max-w-none translate-x-0 translate-y-0 gap-4 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <SheetHandle />
      <DialogTitle>Ajouter une note</DialogTitle>
      <DialogDescription class="sr-only">Un mot et, si besoin, la douleur.</DialogDescription>
      <label class="flex flex-col gap-1">
        <span class="text-base">Un mot (facultatif)</span>
        <textarea
          v-model="text"
          rows="3"
          class="rounded-lg border border-border bg-background p-2 text-base"
        />
      </label>
      <div class="flex flex-col gap-2">
        <PainScale v-model="pain" />
        <Button v-if="pain !== null" type="button" variant="outline" size="xl" @click="pain = null"
          >Effacer la douleur</Button
        >
      </div>
      <p v-if="stopHere" class="text-lg font-medium">
        Au-delà de 3, on arrête l'exercice, pas la séance.
      </p>
      <p v-if="pain !== null && pain > 3" class="text-muted-foreground">{{ HEALTH_LINE }}</p>
      <template v-if="stopHere">
        <Button type="button" variant="default" size="primary-action" @click="saveAndSkip"
          >Passer cet exercice</Button
        >
        <Button type="button" variant="outline" size="xl" @click="save">Enregistrer</Button>
      </template>
      <Button v-else type="button" variant="default" size="primary-action" @click="save"
        >Enregistrer</Button
      >
    </DialogContent>
  </Dialog>
</template>
