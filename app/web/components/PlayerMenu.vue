<script setup lang="ts">
import type { Component } from "vue";
import {
  ClipboardList,
  PencilLine,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Square,
  X,
} from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import SheetHandle from "./SheetHandle.vue";

/**
 * Menu du lecteur (lots 20, 28) : une liste d'actions ; la note s'écrit sur son propre écran, que le
 * clavier ne cache pas.
 */
const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  /** Exercice en cours : titre de la feuille. */
  label: string;
  /** Sa note déjà écrite. */
  note: string;
  /** Réglage « Ajuster les doses sur le téléphone » (coupé par défaut). */
  adjustable?: boolean;
  redoable?: boolean;
  /** Phase en tours : « Ajouter un tour ». */
  rounds?: boolean;
}>();
type Choice = "note" | "round" | "redo" | "adjust" | "notes" | "stop";
const emit = defineEmits<{
  stop: [];
  adjust: [];
  redo: [];
  round: [];
  notes: [];
  note: [];
}>();

/** Un choix quitte le menu : la feuille se ferme, l'écran parent agit ensuite. */
function pick(e: Choice): void {
  open.value = false;
  if (e === "stop") emit("stop");
  else if (e === "adjust") emit("adjust");
  else if (e === "redo") emit("redo");
  else if (e === "round") emit("round");
  else if (e === "note") emit("note");
  else emit("notes");
}

const ROWS: { id: Choice; label: string; icon: Component; fill?: boolean }[] = [
  { id: "note", label: "Écrire une note", icon: PencilLine },
  { id: "round", label: "Ajouter un tour", icon: Plus },
  { id: "redo", label: "Refaire l'exercice", icon: RotateCcw },
  { id: "adjust", label: "Ajuster la dose", icon: SlidersHorizontal },
  { id: "notes", label: "Toute la séance", icon: ClipboardList },
  { id: "stop", label: "Arrêter la séance", icon: Square, fill: true },
];
const shown = (id: Choice) => {
  if (id === "round") return props.rounds;
  if (id === "redo") return props.redoable;
  return id === "adjust" ? props.adjustable : true;
};
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="player-menu"
      class="top-auto bottom-0 left-0 flex max-h-[90dvh] max-w-none translate-x-0 translate-y-0 flex-col gap-3 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <SheetHandle class="shrink-0" />
      <div class="flex items-center gap-3">
        <DialogTitle class="min-w-0 flex-1">{{ label }}</DialogTitle>
        <Button
          variant="ghost"
          size="icon"
          class="size-12 shrink-0 rounded-full bg-surface-2"
          data-testid="menu-close"
          @click="open = false"
        >
          <X class="size-6" aria-hidden="true" />
          <span class="sr-only">Fermer</span>
        </Button>
      </div>
      <DialogDescription class="sr-only">
        Écrire une note sur l'exercice, le refaire, ou arrêter la séance.
      </DialogDescription>
      <ul class="flex flex-col divide-y divide-border border-t border-border">
        <template v-for="r in ROWS" :key="r.id">
          <li v-if="shown(r.id)">
            <button
              type="button"
              class="hover-tint flex min-h-14 w-full items-center gap-4 text-left font-semibold"
              :data-testid="`menu-${r.id}`"
              @click="pick(r.id)"
            >
              <component
                :is="r.icon"
                class="size-6 shrink-0"
                :class="r.fill ? 'fill-current' : ''"
                aria-hidden="true"
              />
              {{ r.id === "note" && note ? "Modifier la note" : r.label }}
            </button>
          </li>
        </template>
      </ul>
    </DialogContent>
  </Dialog>
</template>
