<script setup lang="ts">
import { computed, ref, toRaw } from "vue";
import { Button } from "@/components/ui/button";
import { resolveSchedule } from "../../../../domain/programme";
import type { Dose } from "../../../../domain/schema";
import { removeDoseFrom, setDoseFrom } from "../../../../domain/week-type";
import { changeTargets, formProgramme } from "../../programme";
import { draftForm, useProgrammeDrafts, type ProgrammeEntry } from "../../programme-drafts";
import { stepLabel } from "../../programme-view";
import { useStudioStore } from "../../store";
import { doseLine } from "../../usage";
import DoseFields from "../DoseFields.vue";
import { MENU_FIELD, MENU_LABEL } from "../desk/ui";

/** Doses qui changent au fil des semaines : « dès la semaine 3 », jusqu'au changement suivant. */
const props = defineProps<{ entry: ProgrammeEntry }>();
const store = useStudioStore();
const drafts = useProgrammeDrafts();
type Target = { week: number; seance: string; step: string };

const studio = computed(() => toRaw(store.state!).studio);
const plan = computed(() => props.entry.draft.plan);
const resolved = computed(
  () =>
    resolveSchedule(
      formProgramme(draftForm(props.entry.draft), props.entry.slug),
      studio.value.seances,
    ).weeks,
);
const doseAt = (t: Target): Dose | undefined =>
  resolved.value.find((w) => w.week === t.week)?.doses[t.seance]?.[t.step];
const keyOf = (t: Target): string => `${t.week}:${t.seance}:${t.step}`;
const rows = computed(() =>
  plan.value.changes.map((c) => {
    const before = doseAt({ ...c, week: c.week - 1 });
    return {
      ...c,
      key: keyOf(c),
      seanceTitle: studio.value.seances.find((s) => s.slug === c.seance)?.title ?? c.seance,
      label: stepLabel(c, studio.value),
      text: doseLine(c.dose),
      before: before ? doseLine(before) : "",
    };
  }),
);

const editing = ref<string | null>(null);
const used = computed(
  () =>
    new Set(
      [plan.value.type, ...plan.value.exceptions.map((e) => ({ [e.day]: e.plan }))]
        .flatMap((d) => Object.values(d))
        .flatMap((p) => p?.items ?? [])
        .flatMap((i) => ("seance" in i ? [i.seance] : [])),
    ),
);
const targets = computed(() =>
  changeTargets(studio.value.seances.filter((s) => used.value.has(s.slug))),
);
const seance = ref("");
const step = ref("");
const week = ref(2);
const chosen = computed(
  () => targets.value.find((t) => t.slug === seance.value) ?? targets.value[0],
);
const chosenStep = computed(
  () => chosen.value?.steps.find((s) => s.id === step.value) ?? chosen.value?.steps[0],
);
const chosenWeek = computed(() => Math.min(week.value, plan.value.weeks));
function add(): void {
  if (!chosen.value || !chosenStep.value) return;
  const t = { week: chosenWeek.value, seance: chosen.value.slug, step: chosenStep.value.id };
  const dose = doseAt(t);
  if (!dose) return;
  if (!plan.value.changes.some((c) => keyOf(c) === keyOf(t))) {
    drafts.editPlan((w) => setDoseFrom(w, t, dose));
  }
  editing.value = keyOf(t);
}
const setDose = (t: Target, dose: Dose | undefined): void => {
  if (!dose) return;
  drafts.editPlan((w) => setDoseFrom(w, { week: t.week, seance: t.seance, step: t.step }, dose), {
    merge: `dose:${keyOf(t)}`,
  });
};
</script>

<template>
  <ul v-if="rows.length > 0" class="divide-y divide-border border-y border-border">
    <li v-for="r in rows" :key="r.key" class="py-2" :data-change="r.key">
      <div class="flex items-center gap-3 px-1">
        <p class="min-w-0 flex-1">
          <span class="block font-semibold">{{ r.label }} : {{ r.text }}</span>
          <span class="block text-sm text-muted-foreground"
            >{{ r.seanceTitle }} · dès la semaine {{ r.week }}
            <template v-if="r.before"> · avant : {{ r.before }}</template></span
          >
        </p>
        <Button
          variant="outline"
          size="lg"
          :aria-expanded="editing === r.key"
          data-testid="dose-edit"
          @click="editing = editing === r.key ? null : r.key"
          >{{ editing === r.key ? "Fermer" : "Modifier" }}</Button
        >
        <Button
          variant="ghost"
          size="lg"
          :aria-label="`Retirer : ${r.label}, semaine ${r.week}`"
          data-testid="dose-remove"
          @click="drafts.editPlan((w) => removeDoseFrom(w, r), { toast: 'Dose retirée.' })"
          >Retirer</Button
        >
      </div>
      <DoseFields
        v-if="editing === r.key"
        class="mt-2 px-1"
        :model-value="r.dose"
        @update:model-value="setDose(r, $event)"
      />
    </li>
  </ul>
  <p v-if="plan.weeks < 2" class="px-1 py-2 text-sm text-muted-foreground">
    Il faut au moins deux semaines pour faire changer une dose.
  </p>
  <p v-else-if="targets.length === 0" class="px-1 py-2 text-sm text-muted-foreground">
    Pose d'abord une séance dans la semaine type.
  </p>
  <form v-else class="mt-2 flex flex-wrap items-end gap-2" @submit.prevent="add">
    <label :class="MENU_LABEL" class="min-w-40 flex-1">
      Séance
      <select
        :value="chosen?.slug"
        :class="MENU_FIELD"
        data-field="seance"
        @change="seance = ($event.target as HTMLSelectElement).value"
      >
        <option v-for="t in targets" :key="t.slug" :value="t.slug">{{ t.title }}</option>
      </select>
    </label>
    <label :class="MENU_LABEL" class="min-w-40 flex-1">
      Exercice
      <select
        :value="chosenStep?.id"
        :class="MENU_FIELD"
        data-field="step"
        @change="step = ($event.target as HTMLSelectElement).value"
      >
        <option v-for="s in chosen?.steps" :key="s.id" :value="s.id">{{ s.label }}</option>
      </select>
    </label>
    <label :class="MENU_LABEL">
      Dès la semaine
      <select
        :value="chosenWeek"
        :class="MENU_FIELD"
        data-field="week"
        @change="week = Number(($event.target as HTMLSelectElement).value)"
      >
        <option v-for="n in plan.weeks - 1" :key="n" :value="n + 1">{{ n + 1 }}</option>
      </select>
    </label>
    <Button type="submit" variant="outline" size="xl" class="mb-1.5" data-testid="dose-add"
      >Changer cette dose</Button
    >
  </form>
</template>
