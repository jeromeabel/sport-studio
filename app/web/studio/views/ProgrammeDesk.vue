<script setup lang="ts">
import { ChevronDown } from "@lucide/vue";
import { computed, nextTick, ref, watch } from "vue";
import CarryDialog from "../components/CarryDialog.vue";
import InvalidNote from "../components/InvalidNote.vue";
import WeekCoverage from "../components/WeekCoverage.vue";
import DoseChanges from "../components/programme/DoseChanges.vue";
import Duration from "../components/programme/Duration.vue";
import Exceptions from "../components/programme/Exceptions.vue";
import GoalsLine from "../components/programme/GoalsLine.vue";
import ProgrammeHeader from "../components/programme/ProgrammeHeader.vue";
import ProgrammeRules from "../components/programme/ProgrammeRules.vue";
import ProgrammeTests from "../components/programme/ProgrammeTests.vue";
import WeekCalendar from "../components/programme/WeekCalendar.vue";
import { blockWeeks, formProgramme, programmePath } from "../programme";
import { draftForm, useProgrammeDrafts } from "../programme-drafts";
import { programmeIssues } from "../programme-view";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";

/** Un programme au centre : durée, semaine type, ce qui en diffère, puis le reste. */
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
/** Bloc de la semaine montrée, pour le relevé des muscles. */
const block = computed(() => {
  const week = drafts.week;
  if (week === null || !programme.value) return undefined;
  const i = blockWeeks(programme.value.blocks).findIndex((b) => week >= b.first && week <= b.last);
  return i < 0 ? undefined : i;
});
const planned = computed(() => programme.value?.blocks.some((b) => Object.keys(b.days).length > 0));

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
const fold =
  "flex min-h-11 cursor-pointer items-center gap-2 px-1 text-base font-bold marker:content-none";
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
        <div v-if="!suite" class="flex flex-col gap-2 px-1">
          <label class="flex flex-col gap-2">
            <span class="text-base font-bold">Objectif</span>
            <textarea
              :value="entry.draft.goal"
              rows="1"
              :class="area"
              class="field-sizing-content resize-none"
              data-field="goal"
              @input="drafts.edit((d) => ({ ...d, goal: value($event) }), { merge: 'goal' })"
            />
          </label>
          <GoalsLine />
        </div>
        <Duration :entry />
        <WeekCalendar :entry />
        <details v-if="planned" open class="group" data-testid="coverage">
          <summary :class="fold">
            <span class="flex-1">Ce que la semaine travaille</span>
            <ChevronDown class="size-5 shrink-0 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <WeekCoverage
            :programme
            :seances="studio.seances"
            :exercises="studio.exercises"
            :today
            :block
          />
        </details>
        <Exceptions :entry @show="show" />
        <details :key="`doses:${entry.slug}`" class="group" data-testid="doses">
          <summary :class="fold">
            <span class="flex-1"
              >Doses qui changent
              <span class="text-sm font-normal text-muted-foreground"
                >· {{ entry.draft.plan.changes.length || "aucune" }}</span
              ></span
            >
            <ChevronDown class="size-5 shrink-0 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <DoseChanges :entry />
        </details>
        <section v-if="!suite" aria-label="Règles" class="px-1">
          <h2 class="mb-2 text-base font-bold">Règles</h2>
          <ProgrammeRules :key="entry.slug" :entry />
        </section>
        <section aria-label="Tests" class="px-1">
          <h2 class="mb-2 text-base font-bold">Tests</h2>
          <ProgrammeTests :entry />
        </section>
        <label v-if="!drafts.idea" class="flex flex-col gap-2 px-1">
          <span class="text-base font-bold">Notes</span>
          <textarea
            :value="entry.draft.body"
            rows="5"
            :class="area"
            data-field="body"
            @input="drafts.edit((d) => ({ ...d, body: value($event) }), { merge: 'body' })"
          />
        </label>
        <section
          v-if="entry.base !== null && !drafts.idea"
          aria-label="Fin du programme"
          class="px-1"
        >
          <h2 class="mb-2 text-base font-bold">Fin du programme</h2>
          <CarryDialog
            :key="entry.slug"
            :slug="entry.slug"
            :blocked="drafts.isDirty(entry.slug) ? 'Enregistre d\'abord le programme.' : null"
          />
        </section>
      </div>
    </template>
    <div v-else-if="store.state" class="overflow-y-auto p-6">
      <InvalidNote v-if="invalid" :note="invalid" :root="store.state.root" />
      <p v-else-if="slug" role="alert">Aucun programme « {{ slug }} ».</p>
      <p v-else>Aucun programme en cours. Choisis-en un à gauche, ou crée-en un nouveau.</p>
    </div>
    <p v-else class="p-6 text-muted-foreground">{{ store.error ? "" : "Chargement…" }}</p>
  </div>
</template>
