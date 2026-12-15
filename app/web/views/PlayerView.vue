<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, toRaw, watch } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import { useWakeLock } from "@vueuse/core";
import {
  ChevronLeft,
  Info,
  Menu,
  Pause,
  RotateCcw,
  SkipForward,
  TriangleAlert,
  X,
} from "@lucide/vue";
import { bilanWhere, testPosition } from "../../domain/bilan";
import { levels } from "../../domain/depart";
import { conseilLines } from "../../domain/conseil-lines";
import { formatKit } from "../../domain/kit";
import { plannedDose } from "../../domain/dose-view";
import { isNoChange } from "../../domain/adjust";
import {
  adjustStep,
  currentSegment,
  isAtEnd,
  stepName,
  type PlayerState,
  type StepNote,
} from "../../domain/player";
import type { Dose } from "../../domain/schema";
import { entryIdOf, finishedEntry, stoppedEntry } from "../../domain/settle";
import { bilanResult } from "../../domain/bilan";
import { withNote } from "../../domain/gestures";
import {
  announce,
  formatClock,
  middleAction,
  positionText,
  repsView,
  ringFraction,
  segmentLabel,
  setText,
  sideAt,
  sideText,
  startClock,
  stepTrack,
  toneOf,
  upcoming,
  upcomingDose,
} from "../../domain/player-view";
import { Button } from "@/components/ui/button";
import AdjustDialog from "@/components/AdjustDialog.vue";
import BilanEnd from "@/components/BilanEnd.vue";
import BilanStep from "@/components/BilanStep.vue";
import ConseilList from "@/components/ConseilList.vue";
import DoseText from "@/components/DoseText.vue";
import NoteSheet from "@/components/NoteSheet.vue";
import PlayerMenu from "@/components/PlayerMenu.vue";
import PlayerNotes from "@/components/PlayerNotes.vue";
import SkipBanner from "@/components/SkipBanner.vue";
import TimerBar from "@/components/TimerBar.vue";
import TimerRing from "@/components/TimerRing.vue";
import { useAdjustPref } from "../composables/useAdjustPref";
import { useTimerPref } from "../composables/useTimerPref";
import { usePostureUrl } from "../composables/usePostureUrl";
import { leavePlayer, returnTo } from "../composables/useBack";
import { useConseilPrefs } from "../composables/useConseilPrefs";
import { SKIP_END_GRACE_MS, useSessionPlayer } from "../composables/useSessionPlayer";
import { useSignals } from "../composables/useSignals";
import { appDeps, useAppStore } from "../stores/app";
import { useCelebrationStore } from "../stores/celebration";

const store = useAppStore();
const route = useRoute();
const router = useRouter();
const player = useSessionPlayer(appDeps.db);
const signals = useSignals();
const celebration = useCelebrationStore();
const wake = useWakeLock();

const ready = ref(false);
const menuOpen = ref(false);
const adjustOpen = ref(false);
const notesOpen = ref(false);
/** Note ouverte : sur l'exercice en cours (ⓘ, propose de passer) ou sur l'étape passée. */
const noteFor = ref<{ step: number; offerSkip: boolean } | null>(null);
const noteOpen = computed({
  get: () => noteFor.value !== null,
  set: (o) => {
    if (!o) noteFor.value = null;
  },
});

const row = computed(() => player.session.value);
const plan = computed(() => row.value?.plan ?? []);
const state = computed<PlayerState | null>(() => row.value?.state ?? null);
const item = computed(() => (state.value ? plan.value[state.value.stepIndex] : undefined));
const seg = computed(() => (state.value ? currentSegment(plan.value, state.value) : undefined));
const paused = computed(() => state.value?.pausedAt != null);
const atEnd = computed(
  () => !!state.value && (state.value.finished || isAtEnd(plan.value, state.value)),
);
const running = computed(
  () => !!state.value && !paused.value && !!state.value.timer && "endsAt" in state.value.timer,
);

const tone = computed(() => toneOf(seg.value) ?? "prep");
const label = computed(() => segmentLabel(seg.value, paused.value));
const timed = computed(() => player.remaining.value !== null);
const clock = computed(() =>
  player.remaining.value === null ? "" : formatClock(player.remaining.value),
);
const reps = computed(() =>
  seg.value?.kind === "work" && seg.value.mode === "manual" && seg.value.label === "Série faite"
    ? repsView(item.value?.dose?.reps)
    : null,
);
const resting = computed(() => seg.value?.kind === "rest");
/** « Série 1 sur 2 » sous le minuteur ; rien pour une seule série ni au repos (« Ensuite » le dit). */
const setTag = computed(() => {
  const s = state.value;
  const sets = item.value?.segments.find((g) => g.kind === "work")?.sets ?? 1;
  if (!s || resting.value) return null;
  const k = seg.value?.kind === "work" ? seg.value.set : (s.setsDone[s.stepIndex] ?? 0) + 1;
  return setText(k, sets);
});
const next = computed(() => (state.value ? upcoming(plan.value, state.value) : null));
/** Ce que la série suivante demande : l'exercice en cours, ou l'étape suivante. */
const nextStep = computed(() =>
  next.value?.kind === "step" ? next.value.step : next.value ? item.value : undefined,
);
const nextDose = computed(() => (item.value ? upcomingDose(item.value, next.value) : ""));
/** L'exercice montré : au repos, celui qui vient (même place, même taille que pendant l'effort). */
const shown = computed(() => (resting.value && nextStep.value ? nextStep.value : item.value));
const cues = computed(() => shown.value?.exo?.cues.slice(0, 3) ?? []);
/** Réglages : « Ajuster la dose » au menu, minuteur en chiffres (défaut) ou en anneau. */
const adjustPref = useAdjustPref();
const timerPref = useTimerPref();
const ringStyle = computed(() => timerPref.value === "anneau");
const conseilPrefs = useConseilPrefs();
/** Conseils de l'exercice montré ; rien sans exercice (étape en texte seul). */
const conseils = computed(() => {
  const slug = shown.value?.step.slug;
  if (!store.bundle || !slug) return [];
  return conseilLines(store.bundle.conseils, { exercice: slug }, conseilPrefs.value, {
    caution: shown.value?.caution,
    max: 2,
  });
});
/** Consignes et conseils repliés : un bouton les ouvre ; un autre exercice montré les referme. */
const showHints = ref(false);
watch([() => state.value?.stepIndex, resting], () => (showHints.value = false));
const kitOf = (p: typeof item.value) => (p?.exo ? formatKit(p.exo.equipment, p.exo.place) : "");

/** Étape de test (lot 17b) : son rang parmi les tests ; la frise ne compte qu'eux. */
const testAt = computed(() =>
  state.value ? testPosition(plan.value, state.value.stepIndex) : null,
);
const testStep = computed(() =>
  item.value?.repere ? { ...item.value, repere: item.value.repere } : null,
);
/**
 * Version de la dernière fois pour l'étape de test (hors « Je ne sais pas » / passé : valeur 0).
 * Jours d'avant la séance seulement : la réponse de ce bilan, revue par « Précédent », n'en est pas une.
 */
const testCurrent = computed(() => {
  const repere = testStep.value?.repere;
  const date = row.value?.date ?? store.today;
  const level = repere ? levels([repere], store.journal, date)[0] : undefined;
  return level && level.releve.value > 0 ? level.releve.value : null;
});
const track = computed(() => {
  if (testAt.value) return stepTrack(testAt.value.total, testAt.value.n - 1);
  return state.value ? stepTrack(plan.value.length, state.value.stepIndex) : [];
});
const ring = computed(() => ringFraction(seg.value, player.remaining.value));
/** Clé de l'anneau : un nouveau segment repart plein sans animer le retour. */
const ringKey = computed(() =>
  state.value ? `${state.value.stepIndex}-${state.value.segmentIndex}` : "",
);
/**
 * Côté en toutes lettres : en travail, et dès « Démarrer » et la préparation (par quel côté
 * commencer). Entre deux séries, la ligne « Ensuite » le dit déjà.
 */
const side = computed(() => {
  const s = state.value;
  if (!item.value || !s) return null;
  if (seg.value?.kind !== "work" && next.value) return null;
  const at = sideAt(item.value.segments, s.segmentIndex);
  return at ? sideText(at) : null;
});
/** Avant « Démarrer » : la durée du tenu en chiffres atténués, même ossature que les autres états. */
const startDigits = computed(() =>
  item.value && state.value && !paused.value
    ? startClock(item.value.segments, state.value.segmentIndex)
    : null,
);
const where = computed(() => {
  if (item.value?.repere) return bilanWhere(item.value.repere);
  return item.value && state.value
    ? positionText(item.value.phase, state.value.stepIndex, plan.value.length)
    : "";
});
const live = computed(() => (ready.value ? announce(item.value, seg.value) : ""));

const posture = computed(() => shown.value?.exo?.postures[0]);
const postureUrl = usePostureUrl(appDeps.db, () => posture.value?.image);
const showPlate = computed(() => !!postureUrl.value);
/** Une consigne avant de commencer ou pendant des répétitions ; le minuteur lancé, plus rien à lire. */
const showCue = computed(() => !showHints.value && !next.value && cues.value.length > 0);
/** Rangée d'actions : « Pause » ou « Refaire » au milieu ; « Précédent » éteint à la première étape. */
const middle = computed(() => middleAction(seg.value, paused.value));
const first = computed(() => (state.value?.stepIndex ?? 0) === 0);

/** Une seule action principale, selon le segment. */
const primary = computed<{ text: string; run: () => Promise<void> } | null>(() => {
  if (!state.value || atEnd.value) return null;
  if (paused.value) return { text: "Reprendre", run: () => player.send({ type: "resume" }) };
  const s = seg.value;
  if (!s) return null;
  if (s.kind === "start") return { text: "Démarrer", run: () => player.send({ type: "primary" }) };
  if (s.kind === "work" && s.mode === "manual")
    return { text: s.label, run: () => player.send({ type: "primary" }) };
  if (s.kind === "rest")
    return { text: "Fin du repos", run: () => player.send({ type: "skipRest" }) };
  return { text: "Pause", run: () => player.send({ type: "pause" }) };
});

/** Premier geste : son débloqué, écran gardé allumé (un refus ne bloque rien). */
async function gesture(): Promise<void> {
  signals.unlock();
  if (wake.isSupported.value && !wake.isActive.value) {
    await wake.request("screen").catch(() => undefined);
  }
}

async function onPrimary(): Promise<void> {
  void gesture();
  await primary.value?.run();
}

/** Ouvrir ☰ met en pause ; refermer sans choix relance si ça tournait. */
let resumeOnClose = false;
async function holdFor(open: () => void): Promise<void> {
  void gesture();
  resumeOnClose = running.value;
  if (resumeOnClose) await player.send({ type: "pause" });
  open();
}
async function release(): Promise<void> {
  if (resumeOnClose && state.value && !atEnd.value) {
    await player.send({ type: "resume" });
  }
  resumeOnClose = false;
}
/** Une feuille ouverte tient la pause ; on relance quand la dernière se ferme. */
const holding = computed(
  () => menuOpen.value || adjustOpen.value || notesOpen.value || noteOpen.value,
);
watch(holding, (h) => {
  if (!h) void release();
});

async function onSkip(): Promise<void> {
  void gesture();
  await player.send({ type: "skip" });
}

function openNote(step: number, offerSkip: boolean): void {
  void holdFor(() => (noteFor.value = { step, offerSkip }));
}

/** Notes des exercices déjà vus, celui d'à présent compris (☰ → « Notes de la séance »). */
const noteItems = computed(() =>
  plan.value.slice(0, (state.value?.stepIndex ?? 0) + 1).map((p, step) => ({
    step,
    label: p.step.label,
    note: state.value?.notes?.[step]?.note ?? "",
    pain: state.value?.notes?.[step]?.pain ?? null,
  })),
);

/** Les deux émissions (save puis skip) se suivent : on les enchaîne dans l'ordre. */
let noteSaved: Promise<void> = Promise.resolve();
function onNoteSave(n: StepNote): void {
  const step = noteFor.value?.step;
  if (step === undefined) return;
  noteSaved = player.send({ type: "note", step, note: n });
}
async function onNoteSkip(): Promise<void> {
  resumeOnClose = false; // l'exercice suivant démarre de lui-même.
  await noteSaved;
  await player.send({ type: "skip" });
}

const adjustTarget = computed(() => {
  const p = item.value;
  const r = row.value;
  if (!p || !r) return null;
  const planned =
    (store.bundle ? plannedDose(store.bundle, r.seance, p.step.id, r.week) : undefined) ??
    p.step.dose;
  return planned && p.dose ? { label: p.step.label, planned, current: p.dose } : null;
});

/** Ajuster en cours d'étape : le plan change tout de suite ; « always » l'écrit aussi en base. */
async function onAdjust(dose: Dose, scope: "once" | "always"): Promise<void> {
  const r = row.value;
  const s = state.value;
  const t = adjustTarget.value;
  const p = item.value;
  if (!r || !s || !t || !p) return;
  // `adjustStep` relance l'étape (préparation comprise) : rien à reprendre à la fermeture.
  resumeOnClose = false;
  const next = adjustStep(plan.value, s, dose, Date.now());
  await player.replace(next.plan, next.state);
  if (scope !== "always") return;
  // Comme l'aperçu : « Les prochaines fois aussi » vaut aussi pour aujourd'hui, le daté s'efface.
  await store.clearAdjustment(r.seance, p.step.id, store.today);
  if (isNoChange(t.planned, dose)) await store.clearAdjustment(r.seance, p.step.id);
  else await store.setAdjustment({ seance: r.seance, step: p.step.id, basedOn: t.planned, dose });
}

const answerFailed = ref(false);

/** « Valider » (valeur) ou « Je passe » (`null`) sur un test : relevé écrit aussitôt. */
async function onAnswer(value: number | null, amount?: number): Promise<void> {
  void gesture();
  answerFailed.value = false;
  try {
    await player.answerTest(value, amount);
  } catch {
    // Écriture refusée : on reste sur le test, « Valider » réessaie.
    answerFailed.value = true;
  }
}

async function onPrevious(): Promise<void> {
  void gesture();
  resumeOnClose = false; // l'étape repart à son début : rien à relancer.
  await player.send({ type: "previous" });
}

async function onRestart(): Promise<void> {
  void gesture();
  resumeOnClose = false;
  await player.send({ type: "restart" });
}

async function onPause(): Promise<void> {
  void gesture();
  await player.send({ type: "pause" });
}

/** Écriture au journal en cours, ou échouée (on reste ici avec « Réessayer »). */
const saving = ref(false);
const failed = ref<null | "finish" | "stop">(null);

/** Brut : IndexedDB ne clone pas les proxys réactifs. */
const rawRow = () => {
  const r = player.session.value;
  return r ? toRaw(r) : null;
};

/** Bilan : l'entrée est écrite à la fin, l'écran reste jusqu'à « Terminer » (ni signal ni fête). */
const isBilanRun = computed(
  () => !row.value?.depart && plan.value.some((p) => p.step.repere !== undefined),
);
const bilanSaved = ref(false);
const bilanEntry = computed(() => {
  const r = row.value;
  const e = r && bilanSaved.value ? store.journal.find((x) => x.id === entryIdOf(r)) : undefined;
  return e?.kind === "seance" ? e : undefined;
});
const bilanDone = computed(() =>
  state.value
    ? bilanResult({
        plan: plan.value,
        tests: state.value.tests ?? {},
        entries: store.journal,
        date: row.value?.date ?? store.today,
      })
    : null,
);

async function saveBilanNote(n: { note: string; pain?: number }): Promise<void> {
  const e = bilanEntry.value && toRaw(bilanEntry.value);
  if (!e) return;
  const next = withNote(
    e,
    { note: n.note, ...(n.pain !== undefined && { pain: n.pain }) },
    new Date().toISOString(),
  );
  await store.addEntry(next);
}

/** « Terminer » (et le retour d'Android) : la séance se range, sans fête. */
async function closeBilan(): Promise<void> {
  if (saving.value) return;
  saving.value = true;
  try {
    await player.discard();
    await leavePlayer(router);
  } finally {
    saving.value = false;
  }
}

/** Fin : entrée écrite sans douleur ni note, signal, séance jetée, retour à l'accueil. */
async function finish(): Promise<void> {
  const row = rawRow();
  if (!row || saving.value || bilanSaved.value) return;
  saving.value = true;
  failed.value = null;
  try {
    const entry = finishedEntry(row, Date.now());
    await store.saveSessionEntry(entry);
    if (isBilanRun.value) {
      bilanSaved.value = true;
      return;
    }
    if (row.depart) {
      // Partie 2 du bilan de départ : retour au bilan (fin ou reprise), sans fête.
      await player.discard();
      // Retour arrière si l'entrée d'avant est le bilan (pas de doublon), sinon remplacement.
      await returnTo(router, { name: "depart" });
      return;
    }
    // Tout passé : la séance se range sans fête.
    const worked = entry.steps.some((s) => s.state !== "skipped");
    if (worked) signals.finale();
    await player.discard();
    // leavePlayer : le retour arrière ne rouvre pas le lecteur d'une séance close.
    await leavePlayer(router);
    if (worked) celebration.show(entry.id);
  } catch {
    failed.value = "finish";
  } finally {
    saving.value = false;
  }
}

/** Arrêter : ce qui est fait est écrit ; la séance reste en base, en pause, pour reprendre. */
async function stop(): Promise<void> {
  resumeOnClose = false;
  const row = rawRow();
  if (!row || saving.value) return;
  const entry = stoppedEntry(row, Date.now());
  saving.value = true;
  failed.value = null;
  try {
    if (entry) {
      await store.saveSessionEntry(entry);
      // Mise en pause même sur un segment manuel : la coupure ne compte pas dans la durée.
      if (!paused.value) await player.send({ type: "pause" });
      await player.leave();
    } else {
      await player.discard();
    }
    await leavePlayer(router);
  } catch {
    failed.value = "stop";
  } finally {
    saving.value = false;
  }
}

const retry = () => (failed.value === "stop" ? stop() : finish());

// Séance écrite et jetée ailleurs (jour passé, au retour au premier plan) : on rentre à l'accueil.
watch(row, (r) => {
  if (r === null && ready.value && !saving.value) void router.replace({ name: "home" });
});

/**
 * Fin : écrite aussitôt, sauf après « Passer » le dernier exercice — le bandeau « Annuler » reste
 * un moment (feuille de note ouverte : on attend qu'elle se ferme).
 */
let endTimer: ReturnType<typeof setTimeout> | null = null;
watch([atEnd, ready, player.lastSkip, holding], ([end, r, skip, held]) => {
  if (endTimer !== null) clearTimeout(endTimer);
  endTimer = null;
  if (!end || !r || held) return;
  if (!skip) return void finish();
  endTimer = setTimeout(() => {
    endTimer = null;
    void finish();
  }, SKIP_END_GRACE_MS);
});
onBeforeUnmount(() => {
  if (endTimer !== null) clearTimeout(endTimer);
});

watch(player.countdown, (n) => {
  if (n !== null) signals.tick();
});
// En fin de séance, `finish` donne le signal une fois l'entrée écrite.
watch(player.segmentEnds, () => {
  if (atEnd.value) return;
  if (seg.value?.kind === "work" && seg.value.mode !== "manual") signals.start();
  else signals.signal();
});
watch(atEnd, (end) => {
  if (end) void wake.release().catch(() => undefined);
});

onBeforeRouteLeave(async () => {
  // Bilan fini : le retour fait comme « Terminer ».
  if (bilanSaved.value) await player.discard();
  else await player.leave();
  await wake.release().catch(() => undefined);
});

const slug = computed(() => String(route.params.slug));

/**
 * Le lecteur ne crée jamais de séance : « Commencer » (useStartSession) l'écrit avant d'ouvrir
 * cet écran. Sans séance en cours (retour arrière après la fin, lien direct), on renvoie
 * vers l'aperçu de la séance au lieu d'en démarrer une en silence.
 */
onMounted(async () => {
  // La séance peut être close (arrêtée, finie) pendant la lecture : même renvoi que sans séance.
  const current = (await player.resume()) ? player.session.value?.seance : undefined;
  if (current) {
    if (current !== slug.value) {
      await router.replace({ name: "player", params: { slug: current } });
    }
    ready.value = true;
    return;
  }
  const q = route.query.date;
  await router.replace({
    name: "seance",
    params: { slug: slug.value },
    ...(typeof q === "string" ? { query: { date: q } } : {}),
  });
});
</script>

<template>
  <div
    class="player-surface fixed inset-0 flex flex-col text-foreground"
    :class="{ 'bg-background': atEnd || !ready }"
    :style="{ backgroundColor: atEnd || !ready ? undefined : `var(--state-${tone})` }"
    :data-tone="tone"
    data-testid="player"
  >
    <p class="sr-only" aria-live="polite" data-testid="live">{{ live }}</p>

    <p v-if="!ready" class="m-auto text-xl">Chargement…</p>

    <section
      v-else-if="atEnd"
      class="mx-auto flex w-full max-w-xl flex-1 flex-col justify-end gap-3"
      :class="bilanSaved && !failed ? 'min-h-0' : 'px-4 pb-[max(1rem,env(safe-area-inset-bottom))]'"
      data-testid="saving"
    >
      <template v-if="failed">
        <p role="alert" class="text-lg font-semibold">Enregistrement impossible.</p>
        <Button size="primary-action" data-testid="retry" :disabled="saving" @click="retry">
          Réessayer
        </Button>
      </template>
      <BilanEnd
        v-else-if="bilanSaved && bilanDone"
        :result="bilanDone"
        :note="bilanEntry?.note ?? ''"
        :busy="saving"
        @note="saveBilanNote"
        @done="closeBilan"
      />
      <SkipBanner
        v-else-if="player.lastSkip.value"
        :label="player.lastSkip.value.label"
        @undo="player.undoSkip()"
        @note="openNote(player.lastSkip.value.step, false)"
      />
      <p v-else class="m-auto text-lg text-muted-foreground">Enregistrement…</p>
    </section>

    <div v-else class="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
      <div class="flex shrink-0 flex-col gap-1 px-4 pt-[max(0.25rem,env(safe-area-inset-top))]">
        <div class="flex items-center gap-1">
          <p
            class="min-w-0 flex-1 truncate text-base text-muted-foreground tabular-nums"
            data-testid="where"
          >
            {{ where }}
          </p>
          <p
            v-if="testAt"
            class="shrink-0 text-base font-semibold tabular-nums"
            data-testid="test-position"
          >
            {{ testAt.n }} / {{ testAt.total }}
          </p>
          <Button
            variant="ghost"
            class="-mr-3 size-12 shrink-0 p-0"
            aria-label="Menu de la séance"
            aria-haspopup="dialog"
            @click="holdFor(() => (menuOpen = true))"
          >
            <Menu class="size-6" aria-hidden="true" />
          </Button>
        </div>
        <ol class="flex gap-[3px]" aria-hidden="true" data-testid="track">
          <li
            v-for="(cell, i) in track"
            :key="i"
            class="h-1 flex-1 rounded-full"
            :class="{
              'bg-foreground': cell === 'done',
              'bg-timer-ring': cell === 'now',
              'bg-timer-ring-track': cell === 'todo',
            }"
            :data-state="cell"
          />
        </ol>
      </div>

      <p
        v-if="testStep && answerFailed"
        role="alert"
        class="px-4 text-lg font-semibold"
        data-testid="answer-failed"
      >
        Enregistrement impossible. Touchez « Valider » pour réessayer.
      </p>
      <BilanStep
        v-if="testStep"
        :key="testStep.step.id"
        :step="testStep"
        :value="state?.tests?.[testStep.step.id]?.value ?? null"
        :amount="state?.tests?.[testStep.step.id]?.amount ?? null"
        :current="testCurrent"
        :can-go-back="!first"
        @answer="onAnswer"
        @previous="onPrevious"
        @note="state && openNote(state.stepIndex, false)"
      />
      <template v-else>
        <main
          class="flex min-h-0 flex-1 flex-col justify-center-safe gap-3 overflow-y-auto px-4 pt-3"
          data-testid="stage"
        >
          <!-- Consignes ouvertes : elles prennent la place de la plaque. -->
          <div
            v-if="showHints"
            id="player-hints"
            class="flex min-h-0 w-full flex-1 flex-col gap-2 overflow-y-auto rounded-lg bg-surface/60 p-3"
            data-testid="hints"
          >
            <ul
              v-if="cues.length"
              class="flex list-disc flex-col gap-0.5 pl-5 text-lg"
              data-testid="cues"
            >
              <li v-for="c in cues" :key="c">{{ c }}</li>
            </ul>
            <ConseilList :lines="conseils" clamp />
            <Button
              v-if="!(resting && next?.kind === 'step')"
              variant="outline"
              size="xl"
              class="mt-auto shrink-0"
              data-testid="hint-note"
              @click="state && openNote(state.stepIndex, true)"
            >
              {{ state?.notes?.[state.stepIndex]?.note ? "Modifier la note" : "Ajouter une note" }}
            </Button>
          </div>
          <!-- Plaque papier : même hauteur d'un exercice à l'autre ; elle cède la place la première. -->
          <div
            v-else-if="showPlate"
            class="player-plate-box"
            data-stable="image"
            data-testid="posture"
          >
            <div class="plate player-plate flex size-full rounded-lg border border-border p-2">
              <img
                :src="postureUrl ?? undefined"
                :alt="posture?.label ?? ''"
                class="min-h-0 w-full flex-1 object-contain"
              />
            </div>
          </div>

          <!-- Nom, dose et ⓘ : au repos, la même rangée annonce la suite. -->
          <div class="flex shrink-0 items-start gap-3">
            <div
              class="min-w-0 flex-1"
              data-stable="info"
              :data-testid="resting ? 'upcoming' : undefined"
            >
              <p v-if="resting && next" class="section-label">Ensuite</p>
              <!-- Sans plaque, le nom et la dose grandissent : c'est tout ce qu'on lit à 2 m. -->
              <h1
                class="line-clamp-2 leading-tight font-bold text-balance"
                :class="showPlate || showHints ? 'text-2xl' : 'text-3xl'"
                data-stable="nom"
                data-testid="name"
              >
                {{ shown ? stepName(shown) : "" }}
              </h1>
              <p
                v-if="resting && next"
                class="text-lg text-muted-foreground first-letter:uppercase"
                data-testid="upcoming-dose"
              >
                {{ [next.kind === "set" ? next.text : "", nextDose].filter(Boolean).join(" · ") }}
              </p>
              <p
                v-else
                class="text-lg text-muted-foreground first-letter:uppercase"
                data-testid="dose"
              >
                <DoseText
                  :detail="item?.step.detail"
                  :dose="item?.dose"
                  :base="item?.step.dose"
                  :adjusted="item?.adjusted ?? false"
                />
              </p>
              <p
                v-if="resting && next?.kind === 'step' && kitOf(next.step)"
                class="truncate text-base text-muted-foreground"
              >
                À prévoir : {{ kitOf(next.step) }}
              </p>
              <template v-if="showCue">
                <p v-if="showPlate && !timed" class="mt-1 line-clamp-2 text-base" data-testid="cue">
                  {{ cues[0] }}
                </p>
                <ul
                  v-else-if="!showPlate"
                  class="mt-2 flex flex-col gap-0.5 text-lg"
                  data-testid="cue-lines"
                >
                  <li v-for="c in cues" :key="c">{{ c }}</li>
                </ul>
              </template>
            </div>
            <Button
              variant="outline"
              class="size-12 shrink-0 rounded-full p-0"
              aria-label="Consignes et conseils"
              :aria-expanded="showHints"
              :aria-controls="showHints ? 'player-hints' : undefined"
              @click="showHints = !showHints"
            >
              <component :is="showHints ? X : Info" class="size-6" aria-hidden="true" />
            </Button>
          </div>

          <!-- Le minuteur et ce qui le précise, centrés dans la place qui reste. L'anneau, lui, cède. -->
          <div
            :class="
              timed && ringStyle
                ? 'contents'
                : 'flex flex-[1_0_auto] flex-col items-center justify-center gap-2'
            "
          >
            <div
              v-if="timed && ring !== null && ringStyle"
              class="player-ring-box flex w-full items-center justify-center"
            >
              <TimerRing :key="ringKey" :fraction="ring" :frozen="paused">
                <p class="text-lg font-semibold tracking-widest" data-testid="label">{{ label }}</p>
                <p
                  role="timer"
                  class="player-timer"
                  :class="{ 'opacity-40': paused }"
                  :data-wide="clock.length > 2 ? '' : undefined"
                  :data-long="clock.length > 4 ? '' : undefined"
                  data-stable="chiffre"
                  data-chiffre="anneau"
                  data-testid="timer"
                >
                  {{ clock }}
                </p>
              </TimerRing>
            </div>
            <div
              v-else-if="timed"
              :key="`t${ringKey}`"
              class="player-pulse flex w-full shrink-0 flex-col items-center gap-1"
            >
              <p class="text-lg font-semibold tracking-widest" data-testid="label">{{ label }}</p>
              <p
                role="timer"
                class="player-timer"
                :class="{ 'opacity-40': paused }"
                :data-long="clock.length > 4 ? '' : undefined"
                data-stable="chiffre"
                data-chiffre="minuteur"
                data-testid="timer"
              >
                {{ clock }}
              </p>
              <TimerBar v-if="ring !== null" :key="ringKey" :fraction="ring" :frozen="paused" />
            </div>
            <div
              v-else-if="startDigits"
              class="flex shrink-0 flex-col items-center"
              aria-hidden="true"
            >
              <p
                class="player-timer opacity-40"
                :data-long="startDigits.length > 4 ? '' : undefined"
                data-stable="chiffre"
                data-chiffre="avant"
                data-testid="start-clock"
              >
                {{ startDigits }}
              </p>
            </div>
            <div v-else-if="reps" class="flex shrink-0 flex-col items-center">
              <p class="text-lg font-semibold tracking-widest">RÉPÉTITIONS</p>
              <p
                class="player-timer"
                :class="{ 'opacity-40': paused }"
                data-stable="chiffre"
                data-chiffre="reps"
                data-testid="reps"
              >
                {{ reps.big }}
              </p>
              <p v-if="reps.range" class="text-lg text-muted-foreground">{{ reps.range }}</p>
            </div>
            <p
              v-if="paused && !timed"
              class="shrink-0 text-center text-lg font-semibold tracking-widest"
              data-testid="paused"
            >
              EN PAUSE
            </p>

            <!-- Série et côté : deux pastilles, toujours à la même place, sous le minuteur. -->
            <div
              v-if="setTag || side || (next && !resting)"
              class="flex min-h-10 shrink-0 flex-wrap items-center justify-center gap-2"
              data-stable="pastilles"
            >
              <p
                v-if="setTag"
                class="rounded-full border border-border-strong px-3 py-1 text-lg font-semibold tabular-nums"
                data-testid="set-tag"
              >
                {{ setTag }}
              </p>
              <p
                v-if="side"
                class="rounded-full bg-foreground px-3 py-1 text-lg font-bold text-background"
                data-testid="side"
              >
                {{ side.now }}<span v-if="side.then" class="font-normal"> · {{ side.then }}</span>
              </p>
              <!-- Changement de côté, préparation entre deux tenus : la suite en une ligne. -->
              <p
                v-if="next && !resting"
                class="text-lg text-muted-foreground"
                data-testid="upcoming"
              >
                <span class="font-semibold">Ensuite : </span>
                <template v-if="next.kind === 'set'">{{ next.text }}</template>
                <template v-else>{{ next.step.step.label }}</template>
              </p>
            </div>

            <div v-if="resting && !paused" class="flex w-full shrink-0 justify-center gap-3">
              <Button
                variant="outline"
                size="xl"
                class="min-w-28 flex-1 text-lg tabular-nums"
                @click="player.send({ type: 'restDelta', seconds: -15 })"
              >
                −15 s
              </Button>
              <Button
                variant="outline"
                size="xl"
                class="min-w-28 flex-1 text-lg tabular-nums"
                @click="player.send({ type: 'restDelta', seconds: 15 })"
              >
                +15 s
              </Button>
            </div>
          </div>
        </main>

        <footer
          class="flex shrink-0 flex-col gap-2 px-4 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <!-- Avertissement de prudence : dans le pied, jamais rogné ni défilé. -->
          <p
            v-if="shown?.caution"
            class="flex w-full shrink-0 items-center justify-center gap-2 rounded-lg border-2 border-state-caution px-3 py-1 text-base font-semibold"
            data-testid="caution"
          >
            <TriangleAlert class="size-5 shrink-0 text-state-caution" aria-hidden="true" />
            <span>Passer à la moindre douleur</span>
          </p>
          <SkipBanner
            v-if="player.lastSkip.value"
            :label="player.lastSkip.value.label"
            @undo="player.undoSkip()"
            @note="openNote(player.lastSkip.value.step, false)"
          />
          <Button
            v-if="primary"
            size="primary-action"
            data-stable="bouton"
            data-testid="primary"
            @click="onPrimary"
          >
            {{ primary.text }}
          </Button>
          <!-- Trois actions en texte, un seul motif dans tout le lecteur. -->
          <div class="flex justify-between" data-stable="actions" data-testid="actions">
            <Button
              variant="ghost"
              size="xl"
              class="px-2 text-base"
              aria-label="Précédent : revenir à l'exercice d'avant"
              :disabled="first"
              data-testid="action-back"
              @click="onPrevious"
            >
              <ChevronLeft class="size-5" aria-hidden="true" />Précédent
            </Button>
            <Button
              v-if="middle === 'pause'"
              variant="ghost"
              size="xl"
              class="px-2 text-base"
              data-testid="action-pause"
              @click="onPause"
            >
              <Pause class="size-5" aria-hidden="true" />Pause
            </Button>
            <Button
              v-else
              variant="ghost"
              size="xl"
              class="px-2 text-base"
              aria-label="Refaire cet exercice depuis le début"
              data-testid="action-redo"
              @click="onRestart"
            >
              <RotateCcw class="size-5" aria-hidden="true" />Refaire
            </Button>
            <Button
              variant="ghost"
              size="xl"
              class="px-2 text-base"
              data-testid="action-skip"
              @click="onSkip"
            >
              <SkipForward class="size-5" aria-hidden="true" />Passer
            </Button>
          </div>
        </footer>
      </template>
    </div>

    <PlayerMenu
      v-model:open="menuOpen"
      :sound="signals.sound.value"
      :vibration="signals.vibration.value"
      :adjustable="adjustPref && !item?.repere"
      @stop="stop"
      @adjust="adjustOpen = true"
      @notes="notesOpen = true"
      @toggle-sound="signals.sound.value = !signals.sound.value"
      @toggle-vibration="signals.vibration.value = !signals.vibration.value"
    />
    <AdjustDialog
      v-if="adjustTarget"
      v-model:open="adjustOpen"
      :label="adjustTarget.label"
      :planned="adjustTarget.planned"
      :current="adjustTarget.current"
      :adjusted="false"
      scoped
      @validate="onAdjust"
    />
    <PlayerNotes
      v-model:open="notesOpen"
      :items="noteItems"
      @edit="noteFor = { step: $event, offerSkip: false }"
    />
    <NoteSheet
      v-model:open="noteOpen"
      :note="(noteFor && state?.notes?.[noteFor.step]?.note) || ''"
      :pain="(noteFor && state?.notes?.[noteFor.step]?.pain) ?? undefined"
      :offer-skip="noteFor?.offerSkip ?? false"
      :gaps="noteFor ? plan[noteFor.step]?.exo?.gaps : undefined"
      @save="onNoteSave"
      @skip="onNoteSkip"
    />
  </div>
</template>
