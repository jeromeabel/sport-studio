<script setup lang="ts">
import { computed, ref, toRaw, watch } from "vue";
import { useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DAYS, type Day, type ProgrammeFrontmatter } from "../../../../domain/schema";
import { slugify } from "../../../../domain/studio-edit";
import { fromWeekType } from "../../../../domain/week-type";
import { DAY_NAME, addDays, mondayOptions, programmeEnd } from "../../programme";
import { useProgrammeDrafts } from "../../programme-drafts";
import {
  ROLES,
  ROLE_LABEL,
  dayChoices,
  daysFrom,
  newWeek,
  planText,
  type NewDay,
  type Role,
} from "../../programme-view";
import { useStudioStore } from "../../store";
import { useStudioToday } from "../../useStudioToday";

/**
 * Nouveau programme en quatre choix : l'objectif, le début et la durée, les jours, le rôle de
 * chaque jour. Le rôle ne sert qu'à filtrer les séances. Rien n'est posé sans choix, rien n'est
 * écrit avant Enregistrer.
 */
const store = useStudioStore();
const drafts = useProgrammeDrafts();
const router = useRouter();
const today = useStudioToday();

const name = ref("");
const named = ref(false);
const start = ref("");
const weeks = ref(4);
const from = ref("");
const goal = ref("");
const goalTouched = ref(false);
/** Ce qui est réglé à la main survit à un autre « Partir de ». */
const startTouched = ref(false);
const weeksTouched = ref(false);
const touched = new Set<Day>();
const days = ref<Partial<Record<Day, NewDay>>>({});

const programmes = computed(() =>
  store.state
    ? [...toRaw(store.state).studio.programmes].sort((a, b) => b.start.localeCompare(a.start))
    : [],
);
const nextMonday = computed(() => {
  const day = new Date(`${today.value}T00:00:00Z`).getUTCDay();
  return addDays(today.value, (8 - day) % 7 || 7);
});
const mondays = computed(() => mondayOptions(today.value, start.value));
const draftOf = (slug: string) => drafts.peek(slug);
const studio = computed(() => (store.state ? toRaw(store.state).studio : null));
const source = computed(() => (from.value ? draftOf(from.value) : null));
const before = computed(() => source.value?.plan.type ?? {});
const beforeText = (day: Day): string =>
  before.value[day] ? planText(before.value[day], studio.value!) : "";

const blank = (day: Day): NewDay => ({ role: "", key: before.value[day] ? "before" : "" });
function toggleDay(day: Day): void {
  touched.add(day);
  const { [day]: had, ...rest } = days.value;
  days.value = had ? rest : { ...rest, [day]: blank(day) };
}
/** Un autre rôle propose d'autres séances : le choix d'avant n'y est gardé que s'il lui va. */
function setRole(day: Day, role: Role): void {
  touched.add(day);
  const d = days.value[day]!;
  const next = d.role === role ? "" : role;
  const fits =
    next && dayChoices(studio.value!, next).some((g) => g.choices.some((c) => c.key === d.key));
  days.value = {
    ...days.value,
    [day]: next ? { role: next, key: fits ? d.key : "" } : blank(day),
  };
}
const setKey = (day: Day, key: string): void => {
  touched.add(day);
  days.value = { ...days.value, [day]: { ...days.value[day]!, key } };
};
const chosenDays = computed(() => DAYS.filter((d) => days.value[d]));
const choicesOf = (day: Day) => {
  const role = days.value[day]?.role;
  return role && studio.value ? dayChoices(studio.value, role) : [];
};
const emptyText = (day: Day): string => {
  const role = days.value[day]!.role;
  if (role === "repos") return "Rien à poser";
  if (role && choicesOf(day).length === 0) return "Aucune séance de ce genre";
  return role || beforeText(day) ? "À choisir plus tard" : "Choisis d'abord un rôle";
};

function pick(slug: string): void {
  from.value = slug;
  const d = slug ? draftOf(slug) : null;
  if (!goalTouched.value) goal.value = d?.goal ?? "";
  days.value = daysFrom(d?.plan.type ?? {}, days.value, touched);
  if (!named.value) name.value = d ? `${d.name}, suite` : "Nouveau programme";
  if (!weeksTouched.value) weeks.value = d?.plan.weeks ?? 4;
  if (startTouched.value) return;
  const end = d ? programmeEnd({ start: d.start, weeks: d.plan.weeks }) : "";
  start.value = end > today.value ? end : nextMonday.value;
}
watch(
  () => drafts.creating,
  (c) => {
    if (!c) return;
    named.value = false;
    goalTouched.value = false;
    startTouched.value = false;
    weeksTouched.value = false;
    touched.clear();
    pick(c.from ?? "");
  },
  { immediate: true },
);

const ready = computed(
  () =>
    slugify(name.value) !== "" &&
    start.value !== "" &&
    Number.isInteger(weeks.value) &&
    weeks.value >= 1 &&
    weeks.value <= 52,
);
function create(): void {
  if (!store.state || !ready.value) return;
  const plan = {
    weeks: weeks.value,
    type: newWeek(store.state.studio, days.value, before.value),
    exceptions: [],
    changes: [],
    rounds: [],
    tests: [],
  };
  const p: ProgrammeFrontmatter = {
    name: name.value.trim(),
    start: start.value,
    goal: goal.value.trim(),
    rules: source.value?.rules ?? [],
    ...(source.value?.cles && { cles: source.value.cles }),
    ...fromWeekType(plan),
  };
  const taken = new Set([
    ...programmes.value.map((x) => x.slug),
    ...Object.keys(drafts.entries),
    ...store.state.invalid.map((n) => n.path.split("/").at(-1)!.replace(/\.md$/, "")),
  ]);
  const base = slugify(p.name);
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  drafts.create(slug, p);
  drafts.creating = null;
  void router.push({ name: "studio-programme", params: { slug } });
}
const value = (e: Event): string => (e.target as HTMLSelectElement).value;
const field =
  "h-11 w-full min-w-0 rounded-xl border border-border-strong bg-background px-3 text-base text-foreground";
const label = "flex min-w-0 flex-col gap-1 text-sm text-muted-foreground";
const legend = "mb-2 text-base font-bold";
const chip =
  "h-10 rounded-full border border-border-strong px-3 text-sm font-semibold aria-pressed:border-transparent aria-pressed:bg-select aria-pressed:text-select-foreground";
</script>

<template>
  <Dialog :open="drafts.creating !== null" @update:open="(o) => !o && (drafts.creating = null)">
    <DialogContent
      class="flex h-[min(90dvh,46rem)] flex-col sm:max-w-2xl"
      data-testid="new-programme-dialog"
    >
      <div class="shrink-0">
        <DialogTitle>Nouveau programme</DialogTitle>
        <DialogDescription>Une semaine type, répétée le temps que tu choisis.</DialogDescription>
      </div>
      <form class="flex min-h-0 flex-1 flex-col gap-3" @submit.prevent="create">
        <div class="-mx-1 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-1 pb-2">
          <fieldset class="grid grid-cols-2 gap-3">
            <legend :class="legend">1. Objectif</legend>
            <label :class="label" class="col-span-2">
              Ce que tu vises
              <input
                v-model="goal"
                :class="field"
                data-testid="new-goal"
                @input="goalTouched = true"
              />
            </label>
            <label :class="label" class="last:col-span-2">
              Nom du programme
              <input v-model="name" :class="field" data-testid="new-name" @input="named = true" />
            </label>
            <label v-if="programmes.length > 0" :class="label">
              Partir de
              <select
                :value="from"
                :class="field"
                data-testid="new-from"
                @change="pick(value($event))"
              >
                <option value="">Une semaine vide</option>
                <option v-for="p in programmes" :key="p.slug" :value="p.slug">
                  La semaine type de « {{ p.name }} »
                </option>
              </select>
            </label>
          </fieldset>
          <fieldset class="grid grid-cols-2 gap-3">
            <legend :class="legend">2. Début et durée</legend>
            <label :class="label">
              Début
              <select
                v-model="start"
                :class="field"
                data-testid="new-start"
                @change="startTouched = true"
              >
                <option v-for="m in mondays" :key="m.value" :value="m.value">{{ m.label }}</option>
              </select>
            </label>
            <label :class="label">
              Semaines
              <input
                v-model.number="weeks"
                type="number"
                min="1"
                max="52"
                :class="field"
                data-testid="new-weeks"
                @input="weeksTouched = true"
              />
            </label>
          </fieldset>
          <fieldset>
            <legend :class="legend">3. Jours</legend>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="day in DAYS"
                :key="day"
                type="button"
                :class="chip"
                class="first-letter:uppercase"
                :aria-pressed="!!days[day]"
                :data-new-day="day"
                @click="toggleDay(day)"
              >
                {{ DAY_NAME[day] }}
              </button>
            </div>
          </fieldset>
          <fieldset>
            <legend :class="legend">4. Rôle de chaque jour</legend>
            <p v-if="chosenDays.length === 0" class="text-sm text-muted-foreground">
              Choisis d'abord tes jours.
            </p>
            <ul v-else class="divide-y divide-border">
              <li
                v-for="day in chosenDays"
                :key="day"
                class="grid grid-cols-[5.5rem_1fr] items-center gap-x-3 gap-y-2 py-3"
                :data-role-day="day"
              >
                <span class="font-semibold first-letter:uppercase">{{ DAY_NAME[day] }}</span>
                <div
                  class="flex flex-wrap gap-2"
                  role="group"
                  :aria-label="`Rôle, ${DAY_NAME[day]}`"
                >
                  <button
                    v-for="r in ROLES"
                    :key="r"
                    type="button"
                    :class="chip"
                    :aria-pressed="days[day]!.role === r"
                    :data-role="r"
                    @click="setRole(day, r)"
                  >
                    {{ ROLE_LABEL[r] }}
                  </button>
                </div>
                <select
                  :value="days[day]!.key"
                  :class="field"
                  class="col-start-2 disabled:opacity-60"
                  :aria-label="`Séance, ${DAY_NAME[day]}`"
                  :disabled="
                    days[day]!.role === 'repos' || (!beforeText(day) && choicesOf(day).length === 0)
                  "
                  data-testid="new-seance"
                  @change="setKey(day, value($event))"
                >
                  <option value="">{{ emptyText(day) }}</option>
                  <option v-if="beforeText(day)" value="before">
                    Comme avant : {{ beforeText(day) }}
                  </option>
                  <optgroup v-for="g in choicesOf(day)" :key="g.title" :label="g.title">
                    <option v-for="c in g.choices" :key="c.key" :value="c.key">
                      {{ c.title }}
                    </option>
                  </optgroup>
                </select>
              </li>
            </ul>
          </fieldset>
        </div>
        <Button
          type="submit"
          size="xl"
          class="shrink-0 self-end"
          :disabled="!ready"
          data-testid="new-create"
          >Créer</Button
        >
      </form>
    </DialogContent>
  </Dialog>
</template>
