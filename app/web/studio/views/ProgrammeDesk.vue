<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import CarryDialog from "../components/CarryDialog.vue";
import InvalidNote from "../components/InvalidNote.vue";
import WeekCoverage from "../components/WeekCoverage.vue";
import Evolution from "../components/programme/Evolution.vue";
import Fold from "../components/programme/Fold.vue";
import GoalsLine from "../components/programme/GoalsLine.vue";
import ProgrammeHeader from "../components/programme/ProgrammeHeader.vue";
import ProgrammeRules from "../components/programme/ProgrammeRules.vue";
import ProgrammeTests from "../components/programme/ProgrammeTests.vue";
import WeekCalendar from "../components/programme/WeekCalendar.vue";
import { plainNote } from "../../../domain/note-parts";
import { formProgramme, programmePath } from "../programme";
import { draftForm, useProgrammeDrafts } from "../programme-drafts";
import { coverageLine, programmeIssues } from "../programme-view";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";

/** Un programme au centre : semaine type, évolution, puis le reste, replié et compté. */
const props = defineProps<{ slug: string | null }>();
const store = useStudioStore();
const drafts = useProgrammeDrafts();
const today = useStudioToday();
const scroller = ref<HTMLElement | null>(null);

watch(
  [() => props.slug, () => store.state],
  ([slug], [before]) => {
    drafts.open(slug);
    if (slug !== before && scroller.value) scroller.value.scrollTop = 0;
  },
  { immediate: true },
);

const entry = computed(() => drafts.entry);
const studio = computed(() => drafts.studio);
/** Suite d'un programme : son nom, son objectif et ses règles ne bougent pas. */
const suite = computed(() => drafts.idea?.suite ?? false);
const invalid = computed(() =>
  props.slug ? store.state?.invalid.find((n) => n.path === programmePath(props.slug!)) : undefined,
);
const issues = computed(() =>
  entry.value && studio.value ? programmeIssues(entry.value.draft, studio.value) : [],
);
const programme = computed(() =>
  entry.value ? formProgramme(draftForm(entry.value.draft), entry.value.slug) : null,
);
const planned = computed(() => programme.value?.blocks.some((b) => Object.keys(b.days).length > 0));

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n > 1 ? many : one}`;
/** Ce que chaque partie repliée contient, dit sur sa ligne. */
const lines = computed(() => {
  const d = entry.value!.draft;
  const rules = draftForm(d).rules.length;
  const keys = d.cles?.length ?? 0;
  const tests = d.plan.tests.length;
  return {
    goal: [d.goal.trim() || "aucun objectif", rules ? count(rules, "règle") : "aucune règle"].join(
      " · ",
    ),
    coverage: coverageLine(programme.value!, studio.value!, today.value, drafts.week),
    tests:
      [
        keys ? count(keys, "test clé", "tests clés") : "",
        tests ? count(tests, "test prévu", "tests prévus") : "",
      ]
        .filter(Boolean)
        .join(" · ") || "aucun",
    notes: plainNote(d.body).trim() || "aucune",
  };
});

function show(week: number): void {
  drafts.week = week;
  void nextTick(() =>
    scroller.value
      ?.querySelector('[data-testid="week-calendar"]')
      ?.scrollIntoView?.({ block: "nearest" }),
  );
}
const value = (e: Event): string => (e.target as HTMLTextAreaElement).value;
const area =
  "w-full rounded-xl border border-border-strong bg-background p-3 text-base text-foreground";
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <template v-if="entry && studio && programme">
      <ProgrammeHeader :entry :issues />
      <div
        ref="scroller"
        class="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-3 pt-4 pb-24 [scrollbar-gutter:stable]"
        data-testid="desk-scroll"
        @keydown.esc="drafts.held = null"
      >
        <p v-if="suite && drafts.idea!.fromWeek > 1" class="px-1" data-testid="suite-note">
          {{
            drafts.idea!.fromWeek > 2
              ? `Les semaines 1 à ${drafts.idea!.fromWeek - 1}, déjà commencées, ne bougent pas.`
              : "La semaine 1, déjà commencée, ne bouge pas."
          }}
        </p>
        <WeekCalendar :entry />
        <Evolution :key="entry.slug" :entry @show="show" />
        <div class="border-b border-border">
          <Fold
            v-if="!suite"
            title="Objectif et règles"
            :summary="lines.goal"
            data-testid="goal-rules"
          >
            <label class="flex flex-col gap-2">
              <span class="text-sm text-muted-foreground">Objectif</span>
              <textarea
                :value="entry.draft.goal"
                rows="1"
                :class="area"
                class="field-sizing-content resize-none"
                data-field="goal"
                @input="drafts.edit((d) => ({ ...d, goal: value($event) }), { merge: 'goal' })"
              />
            </label>
            <GoalsLine class="mt-2" />
            <h3 class="mt-4 mb-2 text-sm text-muted-foreground">Règles</h3>
            <ProgrammeRules :key="entry.slug" :entry />
          </Fold>
          <Fold
            v-if="planned"
            title="Ce que la semaine travaille"
            :summary="lines.coverage"
            data-testid="coverage"
          >
            <WeekCoverage
              :programme
              :seances="studio.seances"
              :exercises="studio.exercises"
              :today
              :week="drafts.week ?? undefined"
            />
          </Fold>
          <Fold title="Tests" :summary="lines.tests" data-testid="tests">
            <ProgrammeTests :entry />
          </Fold>
          <Fold v-if="!drafts.idea" title="Notes" :summary="lines.notes" data-testid="notes">
            <textarea
              :value="entry.draft.body"
              rows="5"
              :class="area"
              aria-label="Notes"
              data-field="body"
              @input="drafts.edit((d) => ({ ...d, body: value($event) }), { merge: 'body' })"
            />
          </Fold>
          <Fold
            v-if="entry.base !== null && !drafts.idea"
            title="Fin du programme"
            summary="garder les doses atteintes dans les séances"
            data-testid="ending"
          >
            <CarryDialog
              :key="entry.slug"
              :slug="entry.slug"
              :blocked="drafts.isDirty(entry.slug) ? 'Enregistre d\'abord le programme.' : null"
            />
          </Fold>
        </div>
      </div>
    </template>
    <div v-else-if="store.state" class="overflow-y-auto p-6">
      <InvalidNote v-if="invalid" :note="invalid" :root="store.state.root" />
      <p v-else-if="slug" role="alert">Ce programme n'existe pas.</p>
      <p v-else>Aucun programme en cours. Choisis-en un à gauche, ou crée-en un nouveau.</p>
    </div>
    <p v-else class="p-6 text-muted-foreground">{{ store.error ? "" : "Chargement…" }}</p>
  </div>
</template>
