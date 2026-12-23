<script setup lang="ts">
import { computed, nextTick, ref, toRaw } from "vue";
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
import { extraDetail, rowDose } from "./row-dose";
import RowMenu from "./RowMenu.vue";
import Stepper from "./Stepper.vue";

/**
 * Une étape : on lit d'abord, on règle au toucher. La dose est un texte ; la rangée choisie montre
 * les − / + à la même place, sans changer de hauteur.
 */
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

/** Une seule ligne sous le nom, et seulement si elle dit autre chose que la dose. */
const flags = computed(() =>
  [
    props.step.repere ? "Test" : null,
    props.step.status === "paused"
      ? "En pause"
      : props.step.status === "caution"
        ? "Prudence"
        : null,
    props.step.days?.length ? daysText(props.step.days, null) : null,
  ]
    .filter(Boolean)
    .join(" · "),
);
const note = computed((): { text: string; full?: string; to?: string; alert?: boolean } | null => {
  if (props.error) return { text: props.error, alert: true };
  if (missing.value.length > 0) {
    return { text: `Il te manque : ${missing.value.join(", ")}`, alert: true };
  }
  if (props.planned) return props.planned;
  const { detail, dose } = props.step;
  const text = extraDetail(detail, dose);
  return text ? { text, full: detail } : null;
});
const summary = computed(() => rowDose(props.step.dose));

// Choisir : au clic n'importe où dans la rangée, ou quand le clavier y entre.
const root = ref<HTMLElement | null>(null);
const chosen = computed(() => desk.chosen === props.step.id);
let pressed = false;
let closing = false;
async function choose(): Promise<void> {
  if (chosen.value) return;
  const onDose = document.activeElement?.closest("[data-testid=dose]");
  desk.chosen = props.step.id;
  if (!onDose || !root.value?.contains(onDose)) return;
  // Le texte laisse sa place aux − / + : le focus les suit.
  await nextTick();
  root.value.querySelector<HTMLElement>("[data-bump]:not(:disabled)")?.focus();
}
function onFocus(): void {
  // À la souris, le clic décide : le bouton ne doit pas disparaître sous le doigt.
  if (!pressed && !closing) void choose();
}
function onClick(): void {
  pressed = false;
  void choose();
}
function close(): void {
  if (!chosen.value) return;
  desk.chosen = null;
  closing = true;
  root.value?.focus({ preventScroll: true });
  closing = false;
}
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
</script>

<template>
  <li
    ref="root"
    :data-step="step.id"
    :data-chosen="chosen || undefined"
    tabindex="-1"
    class="grid scroll-my-4 items-center gap-x-2.5 pr-1 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    :class="[
      cols.oneLine
        ? 'h-14 grid-cols-[28px_44px_minmax(0,1fr)_372px_36px]'
        : 'h-[88px] grid-cols-[28px_44px_minmax(0,1fr)_36px] grid-rows-[38px_44px] content-center',
      chosen && 'bg-surface-2',
      replacing && 'shadow-[inset_3px_0_0_var(--color-accent)]',
      lifted && 'opacity-35',
      marked && 'shadow-[0_-3px_0_var(--color-accent)]',
    ]"
    @pointerdown="pressed = true"
    @pointercancel="pressed = false"
    @pointerleave="pressed = false"
    @focusin="onFocus"
    @click="onClick"
    @keydown="pressed = false"
    @keydown.esc="close"
  >
    <span
      draggable="true"
      class="grid h-full cursor-grab place-items-center text-muted-foreground"
      :class="!cols.oneLine && 'row-span-2'"
      title="Glisser pour déplacer"
      data-testid="handle"
      @dragstart="lift"
      @dragend="
        desk.dragged = null;
        pressed = false;
      "
    >
      <GripVertical class="size-5" aria-hidden="true" />
    </span>
    <span
      class="size-11 overflow-hidden rounded-lg"
      :class="[image && 'bg-plate-paper', !cols.oneLine && 'row-span-2']"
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
        :class="note || flags ? 'truncate' : 'line-clamp-2'"
        :title="step.label"
      >
        {{ step.label || "Sans nom" }}
      </p>
      <p
        v-if="note || flags"
        class="flex text-[13px] leading-[18px] whitespace-nowrap text-muted-foreground"
        data-testid="row-note"
      >
        <span v-if="flags" class="max-w-full shrink-0 truncate" :title="flags"
          >{{ flags }}<template v-if="note">&nbsp;·&nbsp;</template></span
        >
        <RouterLink
          v-if="note?.to"
          :to="note.to"
          :title="note.text"
          class="relative flex min-w-0 underline underline-offset-2 before:absolute before:inset-x-0 before:-top-[18px] before:bottom-0 before:content-['']"
          ><span class="truncate">{{ note.text }}</span></RouterLink
        >
        <span
          v-else-if="note"
          class="min-w-0 truncate"
          :class="note.alert && 'text-state-caution'"
          :title="note.full ?? note.text"
          >{{ note.text }}</span
        >
      </p>
    </div>
    <div
      class="flex h-11 min-w-0 items-center gap-1.5"
      :class="!cols.oneLine && 'col-start-3 col-end-5 row-start-2'"
      data-testid="dose"
    >
      <button
        v-if="main && !chosen"
        type="button"
        class="hover-tint -ml-2 h-10 max-w-full truncate rounded-lg px-2 text-left text-[15px] tabular-nums"
        :aria-label="`Régler la dose de ${step.label} : ${summary}`"
        data-testid="dose-text"
      >
        {{ summary }}
      </button>
      <template v-else-if="main">
        <Stepper
          v-if="sets !== null"
          data-dose="sets"
          :value="text(sets)"
          :unit="low(sets) > 1 ? 'séries' : 'série'"
          :label="`séries de ${step.label}`"
          :at-min="low(sets) <= 1"
          @bump="bump('sets', $event)"
        />
        <Stepper
          :data-dose="main.field"
          :value="main.value"
          :unit="main.unit"
          :label="`${main.unit} de ${step.label}`"
          :at-min="main.atMin"
          @bump="bump(main.field, $event)"
        />
        <Stepper
          v-if="rest !== null"
          data-dose="rest"
          :value="String(rest)"
          unit="s repos"
          :label="`repos de ${step.label}`"
          :at-min="rest === 0"
          @bump="bump('rest', $event)"
        />
      </template>
      <button
        v-else-if="step.slug"
        type="button"
        class="hover-tint -ml-2 h-10 rounded-lg px-2 text-sm text-muted-foreground underline underline-offset-4"
        data-testid="fix-dose"
        @click="fix"
      >
        Fixer une dose
      </button>
    </div>
    <span :class="!cols.oneLine && 'col-start-4 row-start-1'">
      <RowMenu :step :phase :rounds :name="exercise?.name ?? step.label" />
    </span>
  </li>
</template>
