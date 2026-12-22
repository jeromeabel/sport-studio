<script setup lang="ts">
import { computed, toRaw } from "vue";
import { RouterLink } from "vue-router";
import { GripVertical } from "@lucide/vue";
import {
  bumpDose,
  DOSE_STEPS,
  setUnit,
  unitOf,
  withDose,
  type DoseField,
} from "../../../../domain/dose-edit";
import type { Dose, Range, Step } from "../../../../domain/schema";
import { useColumns } from "../../columns";
import { useDesk } from "../../desk";
import { daysText, exerciseImage, stepExercise } from "../../nav";
import { useStudioStore } from "../../store";
import RowMenu from "./RowMenu.vue";
import Stepper from "./Stepper.vue";

/** Une étape : hauteur fixe, tout ce qui peut apparaître a sa place réservée. */
const props = defineProps<{
  step: Step;
  phase: number;
  rounds: boolean;
  /** Dose que le programme fixe plus tard, si elle diffère. */
  planned?: { text: string; to: string } | null;
  error?: string | null;
  marked?: boolean;
}>();
const store = useStudioStore();
const desk = useDesk();
const cols = useColumns();

const exercise = computed(() =>
  store.state ? stepExercise(props.step, toRaw(store.state).studio) : null,
);
const image = computed(() => exerciseImage(exercise.value));
const missing = computed(() => desk.missing[props.step.id] ?? []);
const unit = computed(() => unitOf(props.step.dose));

const low = (r: Range): number => (typeof r === "number" ? r : r[0]);
const text = (r: Range): string => (typeof r === "number" ? String(r) : `${r[0]}–${r[1]}`);

const main = computed(() => {
  const u = unit.value;
  const v = u ? props.step.dose?.[u] : undefined;
  if (!u || v === undefined) return null;
  const minutes = u === "duration" && typeof v === "number" && v >= 60 && v % 60 === 0;
  const word = u === "reps" ? "rép." : minutes ? "min" : "s";
  return {
    field: u,
    value: minutes ? String(v / 60) : text(v),
    unit: props.step.dose?.side ? `${word}/côté` : word,
    atMin: low(v) <= DOSE_STEPS[u].min,
  };
});
const sets = computed(() => (unit.value && !props.rounds ? (props.step.dose?.sets ?? 1) : null));
const rest = computed(() => {
  if (sets.value === null) return null;
  const r = props.step.dose?.rest;
  return r !== undefined || low(sets.value) > 1 ? (r ?? 0) : null;
});

const setDose = (d: Dose) => desk.editStep(props.step.id, (s) => withDose(s, d));
const bump = (field: DoseField, dir: 1 | -1) =>
  desk.editStep(props.step.id, (s) => withDose(s, bumpDose(s.dose ?? {}, field, dir)));
const fix = () => setDose(setUnit(props.step.dose ?? {}, props.rounds ? "hold" : "reps"));

/** Une seule ligne sous le nom : le plus pressant d'abord. */
const note = computed(() => {
  if (props.error) return { text: props.error, alert: true };
  if (missing.value.length > 0) {
    return { text: `Il te manque : ${missing.value.join(", ")}`, alert: true };
  }
  return props.planned ? { text: props.planned.text, to: props.planned.to, alert: false } : null;
});
const tail = computed(() =>
  [
    props.step.repere ? "Test" : null,
    props.step.status === "paused"
      ? "En pause"
      : props.step.status === "caution"
        ? "Prudence"
        : null,
    props.step.days?.length ? daysText(props.step.days, null) : null,
    props.step.detail ? `« ${props.step.detail} »` : null,
  ]
    .filter(Boolean)
    .join(" · "),
);
const replacing = computed(() => desk.replacing === props.step.id);
const lifted = computed(() => desk.dragged?.kind === "step" && desk.dragged.id === props.step.id);

function lift(e: DragEvent): void {
  desk.dragged = { kind: "step", id: props.step.id };
  if (!e.dataTransfer) return;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", props.step.label);
  const row = (e.currentTarget as HTMLElement).closest("[data-step]");
  if (row) e.dataTransfer.setDragImage(row, 16, 24);
}
const action =
  "relative text-sm text-muted-foreground underline underline-offset-4 after:absolute after:-inset-x-1 after:-top-1 after:-bottom-3 hover:text-foreground";
</script>

<template>
  <li
    :data-step="step.id"
    tabindex="-1"
    class="group/row mb-2 grid scroll-my-4 items-center gap-x-2.5 rounded-xl border bg-surface pr-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    :class="[
      cols.oneLine
        ? 'h-[78px] grid-cols-[28px_64px_minmax(0,1fr)_auto_36px]'
        : 'h-28 grid-cols-[28px_56px_minmax(0,1fr)_36px] grid-rows-[60px_44px] content-center',
      replacing || desk.shownStep === step.id ? 'border-accent' : 'border-border',
      replacing && 'bg-surface-2',
      lifted && 'opacity-35',
      marked && 'shadow-[0_-5px_0_-1px_var(--color-accent)]',
    ]"
  >
    <span
      draggable="true"
      class="grid h-full cursor-grab place-items-center text-muted-foreground"
      :class="!cols.oneLine && 'row-span-2'"
      title="Glisser pour déplacer"
      data-testid="handle"
      @dragstart="lift"
      @dragend="desk.dragged = null"
    >
      <GripVertical class="size-5" aria-hidden="true" />
    </span>
    <span
      class="h-14 overflow-hidden rounded-lg"
      :class="image && 'bg-plate-paper'"
      aria-hidden="true"
    >
      <img
        v-if="image"
        :src="image"
        alt=""
        draggable="false"
        class="size-full object-contain p-0.5"
      />
    </span>
    <div class="min-w-0">
      <p
        class="text-[15px] leading-[18px] font-semibold"
        :class="note ? 'truncate' : 'line-clamp-2'"
        :title="step.label"
      >
        {{ step.label || "Sans nom" }}
      </p>
      <p
        v-if="note"
        class="text-[13px] leading-[18px]"
        :class="[
          note.alert ? 'text-state-caution' : 'text-muted-foreground',
          !note.to && 'truncate',
        ]"
        :title="note.text"
        data-testid="row-note"
      >
        <RouterLink
          v-if="note.to"
          :to="note.to"
          class="relative flex w-fit max-w-full underline underline-offset-2 before:absolute before:inset-x-0 before:-top-[18px] before:bottom-0 before:content-['']"
          ><span class="truncate">{{ note.text }}</span></RouterLink
        >
        <template v-else>{{ note.text }}</template>
      </p>
      <!-- Les actions passent par-dessus la fin du détail : rien ne bouge au survol. -->
      <div class="relative mt-0.5 flex h-5 min-w-0 items-center whitespace-nowrap">
        <span
          class="min-w-0 truncate text-[13px] text-muted-foreground"
          :title="tail || undefined"
          >{{ tail }}</span
        >
        <span
          class="absolute inset-y-0 right-0 flex items-center gap-3 pl-3 [@media(hover:none)]:opacity-100"
          :class="[
            replacing
              ? 'bg-surface-2'
              : 'bg-surface opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100',
          ]"
        >
          <button
            type="button"
            :class="action"
            class="w-[4.5rem] text-right"
            data-testid="replace"
            @click="replacing ? desk.stopReplace() : desk.startReplace(step.id)"
          >
            {{ replacing ? "Annuler" : "Remplacer" }}
          </button>
          <button
            type="button"
            :class="action"
            data-testid="remove"
            @click="desk.removeStep(step.id)"
          >
            Retirer
          </button>
        </span>
      </div>
    </div>
    <div
      class="flex gap-1.5"
      :class="!cols.oneLine && 'col-span-2 col-start-3 row-start-2'"
      data-testid="dose"
    >
      <template v-if="main">
        <Stepper
          quiet
          data-dose="sets"
          :value="sets === null ? null : text(sets)"
          :unit="sets !== null && low(sets) > 1 ? 'séries' : 'série'"
          :label="`séries de ${step.label}`"
          :at-min="sets !== null && low(sets) <= 1"
          @bump="bump('sets', $event)"
        />
        <Stepper
          quiet
          :data-dose="main.field"
          :value="main.value"
          :unit="main.unit"
          :label="`${main.unit} de ${step.label}`"
          :at-min="main.atMin"
          @bump="bump(main.field, $event)"
        />
        <Stepper
          quiet
          data-dose="rest"
          :value="rest === null ? null : String(rest)"
          unit="s repos"
          :label="`repos de ${step.label}`"
          :at-min="rest === 0"
          @bump="bump('rest', $event)"
        />
      </template>
      <span v-else class="flex h-11 w-[372px] items-center">
        <button
          v-if="step.slug"
          type="button"
          class="hover-tint h-10 rounded-xl border border-border px-4 text-sm font-semibold"
          data-testid="fix-dose"
          @click="fix"
        >
          Fixer une dose
        </button>
      </span>
    </div>
    <span :class="!cols.oneLine && 'col-start-4 row-start-1'">
      <RowMenu :step :phase :rounds :name="exercise?.name ?? step.label" />
    </span>
  </li>
</template>
