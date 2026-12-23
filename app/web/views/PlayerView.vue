<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, toRaw, watch } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import { useTimeoutFn, useWakeLock } from "@vueuse/core";
import { Ellipsis, Info, Menu, TriangleAlert, X } from "@lucide/vue";
import { bilanWhere, testPosition } from "../../domain/bilan";
import { levels } from "../../domain/depart";
import { conseilLines } from "../../domain/conseil-lines";
import { formatKit } from "../../domain/kit";
import { doseText, plannedDose } from "../../domain/dose-view";
import { isNoChange } from "../../domain/adjust";
import {
  addRound,
  adjustStep,
  currentSegment,
  exerciseAt,
  isAtEnd,
  isComplete,
  stepGroups,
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
  positionText,
  repsView,
  ringFraction,
  segmentLabel,
  setTrack,
  setText,
  sideAt,
  sideText,
  startClock,
  stepTrack,
  toneOf,
  upcoming,
  upcomingDose,
} from "../../domain/player-view";
import { leftText, roundView, roundsLeft } from "../../domain/rounds";
import { spokenLine } from "../../domain/voice";
import { seanceIcon } from "../lib/seance-icons";
import { Button } from "@/components/ui/button";
import AdjustDialog from "@/components/AdjustDialog.vue";
import BilanEnd from "@/components/BilanEnd.vue";
import type { Sides } from "../../domain/journal";
import BilanStep from "@/components/BilanStep.vue";
import ConseilList from "@/components/ConseilList.vue";
import CueText from "@/components/CueText.vue";
import DoseText from "@/components/DoseText.vue";
import NoteSheet from "@/components/NoteSheet.vue";
import PlayerNav from "@/components/PlayerNav.vue";
import PlayerMenu from "@/components/PlayerMenu.vue";
import PlayerNotes from "@/components/PlayerNotes.vue";
import RoundList from "@/components/RoundList.vue";
import SkipBanner from "@/components/SkipBanner.vue";
import SetTrack from "@/components/SetTrack.vue";
import TimerBar from "@/components/TimerBar.vue";
import { useAdjustPref } from "../composables/useAdjustPref";
import { usePostureUrl } from "../composables/usePostureUrl";
import { leavePlayer, returnTo } from "../composables/useBack";
import { useConseilPrefs } from "../composables/useConseilPrefs";
import { SKIP_END_GRACE_MS, useSessionPlayer } from "../composables/useSessionPlayer";
import { useRoundsView } from "../composables/useRoundsView";
import { useSignals } from "../composables/useSignals";
import { useVoice } from "../composables/useVoice";
import { appDeps, useAppStore } from "../stores/app";
import { useCelebrationStore } from "../stores/celebration";

const store = useAppStore();
const route = useRoute();
const router = useRouter();
const player = useSessionPlayer(appDeps.db);
const signals = useSignals();
const voice = useVoice();
const celebration = useCelebrationStore();
const wake = useWakeLock();

/** « Passé : … » s'efface seul (lot 20) : le temps de poser une note, pas plus. */
const SKIP_SHOWN_MS = 6000;
const skipShown = ref(false);
const skipTimer = useTimeoutFn(() => (skipShown.value = false), SKIP_SHOWN_MS, {
  immediate: false,
});
watch(
  () => player.lastSkip.value,
  (skip) => {
    skipShown.value = skip !== null;
    if (skip) skipTimer.start();
    else skipTimer.stop();
  },
);

const ready = ref(false);
const menuOpen = ref(false);
const adjustOpen = ref(false);
const notesOpen = ref(false);
/** Note ouverte : sur l'exercice en cours (ⓘ) ou sur l'étape passée. */
const noteFor = ref<{ step: number } | null>(null);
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

/** Mesure d'un temps ouverte sur l'étape de test : fond et panneau du lecteur. */
const measuring = ref(false);
watch(
  () => state.value?.stepIndex,
  () => (measuring.value = false),
);

/** Phase en tours (lot 20) : la liste du tour, ou l'exercice en grande image (Paramètres). */
const roundsPref = useRoundsView();
const round = computed(() => (state.value ? roundView(plan.value, state.value) : null));
const listMode = computed(() => round.value !== null && roundsPref.value === "liste");
const roundLeft = computed(() =>
  state.value ? leftText(roundsLeft(plan.value, state.value, player.remaining.value)) : "",
);
/** Au-dessus du chiffre de la liste : l'état, sinon le côté. */
const roundLabel = computed(() => {
  if (paused.value) return "En pause";
  switch (seg.value?.kind) {
    case "rest":
      return "Repos";
    case "prep":
      return "Prêt";
    case "switch":
      return "Changer de côté";
    default:
      return side.value?.now ?? "";
  }
});

const tone = computed(() => toneOf(seg.value) ?? "prep");
/** Fond : neutre (chargement, fin), orange au repos, papier à l'exercice ; un test garde son fond d'état. */
const surface = computed(() => {
  if (atEnd.value || !ready.value) return "bg-background";
  if (item.value?.repere) return measuring.value ? "plate player-paper" : "";
  if (listMode.value) return "player-panel";
  return resting.value ? "player-rest" : "plate player-paper";
});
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
/** Retour sur un exercice déjà fait, avant d'en refaire une série. */
const alreadyDone = computed(() => {
  const s = state.value;
  return (
    !!s &&
    isComplete(plan.value, s, s.stepIndex) &&
    !item.value?.segments.slice(0, s.segmentIndex).some((g) => g.kind === "work")
  );
});
/** « Série 1 sur 2 » ; rien pour une seule série ni entre deux (« Ensuite » le dit). */
const setLine = computed(() => {
  const s = state.value;
  const sets = item.value?.segments.find((g) => g.kind === "work")?.sets ?? 1;
  if (!s || resting.value) return null;
  return setText(
    seg.value?.kind === "work" ? seg.value.set : (s.setsDone[s.stepIndex] ?? 0) + 1,
    sets,
  );
});
const sets = computed(() => {
  const s = state.value;
  if (!s || !item.value) return [];
  return setTrack(
    item.value.segments,
    s.segmentIndex,
    alreadyDone.value ? s.setsDone[s.stepIndex] : 0,
  );
});
const next = computed(() => (state.value ? upcoming(plan.value, state.value) : null));
/** Ce que la série suivante demande : l'exercice en cours, ou l'étape suivante. */
const nextStep = computed(() =>
  next.value?.kind === "step" ? next.value.step : next.value ? item.value : undefined,
);
const nextDose = computed(() => {
  const p = item.value;
  // Entre deux exercices d'un tour, la pause appartient déjà à celui qui vient : sa dose.
  if (p?.round && resting.value)
    return doseText({
      detail: p.step.detail,
      dose: p.dose,
      base: p.step.dose,
      adjusted: p.adjusted,
    });
  return upcomingDose(next.value);
});
/** Grande image d'un tour : l'exercice d'après, annoncé pendant l'effort. */
const nextInRound = computed(() => {
  const p = state.value && item.value?.round ? plan.value[state.value.stepIndex + 1] : undefined;
  return p ? stepName(p) : null;
});
/** L'exercice montré : au repos, celui qui vient (même place, même taille que pendant l'effort). */
const shown = computed(() => (resting.value && nextStep.value ? nextStep.value : item.value));
const cues = computed(() => shown.value?.exo?.cues ?? []);
const variants = computed(() => shown.value?.exo?.variants ?? []);
/** Réglage : « Ajuster la dose » au menu. */
const adjustPref = useAdjustPref();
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
 * Relevé de la dernière fois pour l'étape de test (hors « Je ne sais pas » / passé : valeur 0).
 * Jours d'avant la séance seulement : la réponse de ce bilan, revue par « Précédent », n'en est pas une.
 */
const testLast = computed(() => {
  const repere = testStep.value?.repere;
  const date = row.value?.date ?? store.today;
  const level = repere ? levels([repere], store.journal, date)[0] : undefined;
  return level && level.releve.value > 0 ? level.releve : null;
});
const track = computed(() => {
  if (testAt.value) return stepTrack(testAt.value.total, testAt.value.n - 1);
  if (round.value) return stepTrack(round.value.of, round.value.n - 1);
  if (!state.value) return [];
  const { n, of } = exerciseAt(plan.value, state.value.stepIndex);
  return stepTrack(of, n - 1);
});
const ring = computed(() => ringFraction(seg.value, player.remaining.value));
/** Clé du segment : un nouveau segment repart plein sans animer le retour. */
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
  if (!item.value || !state.value) return "";
  const r = item.value.round;
  if (r) return positionText(`Tour ${r.n} sur ${r.of}`, r.index, r.size);
  const { n, of } = exerciseAt(plan.value, state.value.stepIndex);
  return positionText(item.value.phase, n - 1, of);
});
const live = computed(() => (ready.value ? announce(item.value, seg.value) : ""));

const posture = computed(() => shown.value?.exo?.postures[0]);
const postureUrl = usePostureUrl(appDeps.db, () => posture.value?.image);
/** La plaque est toujours réservée (lot 19d) : sans posture, l'icône du type tient la place. */
const plateIcon = computed(() => seanceIcon(shown.value?.exo?.type));
/** « Précédent » éteint à la première étape. */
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
  if (s.kind === "rest" && !listMode.value)
    return { text: "Passer le repos", run: () => player.send({ type: "skipRest" }) };
  return { text: "Pause", run: () => player.send({ type: "pause" }) };
});

/** Icône du rond : pause en marche, lecture pour démarrer ou reprendre ; sinon la coche. */
const primaryIcon = computed(() => {
  const t = primary.value?.text;
  if (t === "Pause") return "pause";
  return t === "Démarrer" || t === "Reprendre" ? "play" : undefined;
});

/** Premier geste : son débloqué, écran gardé allumé (un refus ne bloque rien). */
async function gesture(): Promise<void> {
  signals.unlock();
  if (wake.isSupported.value && !wake.isActive.value) {
    await wake.request("screen").catch(() => undefined);
  }
}

/** Série faite : le rond se coche un instant, puis l'écran passe à la suite. */
const checked = ref(false);
let checkTimer: ReturnType<typeof setTimeout> | null = null;
/** Fin de la coche, ou départ avant la fin : la série compte, une seule fois. */
async function settleCheck(): Promise<void> {
  if (checkTimer !== null) clearTimeout(checkTimer);
  checkTimer = null;
  if (!checked.value) return;
  checked.value = false;
  await player.send({ type: "primary" });
}

async function onPrimary(): Promise<void> {
  if (checked.value) return;
  void gesture();
  const manual = seg.value?.kind === "work" && seg.value.mode === "manual" && !paused.value;
  if (!manual || appDeps.checkMs === 0) return primary.value?.run();
  checked.value = true;
  checkTimer = setTimeout(() => void settleCheck(), appDeps.checkMs);
}

/** Ouvrir ☰ met en pause ; refermer sans choix relance si ça tournait. */
let resumeOnClose = false;
async function holdFor(open: () => void): Promise<void> {
  void gesture();
  await settleCheck();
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
  if (checked.value) return;
  void gesture();
  // Liste du tour : pendant la pause, « Suiv. » commence l'exercice qui attend.
  if (listMode.value && resting.value) {
    if (paused.value) await player.send({ type: "resume" });
    await player.send({ type: "skipRest" });
    return;
  }
  await player.send({ type: "skip" });
}

function openNote(step: number): void {
  void holdFor(() => (noteFor.value = { step }));
}

/** Notes des exercices déjà vus, celui d'à présent compris (••• → « Toute la séance »). */
const noteItems = computed(() =>
  stepGroups(plan.value)
    .map((at) => at[0]!)
    .filter((step) => step <= (state.value?.stepIndex ?? 0))
    .map((step) => ({
      step,
      label: plan.value[step]!.step.label,
      note: state.value?.notes?.[step]?.note ?? "",
      pain: state.value?.notes?.[step]?.pain ?? null,
    })),
);

function onNoteSave(n: StepNote): void {
  const step = noteFor.value?.step;
  if (step === undefined) return;
  void player.send({ type: "note", step, note: n });
}

/** Note écrite dans le menu : celle de l'exercice en cours ; une douleur déjà notée reste. */
function onMenuNote(note: string): void {
  const s = state.value;
  if (!s) return;
  const pain = s.notes?.[s.stepIndex]?.pain;
  void player.send({
    type: "note",
    step: s.stepIndex,
    note: { note, ...(pain != null && { pain }) },
  });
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

/** Un tour de plus, décidé sur le moment ; le minuteur reprend à la fermeture du menu. */
async function onAddRound(): Promise<void> {
  if (!state.value) return;
  const next = addRound(plan.value, state.value);
  await player.replace(next.plan, next.state);
}

const answerFailed = ref(false);

/** « Valider » (valeur) ou « Passer » (`null`) sur un test : relevé écrit aussitôt. */
async function onAnswer(value: number | null, amount?: number, sides?: Sides): Promise<void> {
  void gesture();
  answerFailed.value = false;
  try {
    await player.answerTest(value, amount, sides);
  } catch {
    // Écriture refusée : on reste sur le test, « Valider » réessaie.
    answerFailed.value = true;
  }
}

async function onPrevious(): Promise<void> {
  if (checked.value) return;
  void gesture();
  resumeOnClose = false; // l'étape repart à son début : rien à relancer.
  await player.send({ type: "previous" });
}

async function onRestart(): Promise<void> {
  void gesture();
  resumeOnClose = false;
  await player.send({ type: "restart" });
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
/**
 * Voix (Paramètres) : une phrase par segment, dite une seule fois. Elle se tait en pause, sous une
 * feuille ouverte et à la fin ; les bips ne l'attendent pas.
 */
const talking = computed(() => ready.value && !paused.value && !holding.value && !atEnd.value);
let spokenKey = "";
watch([talking, ringKey], ([on, key]) => {
  if (!on) return voice.hush();
  if (key === spokenKey || !state.value) return;
  spokenKey = key;
  voice.say(spokenLine(plan.value, state.value));
});
watch(atEnd, (end) => {
  if (end) void wake.release().catch(() => undefined);
});

onBeforeRouteLeave(async () => {
  await settleCheck();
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
    :class="surface"
    :style="{ backgroundColor: surface ? undefined : `var(--state-${tone})` }"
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
        undoable
        :label="player.lastSkip.value.label"
        @undo="player.undoSkip()"
        @note="openNote(player.lastSkip.value.step)"
      />
      <p v-else class="m-auto text-lg text-muted-foreground">Enregistrement…</p>
    </section>

    <div v-else-if="listMode && round" class="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
      <RoundList
        :view="round"
        :left="roundLeft"
        :label="roundLabel"
        :clock="timed ? clock : (startDigits ?? '')"
        :dim="paused || !timed"
        :resting="resting"
        :ring="ring"
        :caution="item?.caution ?? false"
        @menu="holdFor(() => (menuOpen = true))"
      >
        <div class="absolute right-4 bottom-full left-16 z-10 mb-2 flex justify-end">
          <SkipBanner
            v-if="player.lastSkip.value && skipShown"
            :label="player.lastSkip.value.label"
            @note="openNote(player.lastSkip.value.step)"
          />
        </div>
        <PlayerNav
          :text="primary?.text ?? ''"
          :icon="primaryIcon"
          :checked="checked"
          :first="first"
          :skip-label="resting ? 'Suivant : passer le repos' : undefined"
          @previous="onPrevious"
          @primary="onPrimary"
          @skip="onSkip"
        />
      </RoundList>
    </div>

    <div v-else class="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
      <div
        v-if="testStep"
        class="flex shrink-0 flex-col gap-1 px-4 pt-[max(0.25rem,env(safe-area-inset-top))]"
      >
        <div class="flex min-h-12 items-center gap-1">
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

      <!-- Exercice et repos : frise courte et position à gauche, ⓘ (ou le menu au repos) à droite. -->
      <div
        v-else
        class="flex shrink-0 items-center gap-4 px-4 pt-[max(0.25rem,env(safe-area-inset-top))]"
      >
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <ol class="flex max-w-48 gap-[3px]" aria-hidden="true" data-testid="track">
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
          <p class="truncate text-base text-muted-foreground tabular-nums" data-testid="where">
            {{ where }}
          </p>
        </div>
        <Button
          v-if="resting"
          variant="ghost"
          class="-mr-2 size-12 shrink-0 p-0 hover:bg-transparent"
          aria-label="Menu de la séance"
          aria-haspopup="dialog"
          @click="holdFor(() => (menuOpen = true))"
        >
          <Ellipsis class="size-6" aria-hidden="true" />
        </Button>
        <Button
          v-else
          variant="ghost"
          class="-mr-2 size-12 shrink-0 p-0 hover:bg-transparent"
          data-testid="hints-toggle"
          aria-label="Consignes et conseils"
          :aria-expanded="showHints"
          :aria-controls="showHints ? 'player-hints' : undefined"
          @click="showHints = !showHints"
        >
          <component :is="showHints ? X : Info" class="size-7" aria-hidden="true" />
        </Button>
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
        :sides="state?.tests?.[testStep.step.id]?.sides ?? null"
        :current="testLast?.value ?? null"
        :last="testLast"
        :held="holding"
        :can-go-back="!first"
        @answer="onAnswer"
        @previous="onPrevious"
        @measuring="measuring = $event"
        @note="state && openNote(state.stepIndex)"
      />
      <!-- Repos (lot 20) : l'écran bascule en orange, sans image ni panneau ; le chiffre et la suite. -->
      <section
        v-else-if="resting"
        class="flex min-h-0 flex-1 flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        data-testid="rest"
      >
        <div
          :key="`t${ringKey}`"
          class="player-pulse flex min-h-0 flex-1 flex-col items-center justify-center text-center"
        >
          <p class="text-xl font-semibold" data-testid="label">
            {{ paused ? "En pause" : "Repos" }}
          </p>
          <p
            role="timer"
            class="player-rest-timer"
            :class="{ 'opacity-40': paused }"
            data-testid="timer"
          >
            {{ clock }}
          </p>
          <div class="mt-8 flex w-full flex-col items-center gap-1" data-testid="upcoming">
            <p class="text-base">Ensuite</p>
            <h1 class="line-clamp-2 text-2xl leading-tight font-bold" data-testid="name">
              {{ shown ? stepName(shown) : "" }}
            </h1>
            <p v-if="nextDose" class="text-lg first-letter:uppercase" data-testid="upcoming-dose">
              {{ nextDose }}
            </p>
            <p v-if="next?.kind === 'step' && kitOf(next.step)" class="text-base">
              À prévoir : {{ kitOf(next.step) }}
            </p>
          </div>
          <p
            v-if="shown?.caution"
            class="mt-4 flex items-center gap-2 text-base font-semibold"
            data-testid="caution"
          >
            <TriangleAlert class="size-5 shrink-0" aria-hidden="true" />
            <span>Passer à la moindre douleur</span>
          </p>
        </div>
        <div class="grid shrink-0 grid-cols-[1fr_1fr_1.4fr] gap-2" data-testid="actions">
          <Button
            variant="outline"
            size="xl"
            class="min-h-16 bg-transparent px-2 text-lg tabular-nums hover:bg-transparent"
            :disabled="paused"
            @click="player.send({ type: 'restDelta', seconds: -15 })"
          >
            −15 s
          </Button>
          <Button
            variant="outline"
            size="xl"
            class="min-h-16 bg-transparent px-2 text-lg tabular-nums hover:bg-transparent"
            :disabled="paused"
            @click="player.send({ type: 'restDelta', seconds: 15 })"
          >
            +15 s
          </Button>
          <Button
            v-if="primary"
            size="primary-action"
            class="min-h-16 text-lg"
            :aria-label="paused ? undefined : primary.text"
            data-testid="primary"
            @click="onPrimary"
          >
            {{ paused ? primary.text : "Passer" }}
          </Button>
        </div>
      </section>

      <template v-else>
        <main
          class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-3"
          data-testid="stage"
        >
          <!-- Image à hauteur fixe, à même le papier ; les consignes (ⓘ) prennent sa place. -->
          <div class="player-plate-box" data-stable="image" data-testid="posture">
            <div
              v-if="showHints"
              id="player-hints"
              class="flex size-full flex-col gap-2 overflow-y-auto rounded-lg bg-surface-2 p-3"
              data-testid="hints"
            >
              <p
                class="text-lg font-semibold first-letter:uppercase empty:hidden"
                data-testid="dose"
              >
                <DoseText
                  :detail="item?.step.detail"
                  :dose="item?.dose"
                  :base="item?.step.dose"
                  :adjusted="item?.adjusted ?? false"
                />
              </p>
              <ul
                v-if="cues.length"
                class="flex list-disc flex-col gap-0.5 pl-5 text-lg"
                data-testid="cues"
              >
                <li v-for="c in cues" :key="c"><CueText :cue="c" /></li>
              </ul>
              <div v-if="variants.length" data-testid="variants">
                <h2 class="section-label">Variantes</h2>
                <ul class="flex list-disc flex-col gap-0.5 pl-5 text-lg">
                  <li v-for="(v, i) in variants" :key="i"><CueText :cue="v" /></li>
                </ul>
              </div>
              <ConseilList :lines="conseils" clamp />
              <Button
                variant="outline"
                size="xl"
                class="mt-auto shrink-0"
                data-testid="hint-note"
                @click="state && openNote(state.stepIndex)"
              >
                {{
                  state?.notes?.[state.stepIndex]?.note ? "Modifier la note" : "Ajouter une note"
                }}
              </Button>
            </div>
            <div v-else class="flex size-full items-center justify-center">
              <img
                v-if="postureUrl"
                :src="postureUrl"
                :alt="posture?.label ?? ''"
                class="size-full object-contain object-bottom"
              />
              <component
                :is="plateIcon"
                v-else
                class="size-16 text-muted-foreground"
                aria-hidden="true"
                data-testid="plate-icon"
              />
            </div>
          </div>

          <!-- Le nom, collé à son image ; la dose est dans les infos (ⓘ), l'état en cours dans le panneau. -->
          <div class="flex shrink-0 flex-col items-center gap-1 text-center" data-stable="info">
            <h1
              class="line-clamp-2 h-15 w-full text-2xl leading-tight font-bold text-balance"
              data-stable="nom"
              data-testid="name"
            >
              {{ shown ? stepName(shown) : "" }}
            </h1>
          </div>
        </main>

        <!-- Panneau sombre : l'état en cours, le chiffre, la barre, les commandes ; hauteurs fixes. -->
        <div class="relative shrink-0">
          <!-- Quelques secondes, du côté de « Suiv. » ; « Préc. » revient sur l'étape. -->
          <div class="absolute right-4 bottom-full left-16 z-10 mb-2 flex justify-end">
            <SkipBanner
              v-if="player.lastSkip.value && skipShown"
              :label="player.lastSkip.value.label"
              @note="openNote(player.lastSkip.value.step)"
            />
          </div>
          <footer
            class="player-panel flex w-full flex-col overflow-hidden rounded-t-3xl pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            data-testid="panel"
          >
            <!-- Avertissement de prudence : bandeau en haut du panneau, jamais rogné ni défilé. -->
            <p
              v-if="shown?.caution"
              class="player-caution flex w-full shrink-0 items-center justify-center gap-2 px-6 py-2 text-base font-semibold"
              data-testid="caution"
            >
              <TriangleAlert class="size-5 shrink-0 text-state-caution" aria-hidden="true" />
              <span>Passer à la moindre douleur</span>
            </p>

            <div class="flex flex-col px-4 pt-1">
              <!-- L'état en cours : série et côté, ou la suite entre deux tenus. -->
              <div
                class="relative flex h-12 flex-col items-center justify-center gap-1 px-11"
                data-stable="pastilles"
              >
                <p
                  v-if="next"
                  class="max-w-full truncate text-lg leading-6 font-semibold"
                  data-testid="upcoming"
                >
                  Ensuite :
                  <template v-if="next.kind === 'set'">{{ next.text }}</template>
                  <template v-else>{{ next.step.step.label }}</template>
                </p>
                <p
                  v-else-if="alreadyDone || side || setLine || nextInRound"
                  class="max-w-full truncate text-lg leading-6 font-semibold tabular-nums"
                >
                  <span v-if="alreadyDone" data-testid="already-done">Fait</span>
                  <template v-else-if="side || setLine">
                    <span v-if="side" data-testid="side">{{ side.now }}</span>
                    <template v-if="side && setLine"> · </template>
                    <span v-if="setLine" data-testid="set-tag">{{ setLine }}</span>
                  </template>
                  <span
                    v-else
                    class="font-normal text-player-panel-muted-foreground"
                    data-testid="next-in-round"
                    >Ensuite : {{ nextInRound }}</span
                  >
                </p>
                <SetTrack v-if="sets.length" :states="sets" />
                <Button
                  variant="ghost"
                  class="absolute top-0 -right-2 size-12 p-0 hover:bg-player-panel-foreground/15 hover:text-player-panel-foreground"
                  aria-label="Menu de la séance"
                  aria-haspopup="dialog"
                  @click="holdFor(() => (menuOpen = true))"
                >
                  <Ellipsis class="size-6" aria-hidden="true" />
                </Button>
              </div>

              <!-- Zone chiffre : un seul gabarit (libellé, chiffres à police unique, barre réservée). -->
              <div
                :key="`t${ringKey}`"
                class="player-pulse flex flex-col items-center text-center"
                data-stable="chiffre-zone"
              >
                <p
                  class="flex h-6 items-center gap-2 text-base font-semibold tracking-widest text-player-panel-muted-foreground"
                >
                  <span v-if="timed" data-testid="label">{{ label }}</span>
                  <span v-else-if="reps">RÉPÉTITIONS</span>
                  <span v-else-if="paused" data-testid="paused">EN PAUSE</span>
                  <span v-if="reps?.range" class="font-normal tracking-normal">{{
                    reps.range
                  }}</span>
                </p>
                <p
                  v-if="timed"
                  role="timer"
                  class="player-timer"
                  :class="{ 'opacity-40': paused }"
                  data-stable="chiffre"
                  data-chiffre="minuteur"
                  data-testid="timer"
                >
                  {{ clock }}
                </p>
                <p
                  v-else-if="startDigits"
                  class="player-timer opacity-40"
                  aria-hidden="true"
                  data-stable="chiffre"
                  data-chiffre="avant"
                  data-testid="start-clock"
                >
                  {{ startDigits }}
                </p>
                <p
                  v-else-if="reps"
                  class="player-timer"
                  :class="{ 'opacity-40': paused }"
                  data-stable="chiffre"
                  data-chiffre="reps"
                  data-testid="reps"
                >
                  {{ reps.big }}
                </p>
                <p
                  v-else
                  class="player-timer invisible"
                  aria-hidden="true"
                  data-stable="chiffre"
                  data-chiffre="vide"
                >
                  0
                </p>
                <div class="my-3 h-2.5 w-full" data-stable="barre">
                  <TimerBar
                    v-if="timed && ring !== null"
                    :key="ringKey"
                    :fraction="ring"
                    :frozen="paused"
                  />
                </div>
              </div>

              <!-- « Préc. » · rond · « Suiv. » ; une série se compte en cochant le rond. -->
              <PlayerNav
                :text="primary?.text ?? ''"
                :icon="primaryIcon"
                :checked="checked"
                :first="first"
                @previous="onPrevious"
                @primary="onPrimary"
                @skip="onSkip"
              />
            </div>
          </footer>
        </div>
      </template>
    </div>

    <PlayerMenu
      v-model:open="menuOpen"
      :label="item?.step.label ?? ''"
      :note="(state && state.notes?.[state.stepIndex]?.note) || ''"
      :adjustable="adjustPref && !item?.repere && !item?.round"
      :redoable="!item?.repere"
      :rounds="!!item?.round"
      @stop="stop"
      @redo="onRestart"
      @round="onAddRound"
      @adjust="adjustOpen = true"
      @notes="notesOpen = true"
      @note="onMenuNote"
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
    <PlayerNotes v-model:open="notesOpen" :items="noteItems" @edit="noteFor = { step: $event }" />
    <NoteSheet
      v-model:open="noteOpen"
      :note="(noteFor && state?.notes?.[noteFor.step]?.note) || ''"
      :pain="(noteFor && state?.notes?.[noteFor.step]?.pain) ?? undefined"
      hide-pain
      @save="onNoteSave"
    />
  </div>
</template>
