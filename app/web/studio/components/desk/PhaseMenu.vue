<script setup lang="ts">
import { computed, ref } from "vue";
import { Ellipsis } from "@lucide/vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { fromRounds, roundsBlocker, toRounds } from "../../../../domain/rounds-edit";
import {
  addStep,
  allStepIds,
  movePhase,
  removePhase,
  textStep,
} from "../../../../domain/seance-edit";
import { useDesk } from "../../desk";
import type { SeanceForm } from "../../seance";
import { DOTS, MENU, MENU_ITEM } from "./ui";

const props = defineProps<{ phase: SeanceForm["phases"][number]; index: number; count: number }>();
const desk = useDesk();
const open = ref(false);
const blocker = computed(() => roundsBlocker(props.phase));

function move(dir: -1 | 1): void {
  open.value = false;
  desk.stopAdding();
  desk.edit((f) => ({ ...f, ...movePhase(f, props.index, dir) }), {
    toast: `« ${props.phase.title} » : déplacée.`,
  });
}
function remove(): void {
  open.value = false;
  desk.stopAdding();
  if (props.phase.steps.some((s) => s.id === desk.replacing)) desk.stopReplace();
  desk.edit((f) => ({ ...f, ...removePhase(f, props.index) }), {
    toast: `« ${props.phase.title} » : supprimée.`,
  });
}
function addText(): void {
  open.value = false;
  if (!desk.form) return;
  const step = textStep("Ligne de texte", allStepIds(desk.form));
  desk.edit((f) => ({ ...f, ...addStep(f, props.index, step) }), {
    toast: "Ligne de texte ajoutée. Son texte se change dans « … ».",
  });
  desk.shownStep = step.id;
}
function toggleRounds(): void {
  open.value = false;
  const { phase, changed } = props.phase.rounds
    ? { phase: fromRounds(props.phase), changed: false }
    : toRounds(props.phase);
  desk.edit((f) => ({ ...f, phases: f.phases.map((p, i) => (i === props.index ? phase : p)) }), {
    toast: changed
      ? "En tours : plus de séries, les répétitions passent à 30 s."
      : props.phase.rounds
        ? "Plus de tours dans cette phase."
        : "Phase en tours.",
  });
}
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverTrigger
      :class="DOTS"
      :aria-label="`Phase ${phase.title} : actions`"
      data-testid="phase-menu"
    >
      <Ellipsis class="size-5" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        align="end"
        :side-offset="4"
        :class="MENU"
        :aria-label="`Phase ${phase.title}`"
      >
        <button type="button" :class="MENU_ITEM" data-testid="add-text" @click="addText">
          Ajouter une ligne de texte
        </button>
        <button type="button" :class="MENU_ITEM" :disabled="index === 0" @click="move(-1)">
          Monter
        </button>
        <button type="button" :class="MENU_ITEM" :disabled="index === count - 1" @click="move(1)">
          Descendre
        </button>
        <button
          type="button"
          :class="MENU_ITEM"
          :disabled="!phase.rounds && blocker !== null"
          data-testid="rounds"
          @click="toggleRounds"
        >
          {{ phase.rounds ? "Ne plus faire en tours" : "En tours" }}
        </button>
        <p v-if="!phase.rounds && blocker" class="px-3 pb-2 text-sm text-muted-foreground">
          {{ blocker }}
        </p>
        <button
          type="button"
          :class="MENU_ITEM"
          :disabled="count === 1"
          data-testid="remove-phase"
          @click="remove"
        >
          Supprimer la phase
        </button>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
