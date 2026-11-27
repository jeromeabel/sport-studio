<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import { useWakeLock } from "@vueuse/core";
import { Ellipsis, TriangleAlert } from "@lucide/vue";
import { conseilLines } from "../../domain/conseil-lines";
import { formatKit } from "../../domain/kit";
import { currentSegment, isAtEnd, toSeanceEntry, type PlayerState } from "../../domain/player";
import { painLine, sessionFacts } from "../../domain/session-end";
import {
  announce,
  formatClock,
  repsView,
  segmentLabel,
  setInfo,
  toneOf,
  upcoming,
} from "../../domain/player-view";
import type { SkipReason } from "../../domain/journal";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import ConseilList from "@/components/ConseilList.vue";
import DoseText from "@/components/DoseText.vue";
import PainScale from "@/components/PainScale.vue";
import SkipSheet from "@/components/SkipSheet.vue";
import { usePostureUrl } from "../composables/usePostureUrl";
import { useConseilPrefs } from "../composables/useConseilPrefs";
import { useSessionPlayer } from "../composables/useSessionPlayer";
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
const kitOf = (p: typeof item.value) => (p?.exo ? formatKit(p.exo.equipment, p.exo.place) : "");

const progress = computed(() =>
  state.value && plan.value.length ? `${(state.value.stepIndex / plan.value.length) * 100}%` : "0%",
);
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
watch(menuOpen, (open) => {
  if (open) return;
  confirmFinish.value = false;
  void release();
});

async function onSkip(choice: { reason: SkipReason; pain?: number }) {
  resumeOnClose = false; // `skip` clôt la pause ; l'étape suivante démarre normalement.
  await player.send({ type: "skip", ...choice });
}

async function finish(): Promise<void> {
  resumeOnClose = false;
  await player.send({ type: "finish" });
  menuOpen.value = false;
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
    pain,
    note: endNote.value.trim(),
    now: Date.now(),
  });
}
const facts = computed(() => (row.value && atEnd.value ? sessionFacts(buildEntry(0)) : ""));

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
      class="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col gap-6 overflow-y-auto p-6"
      data-testid="end"
    >
      <div class="flex flex-col gap-2">
        <h1 class="text-[28px] font-semibold">Séance terminée</h1>
        <p class="text-lg text-muted-foreground" data-testid="facts">{{ facts }}</p>
      </div>

      <div class="flex flex-col gap-2">
        <h2 class="text-lg font-semibold">Douleur en fin de séance</h2>
        <PainScale v-model="endPain" label="Douleur en fin de séance, de 0 à 10" />
        <p v-if="endPainLine" class="text-lg" data-testid="pain-line">{{ endPainLine }}</p>
      </div>

      <label class="flex flex-col gap-2">
        <span class="text-lg font-semibold"
          >Note <span class="font-normal">(facultatif)</span></span
        >
        <textarea
          v-model="endNote"
          rows="1"
          data-testid="note"
          class="field-sizing-content min-h-12 w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-lg"
        />
      </label>

      <div class="flex flex-col gap-2">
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
      <div class="flex flex-col gap-2 px-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div class="flex items-center justify-between gap-3">
          <p class="truncate text-lg text-player-muted" data-testid="where">{{ where }}</p>
          <Button
            variant="ghost"
            class="size-12 shrink-0"
            aria-label="Menu de la séance"
            @click="holdFor(() => (menuOpen = true))"
          >
            <Ellipsis class="size-6" aria-hidden="true" />
          </Button>
        </div>
        <div class="h-1 w-full overflow-hidden rounded-full bg-foreground/15" aria-hidden="true">
          <div class="h-full bg-foreground" :style="{ width: progress }" />
        </div>
      </div>

      <main class="flex min-h-0 flex-1 flex-col items-center gap-3 px-4 pt-3 text-center">
        <div class="flex flex-col gap-1">
          <h1 class="text-[28px] leading-tight font-semibold">{{ item?.step.label }}</h1>
          <p class="text-lg text-player-muted">
            <DoseText
              :detail="item?.step.detail"
              :dose="item?.dose"
              :base="item?.step.dose"
              :adjusted="item?.adjusted ?? false"
            />
          </p>
        </div>

        <img
          v-if="postureUrl"
          :src="postureUrl"
          :alt="posture?.label ?? ''"
          class="min-h-0 w-full flex-1 object-contain"
        />
        <div v-else class="flex-1" />

        <div
          v-if="(cues.length && !next) || conseils.length"
          class="flex min-h-0 w-full flex-col gap-2 overflow-y-auto"
          data-testid="hints"
        >
          <ul
            v-if="cues.length && !next"
            class="flex flex-col gap-0.5 text-base text-player-muted"
            data-testid="cues"
          >
            <li v-for="c in cues" :key="c">{{ c }}</li>
          </ul>

          <ConseilList :lines="conseils" clamp />
        </div>

        <div v-if="timed" class="flex shrink-0 flex-col items-center">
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
        <p v-else-if="paused" class="shrink-0 text-xl font-semibold tracking-widest">EN PAUSE</p>

        <p v-if="set" class="shrink-0 text-xl font-medium" data-testid="set">{{ set }}</p>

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
          class="flex w-full shrink-0 items-center justify-center gap-2 rounded-md border-2 border-state-caution px-3 py-2 text-lg font-semibold"
          data-testid="caution"
        >
          <TriangleAlert class="size-5 shrink-0 text-state-caution" aria-hidden="true" />
          <span>Passer à la moindre douleur</span>
        </p>
      </main>

      <footer class="flex flex-col gap-3 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Button
          v-if="player.canUndo.value"
          variant="outline"
          size="xl"
          data-testid="undo"
          @click="player.undo()"
        >
          Annuler
        </Button>
        <div v-else class="flex gap-3">
          <Button
            variant="outline"
            size="xl"
            class="flex-1"
            @click="holdFor(() => (skipOpen = true))"
          >
            Passer
          </Button>
          <Button
            v-if="seg?.kind === 'rest' && !paused"
            variant="outline"
            size="xl"
            class="flex-1"
            @click="player.send({ type: 'skipRest' })"
          >
            Passer le repos
          </Button>
        </div>
        <Button v-if="primary" size="primary-action" data-testid="primary" @click="onPrimary">
          {{ primary.text }}
        </Button>
      </footer>
    </template>

    <SkipSheet v-model:open="skipOpen" @choose="onSkip" />

    <Dialog v-model:open="menuOpen">
      <DialogContent data-testid="menu" class="gap-4">
        <template v-if="confirmFinish">
          <DialogTitle>Terminer maintenant ?</DialogTitle>
          <DialogDescription>Les étapes restantes seront notées passées.</DialogDescription>
          <div class="flex flex-col gap-3">
            <Button size="xl" data-testid="confirm-finish" @click="finish">Terminer</Button>
            <Button size="xl" variant="outline" @click="confirmFinish = false">Revenir</Button>
          </div>
        </template>
        <template v-else>
          <DialogTitle>Séance</DialogTitle>
          <div class="flex flex-col gap-3">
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
            <Button size="xl" variant="outline" @click="confirmFinish = true">
              Terminer la séance
            </Button>
            <Button size="xl" variant="secondary" @click="menuOpen = false">Fermer</Button>
          </div>
        </template>
      </DialogContent>
    </Dialog>
  </div>
</template>
