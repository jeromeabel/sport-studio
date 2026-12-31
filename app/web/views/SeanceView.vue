<script setup lang="ts">
import ViewHeader from "@/components/ViewHeader.vue";
import { previous, returnTo } from "../composables/useBack";
import { computed, ref } from "vue";
import { useRoute, useRouter, type RouteLocationRaw } from "vue-router";
import { Backpack, Circle, ListChecks, Play, Printer, Star } from "@lucide/vue";
import { declaredSeanceEntry, planReplacementEntry } from "../../domain/gestures";
import { adjustFields, isNoChange } from "../../domain/adjust";
import { pickAdjustment, plannedDose } from "../../domain/dose-view";
import { seanceDayState } from "../../domain/day-extras";
import { isSessionActive } from "../../domain/home";
import type { SeanceEntry } from "../../domain/journal";
import { conseilLines } from "../../domain/conseil-lines";
import { formatKit } from "../../domain/kit";
import {
  buildPlan,
  planEquipment,
  planPlace,
  repereImage,
  stepName,
  type PlanStep,
} from "../../domain/player";
import { isActivityId, type Day, type Dose } from "../../domain/schema";
import { roundsText } from "../../domain/rounds";
import { offersAlreadyDone, seanceFacts } from "../../domain/seance-facts";
import { dayOf, effectiveItems, principalItem, programmeWeek, weekAt } from "../../domain/week";
import { Button } from "@/components/ui/button";
import ConseilList from "@/components/ConseilList.vue";
import AdjustDialog from "@/components/AdjustDialog.vue";
import ReplaceSessionDialog from "@/components/ReplaceSessionDialog.vue";
import ExerciseGuide from "@/components/ExerciseGuide.vue";
import FactTiles from "@/components/FactTiles.vue";
import ListLink from "@/components/ListLink.vue";
import RefLinks from "@/components/RefLinks.vue";
import SeanceCover from "@/components/SeanceCover.vue";
import StepCard from "@/components/StepCard.vue";
import { useAdjustPref } from "../composables/useAdjustPref";
import { useConseilPrefs } from "../composables/useConseilPrefs";
import { useFavorites } from "../composables/useFavorites";
import { useStartSession } from "../composables/useStartSession";
import { useViewedDate } from "../composables/useViewedDate";
import { seanceCover } from "../lib/covers";
import { useAppStore } from "../stores/app";
import { useUndoStore } from "../stores/undo";

const store = useAppStore();
const route = useRoute();
const router = useRouter();
const starter = useStartSession();
const undo = useUndoStore();
const adjustPref = useAdjustPref();

const slug = computed(() => String(route.params.slug));
/** Jour vu (`?date=`, défaut aujourd'hui) : son jour de semaine et sa semaine de programme. */
const { date, mode, back } = useViewedDate();
const day = computed<Day>(() => dayOf(date.value));
/** Aujourd'hui : la semaine courante, celle que « Commencer » lance ; sinon celle du jour vu. */
const week = computed<number | null>(() =>
  mode.value === "today" ? store.currentWeek : weekAt(store.bundle?.programme, date.value),
);
const seance = computed(() => store.bundle?.seances.find((s) => s.slug === slug.value));
const plan = computed<PlanStep[]>(() =>
  store.bundle && seance.value
    ? buildPlan({
        bundle: store.bundle,
        seance: slug.value,
        day: day.value,
        week: week.value,
        adjustments: store.adjustments,
        ...(isToday.value && { today: store.today }),
      })
    : [],
);
const conseilPrefs = useConseilPrefs();
const conseils = computed(() =>
  store.bundle
    ? conseilLines(store.bundle.conseils, { seance: slug.value }, conseilPrefs.value, { max: 3 })
    : [],
);
const kit = computed(() => formatKit(planEquipment(plan.value), planPlace(plan.value)));
const cover = computed(() => (seance.value ? seanceCover(seance.value) : null));
/**
 * Matériel dit une seule fois : la ligne « À prévoir » s'il y a plusieurs objets ou un lieu,
 * sinon la tuile « Matériel ».
 */
const kitLine = computed(() =>
  planEquipment(plan.value).length > 1 || planPlace(plan.value) !== undefined ? kit.value : "",
);
const facts = computed(() =>
  seanceFacts({
    minutes: seance.value?.minutes,
    steps: plan.value.filter((p) => !p.step.repere).length,
    tests: plan.value.filter((p) => p.step.repere).length,
    equipment: kitLine.value ? [] : planEquipment(plan.value),
  }),
);
const printTo = computed(() => ({
  name: "print-seances",
  query: { seance: slug.value, ...(week.value !== null && { semaine: String(week.value) }) },
}));

/** Phases dans l'ordre de la note ; seules celles qui ont une étape aujourd'hui. */
const phases = computed(() =>
  plan.value.reduce<{ title: string; steps: PlanStep[] }[]>((acc, p) => {
    const last = acc[acc.length - 1];
    if (last && last.title === p.phase) last.steps.push(p);
    else acc.push({ title: p.phase, steps: [p] });
    return acc;
  }, []),
);

/** Commencer seulement le jour même : l'entrée de journal est datée d'aujourd'hui. */
const isToday = computed(() => mode.value === "today");
/** `lire=1` : ouverte depuis le programme, pour relire ; la séance se lance depuis l'accueil. */
const reading = computed(() => route.query.lire === "1");

const replaces = computed(() => {
  const q = route.query.replaces;
  return typeof q === "string" && q !== "" ? q : undefined;
});
/**
 * Les gestes d'imprévu (« La prévoir ») ne valent que pour une séance, jamais une activité.
 * Décidé par l'élément principal du jour vu (un slug de séance peut valoir un id d'activité) ;
 * sans élément principal, par les séances du bundle (un id d'activité reste une activité).
 */
const replacesSeance = computed(() => {
  const r = replaces.value;
  const b = store.bundle;
  if (r === undefined || !b) return false;
  if (b.programme) {
    const w = programmeWeek(b.programme, date.value);
    if (w.phase === "during") {
      const main = principalItem({
        items: effectiveItems(w.plan.days[day.value], date.value, store.journal, b),
      });
      if (main) return "seance" in main && main.seance === r;
    }
  }
  return !isActivityId(r) && b.seances.some((s) => s.slug === r);
});
/** `autre=1` : venue de « Autre chose » un jour passé sans séance à remplacer. */
const fromOther = computed(() => route.query.autre === "1");
/** Jour passé : « Fait » seulement venu de « Autre chose » (la carte a son bouton). */
const canDeclarePast = computed(
  () => mode.value === "past" && (replaces.value !== undefined || fromOther.value),
);
const quick = computed(() => seance.value?.quick === true);
/** Jour à venir déjà réglé : l'imprévu de ce jour nomme déjà cette séance pour remplaçante. */
const plannedThere = computed(() =>
  store.journal.some(
    (e) =>
      e.kind === "imprevu" &&
      e.date === date.value &&
      e.choice === "replaced" &&
      e.replacement === slug.value,
  ),
);
const { isFavorite, toggle } = useFavorites();
/** Une posture au moins dans la séance : toutes les rangées gardent la place de la vignette. */
const reserveImage = computed(() =>
  plan.value.some((p) => p.exo?.postures[0] !== undefined || repereImage(p.repere) !== undefined),
);

/**
 * Fiche d'un exercice avant de commencer (`?exercice=<étape>`) : dans l'adresse, pour que le retour
 * du téléphone la ferme. Un test a déjà sa page : il n'est pas dans le défilement.
 */
const guided = computed(() => plan.value.filter((p) => !p.repere));
const guideAt = computed(() => guided.value.findIndex((p) => p.step.id === route.query.exercice));
const guideItem = computed(() => guided.value[guideAt.value]);
const guideTo = (id: string): RouteLocationRaw => ({ query: { ...route.query, exercice: id } });
const guideConseils = computed(() => {
  const item = guideItem.value;
  if (!store.bundle || !item?.step.slug) return [];
  return conseilLines(store.bundle.conseils, { exercice: item.step.slug }, conseilPrefs.value, {
    caution: item.caution,
    max: 2,
  });
});
/** « Préc. » / « Suiv. » remplacent la fiche : un seul retour ramène à la liste. */
function moveGuide(by: number): void {
  const target = guided.value[guideAt.value + by];
  if (target) void router.replace(guideTo(target.step.id));
}
function closeGuide(): void {
  const prev = previous(router);
  const from = prev === null ? null : router.resolve(prev);
  if (from?.path === route.path && from.query.exercice === undefined) return router.back();
  const { exercice: _, ...query } = route.query;
  void router.replace({ query });
}

const gestureCtx = () => ({
  date: date.value,
  ...(store.bundle?.programme && { programme: store.bundle.programme.slug }),
  ...(week.value !== null && { week: week.value }),
});

/** Un geste qui écrit ne part qu'une fois (double tap). */
const busy = ref(false);
async function once(fn: () => Promise<unknown>): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    await fn();
  } finally {
    busy.value = false;
  }
}

/** « La prévoir aujourd'hui » / « ce jour-là » : prend la place de la prévue, sans la lancer. */
function planInstead(): Promise<void> {
  const seance = replaces.value;
  if (!seance) return Promise.resolve();
  return once(async () => {
    await store.addEntry(
      planReplacementEntry({ ...gestureCtx(), seance, replacement: slug.value }),
    );
    await returnTo(router, back.value);
  });
}

/** « Fait » (jour passé) : séance déclarée, datée du jour vu, `replaces` s'il y en a. */
function declarePast(): Promise<void> {
  const r = replaces.value;
  return once(async () => {
    await store.addEntry(
      declaredSeanceEntry({
        date: date.value,
        seance: slug.value,
        ...(r !== undefined && { replaces: r }),
        now: new Date().toISOString(),
      }),
    );
    await returnTo(router, back.value);
  });
}

/** Place de la séance dans le jour d'aujourd'hui : principale, secondaire, ou hors du jour. */
const todayItems = computed(() => {
  const b = store.bundle;
  if (!b?.programme) return [];
  const w = programmeWeek(b.programme, store.today);
  return w.phase === "during"
    ? effectiveItems(w.plan.days[dayOf(store.today)], store.today, store.journal, b)
    : [];
});
const isMain = computed(() => {
  const main = principalItem({ items: todayItems.value });
  return !!main && "seance" in main && main.seance === slug.value;
});
/** « Fait » (contour) : pause, séance « chaque jour » ou secondaire du jour, pas encore faite. */
const canDeclare = computed(
  () =>
    isToday.value &&
    replaces.value === undefined &&
    offersAlreadyDone({
      quick: quick.value,
      daily: seance.value?.daily === true,
      secondary: todayItems.value.some((i) => "seance" in i && i.seance === slug.value),
      main: isMain.value,
      done: seanceDayState(store.journal, store.today, slug.value).done,
    }),
);

/** « Fait » : déclarée sans détail, retour à l'accueil où le bandeau « Annuler » tient 6 s. */
function declare(): Promise<void> {
  return once(async () => {
    const entry = declaredSeanceEntry({
      date: store.today,
      seance: slug.value,
      now: new Date().toISOString(),
    });
    await store.addEntry(entry);
    undo.show(entry.id, quick.value ? "Fait" : "Fait");
    await returnTo(router, { name: "home" });
  });
}

/** Faite ou arrêtée au lecteur le jour vu : la fiche mène au détail (exercices, note, douleur). */
const logged = computed(() => {
  const e = store.journal.findLast(
    (x): x is SeanceEntry =>
      x.kind === "seance" &&
      x.date === date.value &&
      x.seance === slug.value &&
      x.status !== "declared" &&
      x.steps.length > 0,
  );
  if (!e) return null;
  const minutes = Math.round(e.durationSec / 60);
  return {
    title: e.status === "stopped" ? "Arrêtée" : "Faite",
    sub: [minutes > 0 && `${minutes} min`, "voir le détail"].filter(Boolean).join(" · "),
    to: { name: "entry", params: { date: e.date, id: e.id } },
  };
});

/** Séance en cours de cette séance, vue à sa propre date (un autre jour n'en a pas). */
const inProgress = computed(
  () =>
    isSessionActive(store.session) &&
    store.session?.seance === slug.value &&
    store.session.date === date.value,
);

/**
 * Ajustement : jamais sur une étape `caution` ; la base est la dose prévue de la semaine bornée.
 * Un jour vu dans une autre semaine n'en a pas : sa base serait élaguée au prochain chargement.
 */
const planned = (p: PlanStep): Dose | undefined =>
  store.bundle ? plannedDose(store.bundle, slug.value, p.step.id, store.currentWeek) : undefined;
const canAdjust = (p: PlanStep): boolean =>
  adjustPref.value &&
  week.value === store.currentWeek &&
  !p.caution &&
  adjustFields(planned(p)).length > 0;

const adjusting = ref<PlanStep | null>(null);
const adjustOpen = computed({
  get: () => adjusting.value !== null,
  set: (o) => {
    if (!o) adjusting.value = null;
  },
});
const adjustPlanned = computed(() => (adjusting.value ? planned(adjusting.value) : undefined));

/** « Cette fois » : daté du jour ; « Les prochaines fois aussi » : durable. */
async function validateAdjust(dose: Dose, scope: "once" | "always"): Promise<void> {
  const p = adjusting.value;
  const base = adjustPlanned.value;
  if (!p || !base) return;
  const step = p.step.id;
  if (scope === "once") {
    // « Cette fois » se compare à ce qui s'appliquerait sans lui : le durable, sinon le prévu.
    const durable = pickAdjustment(store.adjustments, slug.value, step, undefined);
    const ref = durable?.dose ?? base;
    if (isNoChange(ref, dose)) await store.clearAdjustment(slug.value, step, store.today);
    else
      await store.setAdjustment({
        seance: slug.value,
        step,
        basedOn: base,
        dose,
        date: store.today,
      });
    return;
  }
  // « Les prochaines fois aussi » vaut aussi pour aujourd'hui : le daté du jour s'efface.
  if (isToday.value && pickAdjustment(store.adjustments, slug.value, step, store.today)?.date)
    await store.clearAdjustment(slug.value, step, store.today);
  if (isNoChange(base, dose)) await store.clearAdjustment(slug.value, step);
  else await store.setAdjustment({ seance: slug.value, step, basedOn: base, dose });
}
/** Rétablir : un tap revient au prévu — le daté du jour et le durable s'effacent. */
async function resetAdjust(): Promise<void> {
  const p = adjusting.value;
  if (!p) return;
  if (isToday.value) await store.clearAdjustment(slug.value, p.step.id, store.today);
  await store.clearAdjustment(slug.value, p.step.id);
}
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 p-4">
    <ViewHeader
      v-if="!seance"
      title="Séance introuvable."
      sub="Elle n'est pas dans les séances importées."
    />

    <template v-else>
      <!-- Maquette E5 : couverture pleine largeur et contrôles ronds ; sans couverture, tête simple. -->
      <template v-if="cover">
        <SeanceCover :cover="cover" :favorite="isFavorite(slug)" @favorite="toggle(slug)" />
        <h1 data-testid="seance-title" class="text-xl font-bold text-balance">
          {{ seance.title }}
        </h1>
      </template>
      <ViewHeader v-else :title="seance.title">
        <div class="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="xl"
            data-testid="favorite"
            :aria-pressed="isFavorite(slug)"
            class="aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:hover:bg-foreground aria-pressed:hover:text-background"
            @click="toggle(slug)"
          >
            <Star aria-hidden="true" />
            Favori
          </Button>
        </div>
      </ViewHeader>
      <FactTiles :facts="facts" />
      <ListLink
        v-if="logged"
        data-testid="seance-logged"
        :to="logged.to"
        :title="logged.title"
        :sub="logged.sub"
        :icon="ListChecks"
      />
      <p v-if="kitLine" data-testid="kit" class="flex items-center gap-2 text-muted-foreground">
        <Backpack class="size-4 shrink-0" role="img" aria-label="À prévoir" />
        <span>À prévoir : {{ kitLine }}</span>
      </p>

      <ConseilList :lines="conseils" />

      <p v-if="plan.length === 0">
        {{ isToday ? "Aucune étape aujourd'hui." : "Aucune étape ce jour-là." }}
      </p>

      <section v-for="(phase, i) in phases" :key="`${i}-${phase.title}`" class="flex flex-col">
        <h2 class="section-label">{{ phase.title }}</h2>
        <p v-if="phase.steps[0]?.rounds" class="text-muted-foreground" data-testid="phase-rounds">
          {{ roundsText(phase.steps[0].rounds) }}
        </p>
        <ul class="flex flex-col divide-y divide-border">
          <StepCard
            v-for="p in phase.steps"
            :key="p.step.id"
            :item="p"
            :adjustable="canAdjust(p)"
            :reserve-image="reserveImage"
            :to="p.repere ? undefined : guideTo(p.step.id)"
            @adjust="adjusting = p"
          />
        </ul>
      </section>

      <RefLinks :refs="seance?.refs" />

      <!-- Rare : en bas de la fiche, discret (lot 20). -->
      <Button as-child variant="ghost" size="xl" class="self-start text-muted-foreground">
        <RouterLink :to="printTo" data-testid="print-seance">
          <Printer aria-hidden="true" />
          Imprimer
        </RouterLink>
      </Button>

      <div
        v-if="plan.length > 0 && ((isToday && !reading) || inProgress)"
        data-testid="seance-foot"
        class="sticky bottom-0 -mx-4 mt-auto -mb-4 flex flex-wrap gap-2 bg-background px-4 pt-2 pb-4"
      >
        <!-- Une seule rangée : « Fait » en contour à gauche, le bouton plein prend le reste. -->
        <Button
          v-if="canDeclare && !inProgress"
          type="button"
          variant="outline"
          size="xl"
          class="shrink-0 self-stretch"
          data-testid="already-done"
          @click="declare"
        >
          <Circle class="size-5" aria-hidden="true" />
          Fait
        </Button>
        <Button
          variant="default"
          size="primary-action"
          class="w-auto min-w-0 flex-1"
          data-testid="seance-start"
          @click="
            inProgress
              ? router.push({ name: 'player', params: { slug } })
              : starter.request(slug, day, replaces ? { replaces } : {})
          "
        >
          <Play class="size-5 fill-current" aria-hidden="true" />
          {{ inProgress ? "Reprendre" : "Commencer" }}
        </Button>
        <Button
          v-if="replacesSeance && !inProgress"
          type="button"
          variant="outline"
          size="xl"
          class="w-full"
          @click="planInstead"
        >
          La prévoir aujourd'hui
        </Button>
      </div>
      <div
        v-else-if="
          plan.length > 0 &&
          (canDeclarePast || (mode === 'future' && replacesSeance && !plannedThere))
        "
        class="sticky bottom-0 -mx-4 mt-auto -mb-4 flex flex-col gap-2 bg-background px-4 pt-2 pb-4"
      >
        <Button
          v-if="canDeclarePast"
          type="button"
          variant="default"
          size="primary-action"
          @click="declarePast"
        >
          <Circle class="size-5" aria-hidden="true" />
          Fait
        </Button>
        <Button v-else type="button" variant="outline" size="xl" @click="planInstead">
          La prévoir ce jour-là
        </Button>
      </div>
      <p
        v-else-if="plan.length > 0 && mode === 'future'"
        class="text-muted-foreground"
        data-testid="not-today"
      >
        À commencer le jour même.
      </p>
    </template>

    <ExerciseGuide
      v-if="guideItem"
      :open="true"
      :name="stepName(guideItem)"
      :cues="guideItem.exo?.cues ?? []"
      :variants="guideItem.exo?.variants ?? []"
      :postures="guideItem.exo?.postures ?? []"
      :conseils="guideConseils"
      :dose="guideItem.dose"
      :detail="guideItem.step.detail"
      :adjusted="guideItem.adjusted"
      :exo="guideItem.exo"
      :position="{ index: guideAt, total: guided.length }"
      @update:open="closeGuide"
      @previous="moveGuide(-1)"
      @next="moveGuide(1)"
    />

    <AdjustDialog
      v-if="adjusting && adjustPlanned"
      v-model:open="adjustOpen"
      :label="adjusting.step.label"
      :planned="adjustPlanned"
      :current="adjusting.dose ?? adjustPlanned"
      :adjusted="adjusting.adjusted"
      :scoped="isToday"
      @validate="validateAdjust"
      @reset="resetAdjust"
    />

    <ReplaceSessionDialog
      :title="starter.pending.value?.title ?? null"
      @confirm="starter.confirm"
      @cancel="starter.cancel"
    />
  </section>
</template>
