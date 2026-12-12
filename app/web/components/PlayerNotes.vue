<script setup lang="ts">
import { Pencil, Plus } from "@lucide/vue";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import SheetHandle from "./SheetHandle.vue";

/**
 * Notes de la séance en cours (lot 15) : les exercices déjà vus, celui d'à présent compris. On
 * reprend une note sans revenir à l'exercice ni relancer son minuteur.
 */
const open = defineModel<boolean>("open", { required: true });
defineProps<{ items: { step: number; label: string; note: string; pain?: number | null }[] }>();
const emit = defineEmits<{ edit: [step: number] }>();

/** Dans le même tour : la pause tient d'une feuille à l'autre. */
function edit(step: number): void {
  open.value = false;
  emit("edit", step);
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="player-notes"
      class="top-auto bottom-0 left-0 max-h-[90dvh] max-w-none translate-x-0 translate-y-0 gap-3 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <SheetHandle />
      <DialogTitle>Notes de la séance</DialogTitle>
      <DialogDescription class="sr-only">
        Toucher un exercice pour écrire ou modifier sa note.
      </DialogDescription>
      <ul class="flex flex-col divide-y divide-border">
        <li v-for="i in items" :key="i.step">
          <button
            type="button"
            class="hover-tint flex min-h-14 w-full items-center gap-3 py-2 text-left"
            data-testid="note-row"
            @click="edit(i.step)"
          >
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{{ i.label }}</span>
              <span class="block text-base whitespace-pre-line text-muted-foreground">
                {{ i.note || "Ajouter une note"
                }}<template v-if="i.pain != null"> · douleur {{ i.pain }}/10</template>
              </span>
            </span>
            <component
              :is="i.note || i.pain != null ? Pencil : Plus"
              class="size-5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </button>
        </li>
      </ul>
    </DialogContent>
  </Dialog>
</template>
