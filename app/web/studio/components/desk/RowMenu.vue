<script setup lang="ts">
import { computed, ref } from "vue";
import { Ellipsis } from "@lucide/vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { setUnit, unitOf, withDose, type DoseUnit } from "../../../../domain/dose-edit";
import type { Dose, Range, Step } from "../../../../domain/schema";
import { moveStep } from "../../../../domain/seance-edit";
import { useDesk } from "../../desk";
import DayChips from "../DayChips.vue";
import { DOTS, MENU, MENU_CHECK, MENU_FIELD, MENU_ITEM, MENU_LABEL } from "./ui";

/** Réglages rares d'une étape, et déplacements sans glisser. */
const props = defineProps<{
  step: Step;
  phase: number;
  rounds: boolean;
  /** Nom de l'exercice au catalogue. */
  name: string;
}>();
const desk = useDesk();
const open = ref(false);

const unit = computed(() => unitOf(props.step.dose));
const UNITS: { id: DoseUnit; label: string }[] = [
  { id: "reps", label: "Répétitions" },
  { id: "hold", label: "Secondes tenues" },
  { id: "duration", label: "Durée (secondes)" },
];
const ends = computed<[number | "", number | ""]>(() => {
  const v = unit.value ? props.step.dose?.[unit.value] : undefined;
  if (v === undefined) return ["", ""];
  return typeof v === "number" ? [v, ""] : [v[0], v[1]];
});
const phases = computed(() => desk.form?.phases ?? []);

const setDose = (dose: Dose): void => desk.editStep(props.step.id, (s) => withDose(s, dose));
const val = (e: Event): string => (e.target as HTMLInputElement).value;

function onEnd(which: 0 | 1, e: Event): void {
  const u = unit.value;
  if (!u) return;
  const next: [number, number] = [Number(ends.value[0]), Number(ends.value[1])];
  next[which] = Math.max(0, Math.round(Number(val(e)) || 0));
  if (next[0] < 1) return;
  const range: Range = next[1] > next[0] ? next : next[0];
  setDose({ ...props.step.dose, [u]: range });
}
function onSide(e: Event): void {
  const { side: _side, ...dose } = props.step.dose ?? {};
  setDose((e.target as HTMLInputElement).checked ? { ...dose, side: true } : dose);
}
function onStatus(e: Event): void {
  const v = val(e);
  desk.editStep(props.step.id, ({ status: _s, ...s }) =>
    v === "paused" || v === "caution" ? { ...s, status: v } : s,
  );
}
const onLabel = (text: string, merge = true): void =>
  desk.editStep(
    props.step.id,
    (s) => ({ ...s, label: text }),
    merge ? { merge: `label:${props.step.id}` } : {},
  );
const onDetail = (e: Event): void =>
  desk.editStep(props.step.id, ({ detail: _d, ...s }) => (val(e) ? { ...s, detail: val(e) } : s), {
    merge: `detail:${props.step.id}`,
  });
function move(dir: -1 | 1): void {
  desk.edit((f) => ({ ...f, ...moveStep(f, props.step.id, dir) }), {
    toast: `${props.step.label} : déplacé.`,
  });
  desk.shownStep = props.step.id;
}
function moveInto(e: Event): void {
  const phase = Number(val(e));
  open.value = false;
  desk.dragged = { kind: "step", id: props.step.id };
  desk.drop({ phase, index: phases.value[phase]?.steps.length ?? 0 });
  desk.shownStep = props.step.id;
}
const replacing = computed(() => desk.replacing === props.step.id);
function replace(): void {
  open.value = false;
  if (replacing.value) desk.stopReplace();
  else desk.startReplace(props.step.id);
}
function remove(): void {
  open.value = false;
  desk.removeStep(props.step.id);
}
function consigne(): void {
  open.value = false;
  desk.consigne = props.step.slug ?? null;
}
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverTrigger :class="DOTS" :aria-label="`Réglages : ${step.label}`" data-testid="row-menu">
      <Ellipsis class="size-5" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        align="end"
        :side-offset="4"
        :class="MENU"
        :aria-label="`Réglages : ${step.label}`"
        data-testid="row-menu-content"
      >
        <button type="button" :class="MENU_ITEM" data-testid="replace" @click="replace">
          {{ replacing ? "Annuler le remplacement" : "Remplacer" }}
        </button>
        <button type="button" :class="MENU_ITEM" data-testid="remove" @click="remove">
          Retirer
        </button>
        <button v-if="step.slug" type="button" :class="MENU_ITEM" @click="consigne">
          Ma consigne
        </button>
        <template v-if="!step.repere">
          <label :class="MENU_LABEL">
            Compter en
            <select
              :class="MENU_FIELD"
              :value="unit ?? ''"
              data-field="unit"
              @change="setDose(setUnit(step.dose ?? {}, val($event) as DoseUnit))"
            >
              <option v-if="!unit" value="" disabled>Pas de dose</option>
              <option
                v-for="u in UNITS"
                :key="u.id"
                :value="u.id"
                :disabled="rounds && u.id === 'reps'"
              >
                {{ u.label }}
              </option>
            </select>
          </label>
          <div v-if="unit" class="flex gap-2">
            <label :class="MENU_LABEL" class="flex-1">
              De
              <input
                type="number"
                min="1"
                :class="MENU_FIELD"
                :value="ends[0]"
                data-field="from"
                @change="onEnd(0, $event)"
              />
            </label>
            <label :class="MENU_LABEL" class="flex-1">
              à (facultatif)
              <input
                type="number"
                min="1"
                :class="MENU_FIELD"
                :value="ends[1]"
                data-field="to"
                @change="onEnd(1, $event)"
              />
            </label>
          </div>
          <label v-if="unit" :class="MENU_CHECK">
            <input
              type="checkbox"
              class="size-5 accent-primary"
              :checked="!!step.dose?.side"
              data-field="side"
              @change="onSide"
            />
            Des deux côtés
          </label>
        </template>
        <div class="px-1 py-1.5">
          <p class="mb-1 text-sm text-muted-foreground">Seulement certains jours</p>
          <DayChips
            :model-value="step.days"
            @update:model-value="
              (days) => desk.editStep(step.id, ({ days: _d, ...s }) => (days ? { ...s, days } : s))
            "
          />
        </div>
        <label :class="MENU_LABEL">
          État
          <select
            :class="MENU_FIELD"
            :value="step.status ?? ''"
            data-field="status"
            @change="onStatus"
          >
            <option value="">Normal</option>
            <option value="caution">Prudence</option>
            <option value="paused">En pause</option>
          </select>
        </label>
        <label :class="MENU_LABEL">
          Nom affiché
          <input
            :class="MENU_FIELD"
            :value="step.label"
            data-field="label"
            @input="onLabel(val($event))"
            @change="!val($event).trim() && onLabel(name, false)"
          />
        </label>
        <label :class="MENU_LABEL">
          {{ step.slug ? "Texte affiché à la place de la dose" : "Texte affiché" }}
          <input
            :class="MENU_FIELD"
            :value="step.detail ?? ''"
            data-field="detail"
            @input="onDetail"
          />
        </label>
        <div class="mt-1 grid grid-cols-2 gap-1 border-t border-border pt-2">
          <button type="button" :class="MENU_ITEM" data-move="up" @click="move(-1)">Monter</button>
          <button type="button" :class="MENU_ITEM" data-move="down" @click="move(1)">
            Descendre
          </button>
        </div>
        <label v-if="phases.length > 1" :class="MENU_LABEL">
          Mettre dans…
          <select :class="MENU_FIELD" :value="phase" data-field="phase" @change="moveInto">
            <option v-for="(p, i) in phases" :key="i" :value="i">{{ p.title }}</option>
          </select>
        </label>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
