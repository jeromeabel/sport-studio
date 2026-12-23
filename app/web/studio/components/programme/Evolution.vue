<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { Pencil, X } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import type { Dose } from "../../../../domain/schema";
import {
  clearException,
  removeDoseFrom,
  setDoseFrom,
  type DoseChange,
} from "../../../../domain/week-type";
import { changeTargets, weekRange, addDays } from "../../programme";
import { useProgrammeDrafts, type ProgrammeEntry } from "../../programme-drafts";
import { doseKey, evolutionRows, resolvedWeeks } from "../../programme-view";
import { useStudioToday } from "../../useStudioToday";
import DoseFields from "../DoseFields.vue";
import { MENU, MENU_FIELD, MENU_LABEL } from "../desk/ui";

/** Une ligne par semaine : seulement ce qui y change. Toucher la ligne montre la semaine au-dessus. */
const props = defineProps<{ entry: ProgrammeEntry }>();
const emit = defineEmits<{ show: [week: number] }>();
const drafts = useProgrammeDrafts();
const today = useStudioToday();
const root = ref<HTMLElement | null>(null);

const studio = computed(() => drafts.studio!);
const plan = computed(() => props.entry.draft.plan);
const start = computed(() => props.entry.draft.start);
const rows = computed(() => evolutionRows(plan.value, start.value, studio.value, today.value));
const locked = (week: number): boolean => week < drafts.firstWeek;

const open = ref(false);
const what = ref<"day" | "dose">("day");
function show(week: number): void {
  open.value = false;
  emit("show", week);
}
const weeks = computed(() => rows.value.filter((r) => !locked(r.week)));

const editing = ref<string | null>(null);
const used = computed(
  () =>
    new Set(
      [...Object.values(plan.value.type), ...plan.value.exceptions.map((e) => e.plan)]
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
/** La semaine 1 montre les doses des séances : rien ne s'y fixe. */
const doseWeeks = computed(() => weeks.value.map((r) => r.week).filter((w) => w > 1));
const chosenWeek = computed(() =>
  doseWeeks.value.includes(week.value) ? week.value : doseWeeks.value[0],
);
function add(): void {
  if (!chosen.value || !chosenStep.value || !chosenWeek.value) return;
  const t = { week: chosenWeek.value, seance: chosen.value.slug, step: chosenStep.value.id };
  const resolved = resolvedWeeks(plan.value, start.value, studio.value);
  const dose = resolved[t.week - 1]?.doses[t.seance]?.[t.step];
  if (!dose) return;
  if (!plan.value.changes.some((c) => doseKey(c) === doseKey(t))) {
    drafts.editPlan((w) => setDoseFrom(w, t, dose));
  }
  editing.value = doseKey(t);
  open.value = false;
  void nextTick(() =>
    root.value
      ?.querySelector(`[data-change="${CSS.escape(doseKey(t))}"]`)
      ?.scrollIntoView?.({ block: "nearest" }),
  );
}
const setDose = (c: DoseChange, dose: Dose | undefined): void => {
  if (!dose) return;
  const t = { week: c.week, seance: c.seance, step: c.step };
  drafts.editPlan((w) => setDoseFrom(w, t, dose), { merge: `dose:${doseKey(t)}` });
};
const value = (e: Event): string => (e.target as HTMLSelectElement).value;
const icon = "hover-tint grid size-9 shrink-0 place-items-center rounded-lg";
const tab =
  "h-10 flex-1 rounded-full border border-border text-sm font-semibold aria-pressed:bg-select aria-pressed:text-select-foreground";
</script>

<template>
  <section ref="root" aria-label="Évolution" data-testid="exceptions">
    <div class="flex min-h-11 items-center gap-3 px-1">
      <h2 class="min-w-0 flex-1 text-base font-bold">Évolution</h2>
      <PopoverRoot v-model:open="open">
        <PopoverTrigger
          class="hover-tint h-10 shrink-0 rounded-xl border border-border-strong px-3 text-sm font-semibold"
          data-testid="pick-week"
          >Ajouter un changement</PopoverTrigger
        >
        <PopoverPortal>
          <PopoverContent
            align="end"
            :side-offset="4"
            :class="MENU"
            aria-label="Ajouter un changement"
          >
            <div class="flex gap-1.5 p-1" role="group" aria-label="Que changer ?">
              <button
                type="button"
                :class="tab"
                :aria-pressed="what === 'day'"
                data-what="day"
                @click="what = 'day'"
              >
                Un jour
              </button>
              <button
                type="button"
                :class="tab"
                :aria-pressed="what === 'dose'"
                data-what="dose"
                @click="what = 'dose'"
              >
                Une dose
              </button>
            </div>
            <template v-if="what === 'day'">
              <p class="px-1 pt-2 pb-1 text-sm text-muted-foreground">
                Choisis la semaine, puis le jour à changer.
              </p>
              <button
                v-for="r in weeks"
                :key="r.week"
                type="button"
                class="hover-tint flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-left font-semibold"
                :data-week="r.week"
                @click="show(r.week)"
              >
                <span class="flex-1">Semaine {{ r.week }}</span>
                <span class="text-sm font-normal text-muted-foreground">{{ r.dates }}</span>
              </button>
            </template>
            <p v-else-if="doseWeeks.length === 0" class="px-1 py-2 text-sm">
              Il faut au moins deux semaines pour faire changer une dose.
            </p>
            <p v-else-if="targets.length === 0" class="px-1 py-2 text-sm">
              Pose d'abord une séance dans la semaine type.
            </p>
            <form v-else @submit.prevent="add">
              <label :class="MENU_LABEL">
                Séance
                <select
                  :value="chosen?.slug"
                  :class="MENU_FIELD"
                  data-field="seance"
                  @change="seance = value($event)"
                >
                  <option v-for="t in targets" :key="t.slug" :value="t.slug">{{ t.title }}</option>
                </select>
              </label>
              <label :class="MENU_LABEL">
                Exercice
                <select
                  :value="chosenStep?.id"
                  :class="MENU_FIELD"
                  data-field="step"
                  @change="step = value($event)"
                >
                  <option v-for="s in chosen?.steps" :key="s.id" :value="s.id">
                    {{ s.label }}
                  </option>
                </select>
              </label>
              <label :class="MENU_LABEL">
                Dès la semaine
                <select
                  :value="chosenWeek"
                  :class="MENU_FIELD"
                  data-field="week"
                  @change="week = Number(value($event))"
                >
                  <option v-for="n in doseWeeks" :key="n" :value="n">
                    {{ n }} · {{ weekRange(addDays(start, (n - 1) * 7)) }}
                  </option>
                </select>
              </label>
              <Button
                type="submit"
                variant="outline"
                size="lg"
                class="mt-1 w-full"
                data-testid="dose-add"
                >Changer cette dose</Button
              >
            </form>
          </PopoverContent>
        </PopoverPortal>
      </PopoverRoot>
    </div>
    <ol class="divide-y divide-border border-y border-border">
      <!-- Toute la ligne se touche ; le bouton de la semaine sert au clavier, son clic remonte. -->
      <li
        v-for="r in rows"
        :key="r.week"
        class="hover-tint grid cursor-pointer grid-cols-[9.5rem_1fr] gap-x-3 px-1"
        :class="drafts.week === r.week && 'bg-surface-2'"
        :data-evolution="r.week"
        @click="show(r.week)"
      >
        <button
          type="button"
          class="flex min-h-11 flex-col justify-center self-start rounded-lg py-1 text-left"
          :aria-pressed="drafts.week === r.week"
          :aria-label="`Voir la semaine ${r.week}, ${r.dates}${r.now ? ', cette semaine' : ''}`"
          data-testid="evolution-week"
        >
          <span class="text-sm font-semibold">Semaine {{ r.week }}</span>
          <span class="text-[13px] leading-4 text-muted-foreground">{{ r.dates }}</span>
          <span v-if="r.now" class="text-[13px] leading-4 font-semibold">Cette semaine</span>
        </button>
        <p v-if="r.same" class="flex min-h-11 items-center text-sm text-muted-foreground">
          {{ r.same }}
        </p>
        <ul v-else class="min-w-0 py-1">
          <li
            v-for="d in r.days"
            :key="d.day"
            class="flex min-h-9 items-center gap-2"
            data-testid="exception"
          >
            <p class="min-w-0 flex-1 text-sm">
              <span class="font-semibold">{{ d.name }} : {{ d.text }}</span>
              <span v-if="d.instead" class="text-muted-foreground">
                au lieu de {{ d.instead }}</span
              >
              <span
                v-if="d.note"
                class="line-clamp-2 max-w-[75ch] text-muted-foreground"
                :title="d.note"
                >{{ d.note }}</span
              >
            </p>
            <button
              v-if="!locked(r.week)"
              type="button"
              :class="icon"
              :aria-label="`Revenir à la semaine type : ${d.name}, semaine ${r.week}`"
              title="Revenir à la semaine type"
              data-testid="exception-remove"
              @click.stop="
                drafts.editPlan((w) => clearException(w, r.week, d.day), {
                  toast: 'Revenu à la semaine type.',
                })
              "
            >
              <X class="size-4" aria-hidden="true" />
            </button>
          </li>
          <li v-for="d in r.doses" :key="d.key" :data-change="d.key">
            <div class="flex min-h-9 items-center gap-2">
              <p class="min-w-0 flex-1 text-sm">
                <span class="font-semibold"
                  >{{ d.label }} : <template v-if="d.before">{{ d.before }} → </template
                  >{{ d.after }}</span
                >
                <span class="text-muted-foreground"> · {{ d.seance }}</span>
              </p>
              <template v-if="!locked(r.week)">
                <button
                  type="button"
                  :class="icon"
                  :aria-label="`Modifier la dose : ${d.label}, semaine ${r.week}`"
                  :aria-expanded="editing === d.key"
                  title="Modifier la dose"
                  data-testid="dose-edit"
                  @click.stop="editing = editing === d.key ? null : d.key"
                >
                  <Pencil class="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  :class="icon"
                  :aria-label="`Retirer la dose : ${d.label}, semaine ${r.week}`"
                  title="Retirer ce changement"
                  data-testid="dose-remove"
                  @click.stop="
                    drafts.editPlan((w) => removeDoseFrom(w, d.change), { toast: 'Dose retirée.' })
                  "
                >
                  <X class="size-4" aria-hidden="true" />
                </button>
              </template>
            </div>
            <DoseFields
              v-if="editing === d.key"
              class="cursor-default py-2"
              :model-value="d.change.dose"
              @click.stop
              @update:model-value="setDose(d.change, $event)"
            />
          </li>
          <li
            v-for="t in r.tests"
            :key="`${t.name}:${t.label}`"
            class="flex min-h-7 items-center text-sm"
          >
            Test {{ t.name }} : {{ t.label }}
          </li>
        </ul>
      </li>
    </ol>
  </section>
</template>
