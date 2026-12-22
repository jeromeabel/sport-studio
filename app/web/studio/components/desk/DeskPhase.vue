<script setup lang="ts">
import { computed, ref } from "vue";
import { Plus } from "@lucide/vue";
import { estimateMinutes } from "../../../../domain/minutes";
import { bumpRounds } from "../../../../domain/rounds-edit";
import type { Rounds } from "../../../../domain/schema";
import { addStep, allStepIds, textStep } from "../../../../domain/seance-edit";
import { useDesk } from "../../desk";
import type { SeanceForm } from "../../seance";
import DeskRow from "./DeskRow.vue";
import PhaseMenu from "./PhaseMenu.vue";
import Stepper from "./Stepper.vue";

const props = defineProps<{
  phase: SeanceForm["phases"][number];
  index: number;
  count: number;
  planned: Record<string, { text: string; to: string }>;
  errors: Record<string, string>;
  phaseError: string | null;
}>();
const desk = useDesk();

const minutes = computed(() =>
  props.phase.steps.length > 0 ? `${estimateMinutes({ phases: [props.phase] })} min` : "Vide",
);
const setTitle = (title: string, merge = true): void =>
  desk.edit(
    (f) => ({ ...f, phases: f.phases.map((p, i) => (i === props.index ? { ...p, title } : p)) }),
    merge ? { merge: `phase:${props.index}` } : {},
  );
const bump = (field: keyof Rounds, dir: 1 | -1): void =>
  desk.edit((f) => ({
    ...f,
    phases: f.phases.map((p, i) =>
      i === props.index && p.rounds ? { ...p, rounds: bumpRounds(p.rounds, field, dir) } : p,
    ),
  }));
function addText(): void {
  const f = desk.form;
  if (!f) return;
  const step = textStep("Ligne de texte", allStepIds(f));
  desk.edit((form) => ({ ...form, ...addStep(form, props.index, step) }), {
    toast: "Ligne de texte ajoutée. Son texte se change dans « … ».",
  });
  desk.shownStep = step.id;
}

// Glisser : la place visée se lit au milieu de chaque rangée.
const root = ref<HTMLElement | null>(null);
const at = ref<number | null>(null);
function over(e: DragEvent): void {
  if (!desk.dragged || !root.value) return;
  e.preventDefault();
  const rows = [...root.value.querySelectorAll<HTMLElement>("[data-step]")];
  const next = rows.findIndex((r) => {
    const box = r.getBoundingClientRect();
    return e.clientY < box.top + box.height / 2;
  });
  at.value = next < 0 ? rows.length : next;
}
function leave(e: DragEvent): void {
  if (!root.value?.contains(e.relatedTarget as Node | null)) at.value = null;
}
function drop(e: DragEvent): void {
  if (!desk.dragged) return;
  e.preventDefault();
  over(e);
  const index = at.value ?? props.phase.steps.length;
  at.value = null;
  desk.drop({ phase: props.index, index });
}
</script>

<template>
  <section
    ref="root"
    :data-phase="index"
    :aria-label="phase.title"
    class="mt-3 rounded-2xl border-2 px-2 pt-1 pb-1"
    :class="at !== null ? 'border-accent' : 'border-transparent'"
    @dragover="over"
    @dragleave="leave"
    @drop="drop"
  >
    <header class="flex h-12 items-center gap-2">
      <div class="min-w-0 flex-1">
        <input
          :value="phase.title"
          aria-label="Titre de la phase"
          class="-my-1 h-9 w-full min-w-0 truncate rounded bg-transparent text-lg font-bold outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
          data-testid="phase-title"
          @input="setTitle(($event.target as HTMLInputElement).value)"
          @change="
            !($event.target as HTMLInputElement).value.trim() &&
            setTitle(`Phase ${index + 1}`, false)
          "
        />
        <p
          class="truncate text-[13px] leading-4"
          :class="phaseError ? 'text-destructive' : 'text-muted-foreground'"
        >
          {{ phaseError ?? minutes }}
        </p>
      </div>
      <template v-if="phase.rounds">
        <Stepper
          v-for="[field, unit] in [
            ['count', phase.rounds.count > 1 ? 'tours' : 'tour'],
            ['between', 's entre deux'],
            ['rest', 's entre tours'],
          ] as [keyof Rounds, string][]"
          :key="field"
          wide
          :data-rounds="field"
          :value="String(phase.rounds[field] ?? 0)"
          :unit="unit"
          :label="
            field === 'count'
              ? 'tours'
              : field === 'between'
                ? 'secondes entre deux exercices'
                : 'secondes entre deux tours'
          "
          :at-min="(phase.rounds[field] ?? 0) <= (field === 'count' ? 1 : 0)"
          @bump="bump(field, $event)"
        />
      </template>
      <PhaseMenu :phase :index :count />
    </header>
    <ul class="pt-1">
      <DeskRow
        v-for="(s, i) in phase.steps"
        :key="s.id"
        :step="s"
        :phase="index"
        :rounds="phase.rounds !== undefined"
        :planned="planned[s.id] ?? null"
        :error="errors[s.id] ?? null"
        :marked="at === i"
      />
    </ul>
    <button
      type="button"
      class="flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-muted-foreground hover:bg-surface-2"
      :class="at === phase.steps.length && 'shadow-[0_-5px_0_-1px_var(--color-accent)]'"
      data-testid="add-text"
      @click="addText"
    >
      <Plus class="size-4" aria-hidden="true" /> Ajouter une ligne de texte
    </button>
  </section>
</template>
