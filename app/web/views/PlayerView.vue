<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, toRaw, watch } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import { useWakeLock } from "@vueuse/core";
import { Info, Menu, TriangleAlert } from "@lucide/vue";
import { conseilLines } from "../../domain/conseil-lines";
import { formatKit } from "../../domain/kit";
import { plannedDose } from "../../domain/dose-view";
import { isNoChange } from "../../domain/adjust";
import {
  adjustStep,
  currentSegment,
  isAtEnd,
  type PlayerState,
  type StepNote,
} from "../../domain/player";
import type { Dose } from "../../domain/schema";
import { finishedEntry, stoppedEntry } from "../../domain/settle";
import {
  announce,
  formatClock,
  repsView,
  ringFraction,
  segmentLabel,
  sideLabel,
  stepTrack,
  toneOf,
  upcoming,
} from "../../domain/player-view";
import { Button } from "@/components/ui/button";
import AdjustDialog from "@/components/AdjustDialog.vue";
import ConseilList from "@/components/ConseilList.vue";
import DoseText from "@/components/DoseText.vue";
import NoteSheet from "@/components/NoteSheet.vue";
import PlayerMenu from "@/components/PlayerMenu.vue";
import SkipBanner from "@/components/SkipBanner.vue";
import TimerRing from "@/components/TimerRing.vue";
import { usePostureUrl } from "../composables/usePostureUrl";
import { leavePlayer } from "../composables/useBack";
import { useConseilPrefs } from "../composables/useConseilPrefs";
import { SKIP_END_GRACE_MS, useSessionPlayer } from "../composables/useSessionPlayer";
import { useSignals } from "../composables/useSignals";
import { appDeps, useAppStore } from "../stores/app";

const store = useAppStore();
const route = useRoute();
const router = useRouter();
const player = useSessionPlayer(appDeps.db);
const signals = useSignals();
const wake = useWakeLock();

const ready = ref(false);
const menuOpen = ref(false);
const adjustOpen = ref(false);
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
/** Étiquette de série « 1/2 » en coin de l'image ; rien pour une seule série. */
const setTag = computed(() => {
  const s = state.value;
  const sets = item.value?.segments.find((g) => g.kind === "work")?.sets ?? 1;
  if (!s || sets < 2) return null;
  const k = seg.value?.kind === "work" ? seg.value.set : (s.setsDone[s.stepIndex] ?? 0) + 1;
  return `${Math.min(k, sets)}/${sets}`;
});
const next = computed(() => (state.value ? upcoming(plan.value, state.value) : null));
const cues = computed(() => item.value?.exo?.cues.slice(0, 3) ?? []);
const conseilPrefs = useConseilPrefs();
/** Pas de conseil pendant l'aperçu de l'étape suivante ni sans exercice (étape en texte seul). */
const conseils = computed(() => {
  const slug = item.value?.step.slug;
  if (!store.bundle || !slug || next.value) return [];
  return conseilLines(store.bundle.conseils, { exercice: slug }, conseilPrefs.value, {
    caution: item.value?.caution,
    max: 2,
  });
});
/** Consignes et conseils repliés : un bouton les ouvre, chaque étape repart repliée. */
const hintsOpen = ref(false);
const showHints = computed(() => hintsOpen.value);
watch(
  () => state.value?.stepIndex,
  () => (hintsOpen.value = false),
);
// Repos ou changement : l'aperçu de la suite reprend la place.
watch(
  () => next.value !== null,
  (n) => {
    if (n) hintsOpen.value = false;
  },
);
const kitOf = (p: typeof item.value) => (p?.exo ? formatKit(p.exo.equipment, p.exo.place) : "");

const track = computed(() =>
  state.value ? stepTrack(plan.value.length, state.value.stepIndex) : [],
);
const ring = computed(() => ringFraction(seg.value, player.remaining.value));
/** Clé de l'anneau : un nouveau segment repart plein sans animer le retour. */
const ringKey = computed(() =>
  state.value ? `${state.value.stepIndex}-${state.value.segmentIndex}` : "",
);
const side = computed(() => (seg.value?.kind === "work" ? (seg.value.side ?? null) : null));
const where = computed(() =>
  item.value && state.value
    ? `${state.value.stepIndex + 1}/${plan.value.length} · ${item.value.step.label}`
    : "",
);
const live = computed(() => (ready.value ? announce(item.value, seg.value) : ""));

const posture = computed(() => item.value?.exo?.postures[0]);
const postureUrl = usePostureUrl(appDeps.db, () => posture.value?.image);
const nextStep = computed(() => (next.value?.kind === "step" ? next.value.step : undefined));
const nextUrl = usePostureUrl(appDeps.db, () => nextStep.value?.exo?.postures[0]?.image);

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
    return { text: "Passer le repos", run: () => player.send({ type: "skipRest" }) };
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
const holding = computed(() => menuOpen.value || adjustOpen.value || noteOpen.value);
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

async function onPrevious(): Promise<void> {
  resumeOnClose = false; // l'étape repart à son début : rien à relancer.
  await player.send({ type: "previous" });
}

/** Écriture au journal en cours, ou échouée (on reste ici avec « Réessayer »). */
const saving = ref(false);
const failed = ref<null | "finish" | "stop">(null);

/** Brut : IndexedDB ne clone pas les proxys réactifs. */
const rawRow = () => {
  const r = player.session.value;
  return r ? toRaw(r) : null;
};

/** Fin : entrée écrite sans douleur ni note, signal, séance jetée, retour à l'accueil. */
async function finish(): Promise<void> {
  const row = rawRow();
  if (!row || saving.value) return;
  saving.value = true;
  failed.value = null;
  try {
    await store.saveSessionEntry(finishedEntry(row, Date.now()));
    signals.signal();
    await player.discard();
    // leavePlayer : le retour arrière ne rouvre pas le lecteur d'une séance close.
    await leavePlayer(router);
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
  if (!atEnd.value) signals.signal();
});
watch(atEnd, (end) => {
  if (end) void wake.release().catch(() => undefined);
});

onBeforeRouteLeave(async () => {
  await player.leave();
  await wake.release().catch(() => undefined);
});

const slug = computed(() => String(route.params.slug));

/**
 * Le lecteur ne crée jamais de séance : « Commencer » (useStartSession) l'écrit avant d'ouvrir
 * cet écran. Sans séance en cours (retour arrière après la fin, lien direct), on renvoie
 * vers l'aperçu de la séance au lieu d'en démarrer une en silence.
 */
onMounted(async () => {
  if (await player.resume()) {
    const current = player.session.value!.seance;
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
      class="mx-auto flex w-full max-w-xl flex-1 flex-col justify-end gap-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      data-testid="saving"
    >
      <template v-if="failed">
        <p role="alert" class="text-lg font-medium">Enregistrement impossible.</p>
        <Button size="primary-action" data-testid="retry" :disabled="saving" @click="retry">
          Réessayer
        </Button>
      </template>
      <SkipBanner
        v-else-if="player.lastSkip.value"
        :label="player.lastSkip.value.label"
        @undo="player.undoSkip()"
        @note="openNote(player.lastSkip.value.step, false)"
      />
      <p v-else class="m-auto text-xl">Enregistrement…</p>
    </section>

    <div v-else class="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
      <div class="flex flex-col gap-1 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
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
        <div class="flex items-center gap-1">
          <p class="min-w-0 flex-1 truncate text-lg font-semibold" data-testid="where">
            {{ where }}
          </p>
          <Button
            variant="ghost"
            class="size-12 shrink-0 p-0"
            aria-label="Consignes et conseils"
            :aria-expanded="showHints"
            :aria-controls="showHints ? 'player-hints' : undefined"
            @click="hintsOpen = !hintsOpen"
          >
            <Info class="size-6" aria-hidden="true" />
          </Button>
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
      </div>

      <main class="flex min-h-0 flex-1 flex-col gap-2 px-4 pt-1">
        <div class="shrink-0">
          <h1 class="sr-only">{{ item?.step.label }}</h1>
          <p class="text-base text-player-muted">
            <DoseText
              :detail="item?.step.detail"
              :dose="item?.dose"
              :base="item?.step.dose"
              :adjusted="item?.adjusted ?? false"
            />
          </p>
        </div>

        <div
          class="relative flex min-h-[22dvh] flex-1 flex-col items-center justify-center"
          data-testid="posture"
        >
          <p
            v-if="setTag && !showHints"
            class="absolute top-0 right-0 rounded-md border border-border bg-background/70 px-2 py-0.5 text-lg font-semibold tabular-nums"
            data-testid="set-tag"
          >
            {{ setTag }}
          </p>
          <div
            v-if="showHints"
            id="player-hints"
            class="flex max-h-full min-h-0 w-full flex-col gap-2 self-stretch overflow-y-auto rounded-lg bg-surface/60 p-3"
            data-testid="hints"
          >
            <ul
              v-if="cues.length && !next"
              class="flex list-disc flex-col gap-0.5 pl-5 text-lg"
              data-testid="cues"
            >
              <li v-for="c in cues" :key="c">{{ c }}</li>
            </ul>
            <ConseilList :lines="conseils" clamp />
            <Button
              variant="outline"
              size="xl"
              class="mt-auto shrink-0"
              data-testid="hint-note"
              @click="state && openNote(state.stepIndex, true)"
            >
              Ajouter une note
            </Button>
          </div>
          <img
            v-else-if="postureUrl"
            :src="postureUrl"
            :alt="posture?.label ?? ''"
            class="min-h-0 w-full flex-1 object-contain"
          />
        </div>

        <div
          v-if="timed && ring !== null"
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
              data-testid="timer"
            >
              {{ clock }}
            </p>
          </TimerRing>
        </div>
        <div v-else-if="timed" class="flex shrink-0 flex-col items-center">
          <p class="text-xl font-semibold tracking-widest" data-testid="label">{{ label }}</p>
          <p
            role="timer"
            class="player-timer"
            :class="{ 'opacity-40': paused }"
            data-testid="timer"
          >
            {{ clock }}
          </p>
        </div>
        <div v-else-if="reps" class="flex shrink-0 flex-col items-center">
          <p class="player-timer" data-testid="reps">{{ reps.big }}</p>
          <p class="text-xl font-semibold tracking-widest">RÉPÉTITIONS</p>
          <p v-if="reps.range" class="text-lg text-player-muted">{{ reps.range }}</p>
        </div>
        <p v-else-if="paused" class="shrink-0 text-center text-xl font-semibold tracking-widest">
          EN PAUSE
        </p>
        <div v-if="seg?.kind === 'rest' && !paused" class="flex shrink-0 justify-center gap-6">
          <Button
            variant="outline"
            size="xl"
            class="min-w-24 text-base tabular-nums"
            @click="player.send({ type: 'restDelta', seconds: -15 })"
          >
            −15 s
          </Button>
          <Button
            variant="outline"
            size="xl"
            class="min-w-24 text-base tabular-nums"
            @click="player.send({ type: 'restDelta', seconds: 15 })"
          >
            +15 s
          </Button>
        </div>

        <div v-if="side" class="flex shrink-0 items-center justify-center gap-4">
          <p class="flex gap-2 text-lg font-bold" data-testid="side">
            <span class="sr-only">{{ sideLabel(side) }}</span>
            <span
              v-for="s in ['G', 'D'] as const"
              :key="s"
              class="rounded-full border-2 px-3.5 py-0.5"
              :class="s === side ? 'border-foreground' : 'border-player-muted text-player-muted'"
              :data-side="s"
              :data-on="s === side ? 'true' : 'false'"
              aria-hidden="true"
              >{{ s }}</span
            >
          </p>
        </div>

        <div
          v-if="next"
          class="flex w-full shrink-0 items-center gap-3 text-left text-lg"
          data-testid="upcoming"
        >
          <img
            v-if="nextUrl"
            :src="nextUrl"
            alt=""
            class="size-14 shrink-0 rounded-md bg-background/40 object-contain"
          />
          <p class="min-w-0">
            <span class="font-semibold">À suivre : </span>
            <template v-if="next.kind === 'set'">{{ next.text }}</template>
            <template v-else>
              {{ next.step.step.label }}
              <span v-if="kitOf(next.step)" class="block text-base text-player-muted">
                À prévoir : {{ kitOf(next.step) }}
              </span>
            </template>
          </p>
        </div>

        <p
          v-if="item?.caution"
          class="flex w-full shrink-0 items-center justify-center gap-2 rounded-lg border-2 border-state-caution px-3 py-1 text-base font-semibold"
          data-testid="caution"
        >
          <TriangleAlert class="size-5 shrink-0 text-state-caution" aria-hidden="true" />
          <span>Passer à la moindre douleur</span>
        </p>
      </main>

      <footer class="flex flex-col gap-4 px-4 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <SkipBanner
          v-if="player.lastSkip.value"
          :label="player.lastSkip.value.label"
          @undo="player.undoSkip()"
          @note="openNote(player.lastSkip.value.step, false)"
        />
        <Button v-if="primary" size="primary-action" data-testid="primary" @click="onPrimary">
          {{ primary.text }}
        </Button>
        <Button variant="ghost" size="xl" class="px-2 text-base" @click="onSkip">Passer</Button>
      </footer>
    </div>

    <PlayerMenu
      v-model:open="menuOpen"
      :sound="signals.sound.value"
      :vibration="signals.vibration.value"
      @stop="stop"
      @adjust="adjustOpen = true"
      @previous="onPrevious"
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
    <NoteSheet
      v-model:open="noteOpen"
      :note="(noteFor && state?.notes?.[noteFor.step]?.note) || ''"
      :pain="(noteFor && state?.notes?.[noteFor.step]?.pain) ?? undefined"
      :offer-skip="noteFor?.offerSkip ?? false"
      @save="onNoteSave"
      @skip="onNoteSkip"
    />
  </div>
</template>
