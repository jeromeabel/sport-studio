<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import { useWakeLock } from "@vueuse/core";
import { ChevronDown, TriangleAlert } from "@lucide/vue";
import { conseilLines } from "../../domain/conseil-lines";
import { formatKit } from "../../domain/kit";
import { buildImprevuEntry, imprevuOptions, type ImprevuOption } from "../../domain/imprevu";
import {
  currentSegment,
  imprevuProgress,
  isAtEnd,
  toSeanceEntry,
  type PlayerState,
} from "../../domain/player";
import { heldCounts, heldLine } from "../../domain/held";
import { painLine, sessionFacts } from "../../domain/session-end";
import {
  announce,
  formatClock,
  repsView,
  ringFraction,
  segmentLabel,
  setInfo,
  sideLabel,
  stepTrack,
  toneOf,
  upcoming,
} from "../../domain/player-view";
import type { ImprevuReason, SkipReason } from "../../domain/journal";
import { dayOf, isPrincipalSeance } from "../../domain/week";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import ConseilList from "@/components/ConseilList.vue";
import DoseText from "@/components/DoseText.vue";
import ImprevuSheet from "@/components/ImprevuSheet.vue";
import PainScale from "@/components/PainScale.vue";
import SkipSheet from "@/components/SkipSheet.vue";
import TimerRing from "@/components/TimerRing.vue";
import { usePostureUrl } from "../composables/usePostureUrl";
import { useConseilPrefs } from "../composables/useConseilPrefs";
import { useSessionPlayer } from "../composables/useSessionPlayer";
import { useSignals } from "../composables/useSignals";
import { useStartSession } from "../composables/useStartSession";
import { appDeps, useAppStore } from "../stores/app";

const store = useAppStore();
const route = useRoute();
const router = useRouter();
const player = useSessionPlayer(appDeps.db);
const signals = useSignals();
const wake = useWakeLock();

const ready = ref(false);
const imprevuOpen = ref(false);
const confirmFinish = ref(false);
const skipOpen = ref(false);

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
const set = computed(() => (state.value ? setInfo(plan.value, state.value) : null));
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
const hasHints = computed(
  () => (cues.value.length > 0 && !next.value) || conseils.value.length > 0,
);
const showHints = computed(() => hintsOpen.value && hasHints.value);
watch(
  () => state.value?.stepIndex,
  () => (hintsOpen.value = false),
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
    ? `${item.value.phase} · étape ${state.value.stepIndex + 1}/${plan.value.length}`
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

/** Ouvrir le menu ou « Passer » met en pause ; refermer sans choix relance si ça tournait. */
let resumeOnClose = false;
async function holdFor(open: () => void): Promise<void> {
  void gesture();
  resumeOnClose = running.value;
  if (resumeOnClose) await player.send({ type: "pause" });
  open();
}
async function release(): Promise<void> {
  if (resumeOnClose && state.value && !state.value.finished) {
    await player.send({ type: "resume" });
  }
  resumeOnClose = false;
}

watch(skipOpen, (open) => {
  if (!open) void release();
});
/** La feuille cède la place à la confirmation de « Terminer » sans relancer entre les deux. */
watch(imprevuOpen, (open) => {
  if (!open && !confirmFinish.value) void release();
});
watch(confirmFinish, (open) => {
  if (!open && !imprevuOpen.value) void release();
});
function askFinish(): void {
  confirmFinish.value = true;
  imprevuOpen.value = false;
}
function backToSheet(): void {
  imprevuOpen.value = true;
  confirmFinish.value = false;
}

async function onSkip(choice: { reason: SkipReason; pain?: number }) {
  resumeOnClose = false; // `skip` clôt la pause ; l'étape suivante démarre normalement.
  await player.send({ type: "skip", ...choice });
}

async function finish(): Promise<void> {
  resumeOnClose = false;
  await player.send({ type: "finish" });
  confirmFinish.value = false;
}

/** Imprévu pendant la séance : choix proposés pour la séance du lecteur, datés de sa date. */
const imprevuState = computed(() => {
  const r = row.value;
  return r ? imprevuProgress(r.plan, r.state) : null;
});
const optionsFor = (reason: ImprevuReason): ImprevuOption[] => {
  const r = row.value;
  const b = store.bundle;
  if (!r || !b) return [];
  const pain = imprevuState.value?.pain;
  return imprevuOptions({
    bundle: b,
    date: r.date,
    today: store.today,
    seance: r.seance,
    reason,
    // Séance reprise un autre jour : hors programme (seulement laisser tomber ou repos).
    inProgramme: r.date === store.today && isPrincipalSeance(b, r.date, store.journal, r.seance),
    entries: store.journal,
    painOver3: pain !== undefined && pain > 3,
  });
};

const starter = useStartSession();

/** Un choix clôt la séance sans l'enregistrer ; l'imprévu garde l'avancement et la douleur. */
async function chooseImprevu(c: { reason: ImprevuReason; option: ImprevuOption }): Promise<void> {
  const r = row.value;
  const kept = imprevuState.value; // { progress, pain? }
  if (!r || !kept) return;
  resumeOnClose = false; // la séance s'arrête : rien à relancer à la fermeture de la feuille.
  await store.addEntry(
    buildImprevuEntry({
      date: r.date,
      seance: r.seance,
      reason: c.reason,
      option: c.option,
      ...(r.programme !== undefined && r.week !== null && { programme: r.programme, week: r.week }),
      ...kept,
    }),
  );
  await player.discard();
  await router.replace({ name: "home" });
  if (c.option.choice === "replaced")
    await starter.request(c.option.replacement, dayOf(r.date), { replaces: r.seance });
}

const endPain = ref<number | null>(null);
const endNote = ref("");
const confirmAbandon = ref(false);
const saving = ref(false);
const saveError = ref(false);
const endPainLine = computed(() => (endPain.value === null ? null : painLine(endPain.value)));

/** L'entrée telle qu'elle serait écrite : sert aux faits affichés comme à l'enregistrement. */
function buildEntry(pain: number) {
  const r = row.value!;
  return toSeanceEntry(r.plan, r.state, {
    // Même id à chaque essai : un nouvel essai écrase, il ne duplique pas.
    id: `${r.seance}-${r.state.startedAt}`,
    seance: r.seance,
    date: r.date,
    ...(r.programme !== undefined ? { programme: r.programme } : {}),
    ...(r.week !== null ? { week: r.week } : {}),
    ...(r.replaces !== undefined ? { replaces: r.replaces } : {}),
    pain,
    note: endNote.value.trim(),
    now: Date.now(),
  });
}
const facts = computed(() => (row.value && atEnd.value ? sessionFacts(buildEntry(0)) : ""));
/** Bilan factuel : jours tenus, la séance qui va être enregistrée comprise. */
const held = computed(() => {
  if (!row.value || !atEnd.value) return null;
  const entry = buildEntry(0);
  const entries = [...store.journal.filter((e) => e.id !== entry.id), entry];
  return heldLine(heldCounts({ bundle: store.bundle, entries, today: store.today }));
});

async function save(): Promise<void> {
  if (endPain.value === null || !row.value || saving.value) return;
  saving.value = true;
  try {
    saveError.value = false;
    await store.addEntry(buildEntry(endPain.value));
    await player.discard();
    // replace : le retour arrière ne rouvre pas le lecteur d'une séance close.
    await router.replace({ name: "home" });
  } catch {
    saveError.value = true;
  } finally {
    saving.value = false;
  }
}

async function abandon(): Promise<void> {
  confirmAbandon.value = false;
  await player.discard();
  await router.replace({ name: "home" });
}

watch(player.countdown, (n) => {
  if (n !== null) signals.tick();
});
watch(player.segmentEnds, () => signals.signal());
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
 * cet écran. Sans séance en cours (retour arrière après Enregistrer, lien direct), on renvoie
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
  const q = route.query.day;
  await router.replace({
    name: "seance",
    params: { slug: slug.value },
    ...(typeof q === "string" ? { query: { day: q } } : {}),
  });
});
</script>

<template>
  <div
    class="player-surface fixed inset-0 flex flex-col text-foreground"
    :style="{ backgroundColor: atEnd || !ready ? undefined : `var(--state-${tone})` }"
    :data-tone="tone"
    data-testid="player"
  >
    <p class="sr-only" aria-live="polite" data-testid="live">{{ live }}</p>

    <p v-if="!ready" class="m-auto text-xl">Chargement…</p>

    <section
      v-else-if="atEnd"
      class="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col gap-5 overflow-y-auto px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-6"
      data-testid="end"
    >
      <div class="flex flex-col gap-2 px-1">
        <h1 class="font-display text-[32px] leading-tight font-semibold">Séance terminée</h1>
        <p class="text-lg text-muted-foreground" data-testid="facts">{{ facts }}</p>
        <p v-if="held" class="text-lg" data-testid="held">{{ held }}</p>
      </div>

      <div class="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <h2 class="font-display text-[22px] leading-tight font-semibold">
          Douleur en fin de séance
        </h2>
        <PainScale v-model="endPain" label="Douleur en fin de séance, de 0 à 10" />
        <p v-if="endPainLine" class="text-lg" data-testid="pain-line">{{ endPainLine }}</p>
      </div>

      <label class="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <span class="font-display text-[22px] leading-tight font-semibold"
          >Note <span class="font-sans text-lg font-normal">(facultatif)</span></span
        >
        <textarea
          v-model="endNote"
          rows="1"
          data-testid="note"
          class="field-sizing-content min-h-12 w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-lg"
        />
      </label>

      <div class="flex flex-col gap-2 pt-1">
        <Button
          size="primary-action"
          data-testid="save"
          :disabled="endPain === null || saving"
          @click="save"
        >
          Enregistrer
        </Button>
        <p v-if="saveError" role="alert" class="text-lg font-medium" data-testid="save-error">
          Enregistrement impossible. Réessayer.
        </p>
        <p v-if="endPain === null" class="text-muted-foreground" data-testid="save-reason">
          Indiquer la douleur pour enregistrer.
        </p>
      </div>

      <Button
        class="mt-8 self-center"
        variant="ghost"
        size="xl"
        data-testid="abandon"
        @click="confirmAbandon = true"
      >
        Ne pas enregistrer
      </Button>

      <Dialog v-model:open="confirmAbandon">
        <DialogContent data-testid="confirm-abandon-dialog">
          <DialogTitle>Ne pas enregistrer cette séance ?</DialogTitle>
          <DialogDescription>Rien ne sera noté au journal.</DialogDescription>
          <div class="flex flex-col gap-3">
            <Button size="xl" variant="outline" data-testid="confirm-abandon" @click="abandon">
              Ne pas enregistrer
            </Button>
            <Button size="xl" variant="secondary" @click="confirmAbandon = false">Retour</Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>

    <template v-else>
      <div class="flex flex-col gap-1.5 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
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
        <div class="flex items-center justify-between gap-3">
          <p class="min-w-0 truncate text-base text-player-muted" data-testid="where">
            {{ where }}
          </p>
          <Button
            v-if="hasHints"
            variant="ghost"
            class="-my-3 -mr-3 min-h-12 shrink-0 px-3 text-base"
            :aria-expanded="showHints"
            :aria-controls="showHints ? 'player-hints' : undefined"
            @click="hintsOpen = !hintsOpen"
          >
            Consignes
            <ChevronDown
              class="size-5 transition-transform motion-reduce:transition-none"
              :class="{ 'rotate-180': showHints }"
              aria-hidden="true"
            />
          </Button>
        </div>
      </div>

      <main class="flex min-h-0 flex-1 flex-col gap-2 px-4 pt-1">
        <div class="shrink-0">
          <h1 class="font-display text-[26px] leading-tight font-semibold">
            {{ item?.step.label }}
          </h1>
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
          class="flex min-h-[22dvh] flex-1 flex-col items-center justify-center"
          data-testid="posture"
        >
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

        <div v-if="set || side" class="flex shrink-0 items-center justify-center gap-4">
          <p v-if="set" class="text-xl font-medium" data-testid="set">{{ set }}</p>
          <p v-if="side" class="flex gap-2 text-lg font-bold" data-testid="side">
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
            <span class="font-semibold">Ensuite : </span>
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
        <Button v-if="primary" size="primary-action" data-testid="primary" @click="onPrimary">
          {{ primary.text }}
        </Button>
        <div class="flex gap-3">
          <Button
            v-if="player.canUndo.value"
            variant="outline"
            size="xl"
            class="flex-1 px-2 text-base"
            data-testid="undo"
            @click="player.undo()"
          >
            Annuler
          </Button>
          <template v-else>
            <Button
              variant="ghost"
              size="xl"
              class="flex-1 px-2 text-base"
              @click="holdFor(() => (skipOpen = true))"
            >
              Passer
            </Button>
            <Button
              v-if="seg?.kind === 'rest' && !paused"
              variant="ghost"
              size="xl"
              class="flex-[1.6] px-2 text-base"
              @click="player.send({ type: 'skipRest' })"
            >
              Passer le repos
            </Button>
          </template>
          <Button
            variant="ghost"
            size="xl"
            class="flex-1 px-2 text-base"
            @click="holdFor(() => (imprevuOpen = true))"
          >
            Imprévu
          </Button>
        </div>
      </footer>
    </template>

    <SkipSheet v-model:open="skipOpen" @choose="onSkip" />

    <ImprevuSheet v-model:open="imprevuOpen" :options="optionsFor" @choose="chooseImprevu">
      <template #extra>
        <div class="flex flex-col gap-3 border-t border-border pt-3">
          <Button
            size="xl"
            variant="outline"
            :aria-pressed="signals.sound.value"
            @click="signals.sound.value = !signals.sound.value"
          >
            Son : {{ signals.sound.value ? "activé" : "coupé" }}
          </Button>
          <Button
            size="xl"
            variant="outline"
            :aria-pressed="signals.vibration.value"
            @click="signals.vibration.value = !signals.vibration.value"
          >
            Vibration : {{ signals.vibration.value ? "activée" : "coupée" }}
          </Button>
          <Button size="xl" variant="outline" @click="askFinish">Terminer la séance</Button>
        </div>
      </template>
    </ImprevuSheet>

    <Dialog v-model:open="confirmFinish">
      <DialogContent data-testid="confirm-finish-dialog" class="gap-4">
        <DialogTitle>Terminer maintenant ?</DialogTitle>
        <DialogDescription>Les étapes restantes seront notées passées.</DialogDescription>
        <div class="flex flex-col gap-3">
          <Button size="xl" data-testid="confirm-finish" @click="finish">Terminer</Button>
          <Button size="xl" variant="outline" @click="backToSheet">Revenir</Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>
