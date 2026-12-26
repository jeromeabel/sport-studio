<script setup lang="ts">
import { computed, onMounted } from "vue";
import { useEventListener } from "@vueuse/core";
import { RouterLink } from "vue-router";
import { estimateMinutes } from "../../../domain/minutes";
import { planName } from "../../../domain/plan-grid";
import InvalidNote from "../components/InvalidNote.vue";
import AlertsPane from "../components/plan/AlertsPane.vue";
import DayPane from "../components/plan/DayPane.vue";
import PlanBody from "../components/plan/PlanBody.vue";
import PlanGrid, { type PlanGoal } from "../components/plan/PlanGrid.vue";
import PlanPane from "../components/plan/PlanPane.vue";
import PlanSettings from "../components/plan/PlanSettings.vue";
import { shortName, useMoi } from "../moi";
import { usePlanPage } from "../plan-page";
import { addDays, currentWeek, programmeEnd, programmePath, shortDayMonth } from "../programme";
import { useProgrammeDrafts } from "../programme-drafts";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";

/** Le plan entier sur une page : on lit la grille, on touche un jour, chaque geste s'écrit. */
const props = defineProps<{ slug: string }>();
const store = useStudioStore();
const drafts = useProgrammeDrafts();
const moi = useMoi();
const today = useStudioToday();
const { context, grid, alerts, meant, pane, open, close, goal } = usePlanPage(() => props.slug);
onMounted(() => void moi.load("objectifs"));

const programme = computed(() => context.value?.programme ?? null);
const invalid = computed(() =>
  store.state?.invalid.find((n) => n.path === programmePath(props.slug)),
);
const entry = computed(() => drafts.get(props.slug));
const status = computed(() => (entry.value ? drafts.status(props.slug) : "saved"));
const current = computed(() => programme.value && currentWeek(programme.value, today.value));

/** Objectifs du plan, nommés comme dans Profil ; `served` : au moins une séance y mène. */
const goals = computed((): PlanGoal[] => {
  const items = grid.value?.rows.flatMap((r) => r.bands.flatMap((b) => b.items)) ?? [];
  return (programme.value?.objectifs ?? []).flatMap((o) => {
    const row = moi.objectifs?.rows.find((r) => r.id === o.id);
    // Parti du profil : gardé dans la note, sans rien montrer.
    if (moi.objectifs && !row) return [];
    return {
      ...o,
      name: (row && shortName(row)) || o.id.replaceAll("-", " "),
      served: items.some((i) => o.cibles.includes("seance" in i ? i.seance : i.activity)),
    };
  });
});
/** Séances `daily` : chaque jour, donc hors de la grille. */
const daily = computed(() =>
  (context.value?.seances ?? [])
    .filter((s) => s.daily)
    .map((s) => ({ slug: s.slug, name: planName(s), minutes: estimateMinutes(s) })),
);

useEventListener(window, "keydown", (e: KeyboardEvent) => {
  if (e.key !== "Escape" || e.defaultPrevented || !pane.value) return;
  if (document.querySelector("[data-slot=dialog-content], [role=menu]")) return;
  close();
});
</script>

<template>
  <div class="page" :class="{ 'with-pane': pane }">
    <template v-if="programme && context && grid">
      <header>
        <div class="flex flex-wrap items-start gap-x-6 gap-y-2">
          <div class="min-w-0 flex-1">
            <h1 class="text-xl font-bold">{{ programme.name }}</h1>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" class="action" @click="open({ kind: 'reglages' })">
              Régler le plan
            </button>
            <RouterLink
              :to="{ path: '/studio/programmes/_nouveau', query: { suite: slug } }"
              class="action"
              >Préparer la suite ›</RouterLink
            >
            <button type="button" class="action" @click="open({ kind: 'regles' })">
              <template v-if="alerts.length"
                ><b class="mr-1.5 text-status-warning" aria-hidden="true">!</b
                >{{ alerts.length }} point{{ alerts.length > 1 ? "s" : "" }} à regarder</template
              >
              <template v-else>Rien à regarder</template>
            </button>
          </div>
        </div>
        <!-- Toujours là, même quand tout va bien : la grille ne descend pas d'une ligne. -->
        <div class="flex min-h-9 items-center gap-4">
          <p class="max-w-3/5 flex-none truncate text-muted-foreground">
            Du {{ shortDayMonth(programme.start) }} au
            {{ shortDayMonth(addDays(programmeEnd(programme), -1)) }} ·
            {{ programme.weeks }} semaines<span class="legend">
              · ↗ plus que les semaines d'avant</span
            >
          </p>
          <div
            class="flex h-9 min-w-0 flex-1 items-center gap-x-3 text-sm whitespace-nowrap"
            role="status"
            data-testid="plan-status"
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
        <!-- Une seule ligne : un objectif écrit en phrase est coupé, jamais la grille poussée. -->
        <div class="mt-1 mb-4 flex min-h-9 items-center gap-2" data-testid="plan-goals">
          <span class="mr-1 text-sm font-semibold">Objectifs</span>
          <span v-if="!goals.length" class="text-sm text-muted-foreground">Aucun</span>
          <button
            v-for="g in goals"
            :key="g.id"
            type="button"
            class="chip"
            :class="{ long: g.name.length > 24 }"
            data-goal
            :title="g.name"
            :aria-pressed="goal === g.id"
            @click="goal = goal === g.id ? null : g.id"
          >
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
            <span class="truncate">{{ g.name }}</span><span v-if="!g.served" class="flex-none"
              >&nbsp;· aucune séance</span
            >
          </button>
        </div>
      </header>
      <PlanGrid
        :context="context"
        :grid="grid"
        :goals="goals"
        :goal="goal"
        :alerts="alerts"
        :pane="pane"
        :current="current"
        :reperes="store.state!.studio.reperes ?? []"
        :errors="store.state!.errors"
        @open="open"
      />
      <p v-if="daily.length" class="mt-4">
        En plus, chaque jour :
        <template v-for="(d, i) in daily" :key="d.slug"
          ><template v-if="i"> ; </template
          ><RouterLink :to="`/studio/seances/${d.slug}`" class="link">{{ d.name }}</RouterLink
          >, {{ d.minutes }} min</template
        >.
      </p>
      <PlanBody :context="context" />
      <PlanPane v-if="pane" :pane="pane" @close="close">
        <DayPane
          v-if="pane.kind === 'jour'"
          :context="context"
          :alerts="alerts"
          :week="pane.week"
          :day="pane.day"
          @open="open"
        />
        <AlertsPane
          v-else-if="pane.kind === 'regles'"
          :context="context"
          :alerts="alerts"
          :meant="meant"
        />
        <PlanSettings v-else :context="context" :rows="grid.rows" />
      </PlanPane>
    </template>
    <InvalidNote v-else-if="invalid && store.state" :note="invalid" :root="store.state.root" />
    <div v-else-if="store.state" role="alert">
      <p>Ce plan n'existe pas.</p>
      <RouterLink to="/studio/programmes" class="link">Voir tous les programmes ›</RouterLink>
    </div>
    <p v-else-if="!store.error" class="text-muted-foreground">Chargement…</p>
  </div>
</template>

<style scoped>
.page {
  padding: 1.1rem 2.5rem 6rem;
}
.with-pane {
  padding-right: calc(min(31rem, 92vw) + 1.5rem);
}
@media (max-width: 1999px) {
  .with-pane {
    padding-right: 27rem;
  }
  /* L'en-tête garde sa hauteur : la grille ne descend pas quand le volet s'ouvre. */
  .with-pane .legend {
    display: none;
  }
}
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
.chip {
  min-width: 0;
  max-width: 20rem;
  min-height: 2.25rem;
  flex-shrink: 0;
}
/* Les noms longs cèdent la place : un nom court se lit toujours en entier. */
.chip.long {
  min-width: 8rem;
  flex-shrink: 1;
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
</style>
