<script setup lang="ts">
import { ref, watch } from "vue";
import type { StepNote } from "../../domain/player";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import PainScale from "./PainScale.vue";

/**
 * Note d'un exercice (lot 28), plein écran : le texte en haut, au-dessus du clavier, la douleur
 * dessous. Rien n'est écrit avant « Enregistrer ».
 */
const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  name: string;
  note: string;
  pain: number | null;
  /** Exercice en cours : on peut le passer si la douleur dépasse 3. */
  skippable?: boolean;
}>();
const emit = defineEmits<{ save: [note: StepNote]; skip: [] }>();

const text = ref("");
const level = ref<number | null>(null);
watch(
  open,
  (o) => {
    if (!o) return;
    text.value = props.note;
    level.value = props.pain;
  },
  { immediate: true },
);

function save(): void {
  emit("save", {
    note: text.value.trim(),
    ...(level.value !== null && { pain: level.value as StepNote["pain"] }),
  });
}
function onSave(): void {
  save();
  open.value = false;
}
function onSkip(): void {
  save();
  open.value = false;
  emit("skip");
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="player-note"
      class="top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none bg-background p-0 ring-0 sm:max-w-none"
    >
      <div
        class="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pt-[max(0.25rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <div class="sticky top-0 z-10 flex min-h-14 items-center justify-between bg-background">
          <Button variant="ghost" class="-ml-3 min-h-12 px-3 text-base" @click="open = false">
            Annuler
          </Button>
          <Button class="min-h-12 px-5 text-base" data-testid="note-save" @click="onSave">
            Enregistrer
          </Button>
        </div>
        <DialogTitle class="pt-2 pb-2 text-lg font-bold">{{ name }}</DialogTitle>
        <DialogDescription class="sr-only">Un mot et, si besoin, la douleur.</DialogDescription>
        <textarea
          v-model="text"
          rows="4"
          aria-label="Note sur l'exercice"
          placeholder="Écrire une note…"
          class="field-sizing-content max-h-[40dvh] min-h-28 w-full resize-none rounded-xl border border-border-strong bg-surface p-3 text-base placeholder:text-muted-foreground"
        />
        <PainScale v-model="level" class="mt-4" />
        <!-- Place gardée : rien ne bouge quand la douleur dépasse 3. -->
        <div class="mt-3 h-12">
          <Button
            v-if="skippable && level !== null && level > 3"
            variant="outline"
            class="h-12 w-full text-base"
            data-testid="note-skip"
            @click="onSkip"
          >
            Passer cet exercice
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
