<script setup lang="ts">
import { ref, watch } from "vue";
import { HEALTH_LINE } from "../../domain/imprevu";
import PainScale from "./PainScale.vue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{ note: string; pain?: number }>();
const emit = defineEmits<{ save: [{ note: string; pain?: number }] }>();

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
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="note-sheet"
      class="top-auto bottom-0 left-0 max-h-[90dvh] max-w-none translate-x-0 translate-y-0 gap-4 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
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
      <p v-if="pain !== null && pain > 3" class="text-muted-foreground">{{ HEALTH_LINE }}</p>
      <Button type="button" variant="default" size="primary-action" @click="save"
        >Enregistrer</Button
      >
    </DialogContent>
  </Dialog>
</template>
