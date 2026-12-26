<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { RouterLink } from "vue-router";
import { hasTests } from "../../../../domain/bilan-days";
import { unitOf } from "../../../../domain/dose-edit";
import type { AlertGroup, Fix } from "../../../../domain/plan-alerts";
import { dropNote, sameItem } from "../../../../domain/plan-choices";
import { minutesText } from "../../../../domain/dose-view";
import {
  butOf,
  doseText,
  itemRises,
  mainStep,
  planName,
  SORTE_LABEL,
  sorteOf,
  testsOf,
  weekMinutes,
  type PlanContext,
} from "../../../../domain/plan-grid";
import { renderNote } from "../../../../domain/note-parts";
import { resolveSchedule } from "../../../../domain/programme";
import { phaseRole } from "../../../../domain/rules";
import type { Day, DayItem, Step } from "../../../../domain/schema";
import { principalItem } from "../../../../domain/week";
import { fixWeek, saysMore, testName, useAlertAnswers, type Pane } from "../../plan-page";
import { postureUrl } from "../../preview";
import { capital, DAY_NAME } from "../../programme";
import { useProgrammeDrafts } from "../../programme-drafts";
import { useStudioStore } from "../../store";
import { weeksText } from "../../usage";
import NoteBlocks from "../moi/NoteBlocks.vue";
import AlertCard from "./AlertCard.vue";
import ChangeSeance from "./ChangeSeance.vue";
import StepWeeks from "./StepWeeks.vue";

/** Un jour d'une semaine : ce qu'on y fait, de quoi le changer, semaine par semaine. */
const props = defineProps<{
  context: PlanContext;
  alerts: AlertGroup[];
  week: number;
  day: Day;
}>();
const emit = defineEmits<{ open: [pane: NonNullable<Pane>] }>();
const store = useStudioStore();
const drafts = useProgrammeDrafts();
const answers = useAlertAnswers(() => props.context);

const weeks = computed(() => resolveSchedule(props.context.programme, props.context.seances).weeks);
const now = computed(() => weeks.value[props.week - 1]);
const plan = computed(() => now.value?.days[props.day]);
const items = computed(() => plan.value?.items ?? []);

// Gardé d'une semaine à l'autre : on suit une séance, pas une place dans la liste.
const chosen = ref<DayItem | null>(null);
const item = computed(
  () =>
    items.value.find((i) => chosen.value && sameItem(i, chosen.value)) ??
    principalItem({ items: items.value }) ??
    items.value[0] ??
    null,
);
const seance = computed(() => {
  const i = item.value;
  return i && "seance" in i ? props.context.seances.find((s) => s.slug === i.seance) : undefined;
});
function titleOf(i: DayItem): string {
  if (!("seance" in i)) return i.label;
  const s = props.context.seances.find((x) => x.slug === i.seance);
  return s ? planName(s) : i.seance;
}
const about = computed(() => {
  const i = item.value;
  if (!i) return "";
  const s = seance.value;
  const tested = s && !main.value && testsOf(s, props.day) > 0;
  const sorte = tested ? null : sorteOf(i, props.context);
  const minutes =
    "activity" in i
      ? i.minutes && minutesText(i.minutes)
      : s && now.value && `${weekMinutes(s, now.value, props.day)} min`;
  return [tested && "Tests", sorte && SORTE_LABEL[sorte], minutes].filter(Boolean).join(" · ");
});

const but = computed(() => item.value && butOf(item.value, props.context));
/** Le texte du jour, sauf s'il ne fait que redire le titre et la durée. */
const note = computed(() => {
  const text = plan.value?.note;
  const shown = [...items.value.map(titleOf), about.value].join(" ");
  return text && saysMore(text, shown) ? text : null;
});

const main = computed(() => seance.value && mainStep(seance.value, props.context, props.day)?.step);
const rising = computed(
  () => !!item.value && itemRises(item.value, { week: props.week, day: props.day }, props.context),
);

/** Les étapes du jour ; l'échauffement et le retour au calme sont seulement comptés. */
const steps = computed(() => {
  const all = (seance.value?.phases ?? []).map((ph) => ({
    body: phaseRole(ph.title) === "body",
    rounds: !!ph.rounds,
    steps: ph.steps.filter(
      (st) => st.status !== "paused" && (!st.days || st.days.includes(props.day)),
    ),
  }));
  const body = all.filter((ph) => ph.body && ph.steps.length);
  const shown = body.length ? body : all;
  const doses = (seance.value && now.value?.doses[seance.value.slug]) ?? {};
  const rows = shown.flatMap((ph) =>
    ph.steps.map((st: Step) => {
      const dose = doses[st.id] ?? st.dose;
      const exercise = props.context.exercises.find((e) => e.slug === st.slug);
      const caution = st.status === "caution";
      const counted = !!dose && (unitOf(dose) !== null || dose.sets !== undefined);
      return {
        id: st.id,
        label: st.label,
        detail: st.detail,
        caution,
        test: st.repere !== undefined,
        text: doseText(dose),
        image: exercise && postureUrl(store.state?.errors ?? [], exercise),
        open: !caution && st.repere === undefined && (counted || ph.rounds),
      };
    }),
  );
  const count = (list: typeof all) => list.reduce((n, ph) => n + ph.steps.length, 0);
  return { rows, around: count(all) - count(shown), images: rows.some((r) => r.image) };
});

const opened = ref<{ seance: string; step: string | null } | null>(null);
const openStep = computed(() => {
  const own = opened.value?.seance === seance.value?.slug ? opened.value : null;
  return own ? own.step : (main.value ?? null);
});
function toggle(step: string): void {
  if (!seance.value) return;
  opened.value = {
    seance: seance.value.slug,
    step: openStep.value === step ? null : step,
  };
}

const tests = computed(() =>
  (props.context.programme.tests ?? [])
    .filter((t) => t.week === props.week && t.day === props.day)
    .map((t) => testName(store.state?.studio.reperes ?? [], t.repere)),
);
const restWeeks = computed(() => {
  const free = weeks.value.filter((w) => !w.days[props.day]?.items.length).map((w) => w.week);
  return capital(weeksText(free.length ? free : [props.week]));
});

const here = computed(() =>
  props.alerts
    .filter((g) => g.cells.some((c) => c.week === props.week && c.day === props.day))
    .map((g) => ({
      group: g,
      fixes: g.fixes.filter((f) => fixWeek(f) === props.week),
      rising: rising.value && g.keys.some((k) => k.startsWith("hausse:")),
    })),
);
const notice = computed(() => rising.value && !here.value.some((a) => a.rising));
const noticeInRow = computed(
  () => notice.value && steps.value.rows.some((r) => r.id === main.value),
);

const root = ref<HTMLElement | null>(null);
/** Le bouton touché vient de disparaître : le clavier reste dans le volet. */
const refocus = () =>
  void nextTick(() => {
    if (root.value && !root.value.contains(document.activeElement))
      root.value.querySelector<HTMLElement>("[data-focus]")?.focus({ preventScroll: true });
  });
function fix(f: Fix): void {
  answers.fix(f);
  refocus();
}
function meant(keys: string[]): void {
  answers.meant(keys);
  refocus();
}
function forget(): void {
  drafts.editPlan((w) => dropNote(w, props.day, props.week), { toast: "Texte retiré" });
  refocus();
}

// Une autre case touchée referme le choix : il parlait de l'ancienne.
const cell = computed(() => `${props.week}/${props.day}`);
const changing = ref<string | null>(null);
function changed(next: DayItem | null): void {
  chosen.value = next;
  changing.value = null;
  refocus();
}
</script>

<template>
  <div ref="root">
    <ChangeSeance
      v-if="changing === cell"
      :context="context"
      :week="week"
      :day="day"
      :old="item"
      @done="changed"
    />
    <template v-else>
      <template v-if="item">
        <h3 class="mt-2 text-2xl leading-tight font-bold">{{ titleOf(item) }}</h3>
        <p class="mt-1">{{ about }}</p>
        <p v-if="but" class="mt-1 text-muted-foreground" data-testid="day-goal">{{ but }}</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="action" data-focus @click="changing = cell">
            Changer la séance
          </button>
          <RouterLink v-if="seance" :to="`/studio/seances/${seance.slug}`" class="action"
            >Voir la séance ›</RouterLink
          >
        </div>
        <div v-if="items.length > 1" class="mt-4 flex flex-wrap gap-2">
          <button
            v-for="i in items"
            :key="JSON.stringify(i)"
            type="button"
            class="chip"
            :aria-pressed="sameItem(i, item)"
            @click="chosen = i"
          >
            {{ titleOf(i) }}
          </button>
        </div>
      </template>
      <template v-else>
        <h3 class="mt-2 text-2xl leading-tight font-bold">Repos</h3>
        <p class="mt-1">{{ restWeeks }} : rien de prévu le {{ DAY_NAME[day] }}.</p>
        <button type="button" class="action mt-4" data-focus @click="changing = cell">
          Mettre une séance
        </button>
      </template>

      <div v-if="note" class="mt-4">
        <NoteBlocks :blocks="renderNote(note)" data-testid="day-note" />
        <button type="button" class="link" @click="forget">Retirer ce texte</button>
      </div>

      <AlertCard
        v-for="a in here"
        :key="a.group.keys[0]"
        :alert="a.group"
        :fixes="a.fixes"
        :rising="a.rising"
        @fix="fix"
        @meant="meant"
      />
      <p v-if="notice && !noticeInRow" class="mt-4">
        <b>↗ Plus que les semaines d'avant.</b> Seulement après deux fois réussies, sans douleur.
        Sinon, refaire comme avant.
      </p>

      <template v-if="item && 'activity' in item">
        <h3 class="mt-6 mb-2 font-semibold">Combien de temps</h3>
        <StepWeeks
          :context="context"
          :week="week"
          :day="day"
          :item="item"
          @open="emit('open', { kind: 'jour', ...$event })"
        />
      </template>
      <template v-else-if="item && seance">
        <h3 class="mt-6 mb-2 font-semibold">
          {{ hasTests(seance) ? "Les tests" : "Les exercices" }}
        </h3>
        <div v-for="r in steps.rows" :key="r.id" class="step" :data-step="r.id">
          <component
            :is="r.open ? 'button' : 'div'"
            class="line"
            v-bind="r.open ? { type: 'button', 'aria-expanded': openStep === r.id } : {}"
            @click="r.open && toggle(r.id)"
          >
            <span v-if="steps.images" class="image" :class="{ plate: r.image }"
              ><img v-if="r.image" :src="r.image" alt=""
            /></span>
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{{ r.label }}</span>
              <span v-if="r.caution" class="block text-sm text-status-warning"
                >Prudence<template v-if="r.detail"> : {{ r.detail }}</template></span
              >
              <span
                v-else-if="!r.open && !r.test && r.detail"
                class="block text-sm text-muted-foreground"
                >{{ r.detail }}</span
              >
            </span>
            <span :class="{ 'text-muted-foreground': r.test }">{{ r.test ? "Test" : r.text }}</span>
          </component>
          <p v-if="noticeInRow && r.id === main" class="pb-3">
            <b>↗ Plus que les semaines d'avant.</b> Seulement après deux fois réussies, sans
            douleur. Sinon, refaire comme avant.
          </p>
          <StepWeeks
            v-if="r.open && openStep === r.id"
            :context="context"
            :week="week"
            :day="day"
            :item="item"
            :step="r.id"
            @open="emit('open', { kind: 'jour', ...$event })"
          />
        </div>
        <p v-if="steps.around" class="mt-3 text-sm text-muted-foreground">
          Avec {{ steps.around }} exercice{{ steps.around > 1 ? "s" : "" }} d'échauffement et de
          retour au calme.
        </p>
      </template>

      <template v-if="tests.length">
        <h3 class="mt-6 font-semibold">Test ce jour-là</h3>
        <p>{{ tests.join(", ") }}</p>
      </template>
    </template>
  </div>
</template>

<style scoped>
.action,
.chip {
  display: inline-flex;
  min-height: 2.5rem;
  align-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  padding-inline: 1rem;
}
.action {
  font-weight: 600;
}
.chip[aria-pressed="true"] {
  border-color: var(--foreground);
  background: var(--foreground);
  color: var(--background);
}
.link {
  min-height: 2.25rem;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.step {
  border-top: 1px solid var(--border);
}
.line {
  display: flex;
  width: 100%;
  min-height: 5rem;
  align-items: center;
  gap: 0.9rem;
  padding-block: 0.25rem;
  text-align: left;
}
.image {
  display: grid;
  grid-template: 100% / 100%;
  width: 5.5rem;
  height: 4.5rem;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: 0.6rem;
}
.image img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>
