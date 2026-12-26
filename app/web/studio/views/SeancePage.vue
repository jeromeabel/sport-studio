<script setup lang="ts">
import { computed, nextTick, onMounted, toRaw, watch } from "vue";
import { useEventListener } from "@vueuse/core";
import { RouterLink } from "vue-router";
import { hasTests } from "../../../domain/bilan-days";
import { estimateMinutes } from "../../../domain/minutes";
import { planName, SORTE_LABEL, sorteOf, type PlanContext } from "../../../domain/plan-grid";
import { deskStep, insertStep, replaceStep } from "../../../domain/replace-step";
import type { Exercise } from "../../../domain/schema";
import { allStepIds, removeStep } from "../../../domain/seance-edit";
import { seanceList, weekShown } from "../../../domain/seance-list";
import { bodyPhase, seancePhases } from "../../../domain/seance-view";
import type { Limits } from "../../../domain/step-choices";
import { seanceIcon } from "../../lib/seance-icons";
import InfoBubble from "../components/plan/InfoBubble.vue";
import InvalidNote from "../components/InvalidNote.vue";
import AddPane from "../components/seance/AddPane.vue";
import SeancePane from "../components/seance/SeancePane.vue";
import StepPane from "../components/seance/StepPane.vue";
import { useDesk } from "../desk";
import { itemImage } from "../item-image";
import { waitingFor } from "../list-context";
import { namedGoals, useMoi } from "../moi";
import { postureUrl } from "../preview";
import { addDays, currentWeek, shortDayMonth } from "../programme";
import { seancePath } from "../seance";
import { useSeanceDrafts } from "../seance-drafts";
import { useSeancePage } from "../seance-page";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";

/** Une séance : on lit la liste, on touche un exercice, chaque geste s'écrit. */
const props = defineProps<{ slug: string }>();
const store = useStudioStore();
const drafts = useSeanceDrafts();
const desk = useDesk();
const moi = useMoi();
const today = useStudioToday();
const { seance, context, pane, open, close } = useSeancePage(() => props.slug);
onMounted(() => void moi.load("objectifs"));

const entry = computed(() => drafts.get(props.slug));
const status = computed(() => (entry.value ? drafts.status(props.slug) : "saved"));
const invalid = computed(() => store.state?.invalid.find((n) => n.path === seancePath(props.slug)));

const programme = computed(() => context.value?.programme ?? null);
const current = computed(() => programme.value && currentWeek(programme.value, today.value));
const week = computed(() => context.value && weekShown(context.value, props.slug, current.value));
const bilan = computed(() => !!seance.value && hasTests(seance.value));
const phases = computed(() =>
  context.value && seance.value ? seancePhases(context.value, seance.value, week.value) : [],
);
const sorte = computed(
  () =>
    context.value && !bilan.value && sorteOf({ seance: props.slug }, context.value as PlanContext),
);
/** Même durée que sur sa tuile, celle du plan. */
const minutes = computed(() => {
  const c = context.value;
  if (!c || !seance.value) return "";
  const tile = seanceList(c).inPlan.find((e) => e.slug === props.slug);
  return tile?.minutes ?? `${estimateMinutes(seance.value)} min`;
});
const cover = computed(
  () => context.value && itemImage({ seance: props.slug }, context.value, store.state?.errors),
);
const but = computed(() => {
  const text = seance.value?.plan?.but?.trim();
  return text && (/[.!?…]$/.test(text) ? text : `${text}.`);
});
const goals = computed(() =>
  bilan.value
    ? []
    : namedGoals(
        (programme.value?.objectifs ?? []).filter((o) => o.cibles.includes(props.slug)),
        moi.objectifs?.rows ?? null,
      ).slice(0, 3),
);
/** « Pourquoi cette semaine » : d'où viennent les chiffres de la liste. */
const why = computed(() => {
  const p = programme.value;
  if (!p || week.value === null || bilan.value) return null;
  const date = shortDayMonth(addDays(p.start, (week.value - 1) * 7));
  const starts = week.value > 1 && week.value > (current.value ?? 0);
  return `Les chiffres sont ceux de la semaine du ${date}${
    starts ? ", où la séance commence" : ""
  }. Les autres semaines se règlent dans Plan.`;
});

const imageOf = (e: Exercise | null) => e && postureUrl(store.state?.errors ?? [], e);
const selected = computed(() => (pane.value?.kind === "step" ? pane.value.id : null));
const chosen = computed(() => {
  for (const p of phases.value) {
    const step = p.steps.find((s) => s.id === selected.value);
    if (step) return { phase: p.title, name: step.name };
  }
  return null;
});
const limits = computed((): Limits => ({
  available: desk.available,
  waiting: waitingFor(store.state),
  used: new Set(seance.value?.phases.flatMap((p) => p.steps.flatMap((s) => s.slug ?? []))),
}));

function replace(e: Exercise): void {
  const old = chosen.value;
  const id = selected.value;
  const form = entry.value?.draft.form;
  if (!old || !id || !form) return;
  const next = replaceStep(toRaw(form), id, toRaw(e));
  if (!next) return;
  drafts.editForm(props.slug, (f) => ({ ...f, ...next.seance }), {
    toast: `${old.name} → ${e.name}.`,
  });
  open({ kind: "step", id: next.id });
}
function add(e: Exercise): void {
  const at = pane.value?.kind === "add" ? pane.value.phase : -1;
  const form = entry.value?.draft.form;
  const phase = form?.phases[at];
  if (!form || !phase) return;
  const step = deskStep(toRaw(e), allStepIds(form));
  const next = insertStep(toRaw(form), at, phase.steps.length, step);
  if (!next) return;
  drafts.editForm(props.slug, (f) => ({ ...f, ...next }), {
    toast: `${e.name} : ajouté dans « ${phase.title} ».`,
  });
  open({ kind: "step", id: step.id });
}
function remove(): void {
  const id = selected.value;
  const name = chosen.value?.name;
  if (!id) return;
  // Fermer d'abord : l'adresse ne vise jamais une étape partie.
  close();
  drafts.editForm(props.slug, (f) => ({ ...f, ...removeStep(f, id) }), {
    toast: `${name} : retiré.`,
  });
}

/** La rangée ouverte reste sous les yeux, même ajoutée tout en bas. */
watch(selected, async (id) => {
  if (!id) return;
  await nextTick();
  const row = document.querySelector(`[data-step="${CSS.escape(id)}"]`);
  const box = row?.getBoundingClientRect();
  if (box && (box.top < 80 || box.bottom > window.innerHeight))
    row?.scrollIntoView?.({ block: "center" });
});

useEventListener(window, "keydown", (e: KeyboardEvent) => {
  if (e.key !== "Escape" || e.defaultPrevented || !pane.value) return;
  if (document.querySelector("[data-slot=dialog-content], [role=menu]")) return;
  close();
});
</script>

<template>
  <div class="page">
    <template v-if="seance && context">
      <div class="flex items-center gap-4">
        <RouterLink :to="{ name: 'studio-seances' }" class="back">‹ Séances</RouterLink>
        <div
          class="flex h-9 min-w-0 flex-1 items-center gap-x-3 text-sm whitespace-nowrap"
          role="status"
          data-testid="seance-status"
        >
          <template v-if="entry?.conflict">
            <span class="font-semibold">Cette note a changé ailleurs.</span>
            <button type="button" class="link" @click="drafts.reload(slug)">Recharger</button>
            <button type="button" class="link" @click="drafts.keepMine(slug)">
              Garder ma version
            </button>
          </template>
          <template v-else-if="status === 'error'">
            <span class="min-w-0 truncate" :title="entry?.error ?? undefined"
              ><b>Pas enregistré</b> : {{ entry?.error }}</span
            >
            <button type="button" class="link" @click="drafts.save(slug)">Réessayer</button>
          </template>
          <span v-else class="text-muted-foreground">{{
            status === "saving" ? "Enregistrement…" : "Enregistré"
          }}</span>
        </div>
      </div>
      <div class="cols">
        <header>
          <span class="cover" :class="cover ? 'plate' : 'bg-surface-2'"
            ><img v-if="cover" :src="cover" alt=""
          /></span>
          <h1
            class="mt-5 text-[2rem] leading-tight font-bold outline-none"
            tabindex="-1"
            data-seance-title
          >
            {{ planName(seance) }}
          </h1>
          <p class="mt-1 text-muted-foreground">
            <template v-if="bilan">Tests · </template
            ><span v-if="sorte" class="font-bold" :style="{ color: `var(--sorte-${sorte})` }">{{
              SORTE_LABEL[sorte]
            }}</span
            ><template v-if="sorte"> · </template>{{ minutes }}
          </p>
          <p v-if="but" class="mt-3">{{ but }}</p>
          <button
            v-if="!bilan && phases.length"
            type="button"
            class="add mt-5"
            data-testid="add-exercise"
            @click="open({ kind: 'add', phase: bodyPhase(phases) })"
          >
            Ajouter un exercice
          </button>
          <div v-if="goals.length" class="mt-6" data-testid="seance-goals">
            <h2 class="font-semibold text-muted-foreground">Objectifs</h2>
            <ul class="mt-2 flex flex-col items-start gap-2">
              <li v-for="g in goals" :key="g.id" class="max-w-full">
                <RouterLink to="/studio/moi/objectifs" class="goal" :title="g.name">
                  <svg
                    viewBox="0 0 16 16"
                    class="mr-2 size-4 flex-none"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    aria-hidden="true"
                  >
                    <circle cx="8" cy="8" r="6.6" />
                    <circle cx="8" cy="8" r="2.4" />
                  </svg>
                  <span class="truncate">{{ g.name }}</span><span class="flex-none">&nbsp;›</span>
                </RouterLink>
              </li>
            </ul>
          </div>
        </header>
        <div class="min-w-0">
          <div v-if="why" class="mb-6 flex items-center gap-1">
            <p class="font-semibold">Chiffres de la semaine {{ week }}</p>
            <InfoBubble label="Pourquoi cette semaine">{{ why }}</InfoBubble>
          </div>
          <section v-for="(p, i) in phases" :key="i" class="phase">
            <h2 class="phase-title font-semibold text-muted-foreground">
              {{ p.title
              }}<template v-if="p.rounds">
                · {{ p.rounds }} tour{{ p.rounds > 1 ? "s" : "" }}</template
              >
            </h2>
            <p v-if="!p.steps.length" class="py-3 text-muted-foreground">Aucun exercice.</p>
            <ul>
              <li v-for="s in p.steps" :key="s.id" class="row-line">
                <button
                  type="button"
                  class="row"
                  data-testid="step-row"
                  :data-step="s.id"
                  :disabled="s.kind === 'test'"
                  :aria-expanded="s.kind === 'test' ? undefined : selected === s.id"
                  @click="open({ kind: 'step', id: s.id })"
                >
                  <span class="image plate" data-testid="step-image"
                    ><img v-if="imageOf(s.exercise)" :src="imageOf(s.exercise)!" alt="" />
                    <component
                      :is="seanceIcon(s.exercise?.type)"
                      v-else
                      class="size-7 place-self-center text-muted-foreground"
                      aria-hidden="true"
                  /></span>
                  <span class="min-w-0 flex-1">
                    <span class="name block font-bold" data-testid="step-name">{{ s.name }}</span>
                    <span
                      class="mt-0.5 block"
                      :class="{ 'text-muted-foreground': s.kind !== 'step' }"
                      data-testid="step-dose"
                      >{{ s.dose }}</span
                    >
                  </span>
                </button>
              </li>
            </ul>
          </section>
          <RouterLink
            :to="{ name: 'studio-seance-settings', params: { slug } }"
            class="link mt-6 inline-flex items-center text-sm text-muted-foreground"
            >Tous les réglages ›</RouterLink
          >
        </div>
      </div>
      <SeancePane
        v-if="pane"
        :title="pane.kind === 'step' ? (chosen?.name ?? '') : 'Ajouter un exercice'"
        :over="pane.kind === 'step' ? chosen?.phase : undefined"
        @close="close"
      >
        <StepPane
          v-if="pane.kind === 'step'"
          :id="pane.id"
          :key="pane.id"
          :context="context"
          :seance="seance"
          :week="week"
          :limits="limits"
          @replace="replace"
          @remove="remove"
        />
        <AddPane
          v-else
          :context="context"
          :seance="seance"
          :phase="pane.phase"
          :week="week"
          :limits="limits"
          @phase="open({ kind: 'add', phase: $event })"
          @add="add"
        />
      </SeancePane>
    </template>
    <InvalidNote v-else-if="invalid && store.state" :note="invalid" :root="store.state.root" />
    <div v-else-if="store.state" role="alert">
      <p>Cette séance n'existe plus.</p>
      <RouterLink :to="{ name: 'studio-seances' }" class="link">Voir les séances ›</RouterLink>
    </div>
    <p v-else-if="!store.error" class="text-muted-foreground">Chargement…</p>
  </div>
</template>

<style scoped>
.page {
  max-width: 112.5rem;
  margin-inline: auto;
  padding: 1.5rem 2.5rem 6rem;
}
.cols {
  display: grid;
  grid-template-columns: 24rem minmax(0, 38rem);
  gap: 3.5rem;
  align-items: start;
  margin-top: 0.75rem;
}
.cover {
  display: grid;
  grid-template: 100% / 100%;
  aspect-ratio: 5 / 4;
  overflow: hidden;
  border-radius: 1rem;
}
.cover img,
.image img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.cover img {
  padding: 1.5rem;
}
.image img {
  padding: 0.3rem;
}
.add {
  min-height: 2.75rem;
  border-radius: 2rem;
  background: var(--primary);
  padding-inline: 1.4rem;
  color: var(--primary-foreground);
  font-weight: 700;
}
.goal {
  display: inline-flex;
  max-width: 100%;
  min-height: 2.5rem;
  align-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  padding-inline: 1rem;
  font-weight: 600;
}
.phase + .phase {
  margin-top: 2.5rem;
}
.phase-title {
  border-bottom: 1px solid var(--border);
  padding-bottom: 0.5rem;
}
.row-line + .row-line {
  border-top: 1px solid var(--border);
}
.row {
  display: flex;
  width: 100%;
  min-height: 5.75rem;
  align-items: center;
  gap: 1rem;
  border-radius: 0.75rem;
  padding: 0.6rem;
  text-align: left;
}
.row[aria-expanded="true"] {
  background: var(--surface-2);
}
.row[aria-expanded="true"] .name {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.image {
  display: grid;
  grid-template: 100% / 100%;
  width: 5.5rem;
  height: 4.5rem;
  flex: none;
  overflow: hidden;
  border-radius: 0.6rem;
}
.link {
  min-height: 2.25rem;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.back {
  display: inline-flex;
  min-height: 2.25rem;
  align-items: center;
  color: var(--muted-foreground);
  font-weight: 600;
}
.back:hover {
  color: var(--foreground);
}
</style>
