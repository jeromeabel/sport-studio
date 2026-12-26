<script setup lang="ts">
import { computed } from "vue";
import { Minus, Plus } from "@lucide/vue";
import { bumpDose, type DoseField } from "../../../../domain/dose-edit";
import { deepEqualDose } from "../../../../domain/dose-view";
import {
  bumpMinutes,
  PLAN_STEPS,
  sameItem,
  setItemMinutes,
  setPlanDose,
  setPlanRounds,
} from "../../../../domain/plan-choices";
import { minutesText } from "../../../../domain/dose-view";
import { doseText, type PlanContext } from "../../../../domain/plan-grid";
import { phaseRounds, resolveSchedule } from "../../../../domain/programme";
import {
  DAYS,
  MAX_ROUNDS,
  type Day,
  type DayItem,
  type Dose,
  type Range,
} from "../../../../domain/schema";
import type { WeekType } from "../../../../domain/week-type";
import { DAY_NAME } from "../../programme";
import { useProgrammeDrafts } from "../../programme-drafts";

/** Une ligne par semaine : celle qu'on a touchée se règle, les autres s'ouvrent. */
const props = defineProps<{
  context: PlanContext;
  week: number;
  day: Day;
  item: DayItem;
  /** Étape réglée ; absente pour une activité, qui n'a qu'une durée. */
  step?: string;
}>();
const emit = defineEmits<{ open: [at: { week: number; day: Day }] }>();
const drafts = useProgrammeDrafts();

type Row = {
  week: number;
  day: Day;
  dose?: Dose | undefined;
  rounds?: number | undefined;
  minutes?: [number, number] | undefined;
};
const seance = computed(() => {
  const { item } = props;
  return "seance" in item ? props.context.seances.find((s) => s.slug === item.seance) : undefined;
});
const phase = computed(() =>
  seance.value?.phases.find((ph) => ph.steps.some((st) => st.id === props.step)),
);

/** Les semaines qui portent cette séance (n'importe quel jour) ou cette activité (ce jour-là). */
const rows = computed((): Row[] => {
  const base = phase.value?.steps.find((st) => st.id === props.step)?.dose;
  return resolveSchedule(props.context.programme, props.context.seances).weeks.flatMap(
    (w): Row[] => {
      const at = (d: Day) => w.days[d]?.items.find((i) => sameItem(i, props.item));
      const days = "seance" in props.item ? [props.day, ...DAYS] : [props.day];
      const day = days.find(at);
      const here = day && at(day);
      if (!here) return [];
      if ("activity" in here) return [{ week: w.week, day, minutes: here.minutes }];
      return [
        {
          week: w.week,
          day,
          dose: (props.step && w.doses[here.seance]?.[props.step]) || base,
          rounds: phase.value && phaseRounds(phase.value, w.rounds?.[here.seance])?.count,
        },
      ];
    },
  );
});
const now = computed(() => rows.value.find((r) => r.week === props.week));
const later = computed(() => rows.value.filter((r) => r.week > props.week));
const sameNumbers = (a: Row, b: Row) =>
  deepEqualDose(a.dose, b.dose) && a.rounds === b.rounds && String(a.minutes) === String(b.minutes);
const alike = computed(() => later.value.every((r) => now.value && sameNumbers(r, now.value)));

const range = (r: Range) => (typeof r === "number" ? String(r) : r.join("–"));
const seconds = (n: number) =>
  n < 60 ? `${n} s` : n % 60 ? `${Math.floor(n / 60)} min ${n % 60}` : `${n / 60} min`;
const roundsText = (n: number) => `${n} tour${n > 1 ? "s" : ""}`;
const textOf = (r: Row) =>
  "activity" in props.item
    ? r.minutes
      ? minutesText(r.minutes)
      : "Sans durée"
    : [r.rounds && roundsText(r.rounds), doseText(r.dose)].filter(Boolean).join(" · ");

type Field = { id: DoseField | "rounds" | "minutes"; name: string; value: string; unit: string };
const fields = computed((): Field[] => {
  const r = now.value;
  if (!r) return [];
  const out: Field[] = [];
  if (r.minutes)
    out.push({
      id: "minutes",
      name: "min",
      value: range(r.minutes[0] === r.minutes[1] ? r.minutes[0] : r.minutes),
      unit: "min",
    });
  if (r.rounds)
    out.push({
      id: "rounds",
      name: "tours",
      value: String(r.rounds),
      unit: r.rounds > 1 ? "tours" : "tour",
    });
  const d = r.dose;
  if (d?.sets !== undefined)
    out.push({
      id: "sets",
      name: "séries",
      value: range(d.sets),
      unit: d.sets === 1 ? "série" : "séries",
    });
  if (d?.reps !== undefined)
    out.push({ id: "reps", name: "fois", value: range(d.reps), unit: "fois" });
  else if (d?.hold !== undefined)
    out.push({ id: "hold", name: "secondes", value: range(d.hold), unit: "secondes" });
  else if (d?.duration !== undefined)
    out.push({
      id: "duration",
      name: "durée",
      value: [d.duration].flat().map(seconds).join(" – "),
      unit: d.sets === undefined ? "durée" : "chacune",
    });
  return out;
});

const target = computed(() =>
  seance.value && props.step ? { seance: seance.value.slug, step: props.step } : null,
);
/** Écrit les chiffres de `r` sur les semaines visées. */
const write = (w: WeekType, r: Row, from: number, to: number): WeekType => {
  const span = { from, to };
  if (r.minutes) return setItemMinutes(w, props.day, span, props.item, r.minutes);
  const t = target.value;
  if (!t) return w;
  const dosed = r.dose ? setPlanDose(w, props.context, t, span, r.dose) : w;
  return r.rounds ? setPlanRounds(dosed, props.context, t, span, r.rounds) : dosed;
};
function save(next: Row): void {
  // Au minimum ou au maximum, le geste ne change rien : rien à écrire ni à annoncer.
  if (now.value && sameNumbers(next, now.value)) return;
  const { week, day, step } = props;
  const what = target.value ? `${target.value.seance}/${step}` : day;
  drafts.editPlan((w) => write(w, next, week, week), {
    toast: `Semaine ${week} changée`,
    merge: `plan:${week}:${what}`,
  });
}
function bump(id: Field["id"], dir: 1 | -1): void {
  const r = now.value;
  if (!r) return;
  if (id === "minutes") {
    if (r.minutes) save({ ...r, minutes: bumpMinutes(r.minutes, dir) });
  } else if (id === "rounds") {
    save({ ...r, rounds: Math.min(MAX_ROUNDS, Math.max(1, (r.rounds ?? 1) + dir)) });
  } else if (r.dose) save({ ...r, dose: bumpDose(r.dose, id, dir, PLAN_STEPS) });
}
function same(): void {
  const r = now.value;
  if (!r || alike.value) return;
  drafts.editPlan((w) => write(w, r, props.week + 1, w.weeks), {
    toast: "Pareil les semaines suivantes",
  });
}
</script>

<template>
  <div class="pb-3">
    <ul class="weeks">
      <li v-for="r in rows" :key="r.week" :data-week="r.week" :data-now="r.week === week || null">
        <template v-if="r.week === week">
          <span class="shrink-0 whitespace-nowrap font-semibold">Semaine {{ r.week }}</span>
          <div class="flex flex-wrap justify-end gap-x-4 gap-y-2">
            <button
              v-if="'activity' in item && !r.minutes"
              type="button"
              class="same"
              @click="save({ ...r, minutes: [30, 30] })"
            >
              Donner une durée
            </button>
            <div v-for="f in fields" :key="f.id" class="flex items-center gap-1">
              <button
                type="button"
                class="round"
                :aria-label="`Moins, ${f.name}`"
                @click="bump(f.id, -1)"
              >
                <Minus class="size-4" aria-hidden="true" />
              </button>
              <span class="value" aria-live="polite">
                <b>{{ f.value }}</b><span class="block text-sm text-muted-foreground">{{
                  f.unit
                }}</span>
              </span>
              <button
                type="button"
                class="round"
                :aria-label="`Plus, ${f.name}`"
                @click="bump(f.id, 1)"
              >
                <Plus class="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </template>
        <button
          v-else
          type="button"
          class="other"
          :aria-label="`Changer la semaine ${r.week}${r.day === day ? '' : `, ${DAY_NAME[r.day]}`} : ${textOf(r)}`"
          @click="emit('open', { week: r.week, day: r.day })"
        >
          <span>Semaine {{ r.week }}</span>
          <span>{{ textOf(r) }}</span>
        </button>
      </li>
    </ul>
    <button v-if="later.length" type="button" class="same mt-3" :disabled="alike" @click="same">
      Mettre pareil les semaines suivantes
    </button>
  </div>
</template>

<style scoped>
.weeks {
  border-radius: 1rem;
  background: var(--surface-2);
  padding: 0.4rem;
}
.weeks li {
  display: flex;
  min-height: 2.9rem;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border-radius: 0.7rem;
}
.weeks li[data-now] {
  min-height: 3.9rem;
  background: var(--background);
  padding: 0.4rem 0.75rem;
}
.other {
  display: flex;
  min-height: 2.9rem;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  padding-inline: 0.75rem;
  text-align: left;
}
.round {
  display: grid;
  width: 2.4rem;
  height: 2.4rem;
  place-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
}
.value {
  min-width: 3.6rem;
  text-align: center;
  line-height: 1.2;
}
.same {
  min-height: 2.5rem;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  padding-inline: 1rem;
  font-weight: 600;
}
.same:disabled {
  border-color: var(--border);
  color: var(--muted-foreground);
}
</style>
