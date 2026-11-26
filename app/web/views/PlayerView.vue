<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import { useWakeLock } from "@vueuse/core";
import { Ellipsis, TriangleAlert } from "@lucide/vue";
import { formatKit } from "../../domain/kit";
import { buildPlan, currentSegment, isAtEnd, type PlayerState } from "../../domain/player";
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
import { DAYS, type Day } from "../../domain/schema";
import { dayOf } from "../../domain/week";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import DoseText from "@/components/DoseText.vue";
import SkipSheet from "@/components/SkipSheet.vue";
import { usePostureUrl } from "../composables/usePostureUrl";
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

async function goHome(): Promise<void> {
  if (state.value && !state.value.finished) await player.send({ type: "finish" });
  await router.push({ name: "home" });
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
const day = computed<Day>(() => {
  const q = route.query.day;
  return typeof q === "string" && (DAYS as readonly string[]).includes(q)
    ? (q as Day)
    : dayOf(store.today);
});

onMounted(async () => {
  if (await player.resume()) {
    const current = player.session.value!.seance;
    if (current !== slug.value) {
      await router.replace({ name: "player", params: { slug: current } });
    }
    ready.value = true;
    return;
  }
  const bundle = store.bundle;
  const steps = bundle
    ? buildPlan({
        bundle,
        seance: slug.value,
        day: day.value,
        week: store.currentWeek,
        adjustments: store.adjustments,
      })
    : [];
  if (!bundle || steps.length === 0) {
    await router.replace({ name: "seance", params: { slug: slug.value } });
    return;
  }
  const week = store.currentWeek;
  await player.start({
    seance: slug.value,
    plan: steps,
    date: store.today,
    week,
    ...(week !== null && bundle.programme ? { programme: bundle.programme.slug } : {}),
  });
  ready.value = true;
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

    <!-- TODO(Task 10) : écran de fin (douleur, note, journal). -->
    <section v-else-if="atEnd" class="m-auto flex w-full max-w-xl flex-col gap-6 p-6">
      <h1 class="text-[28px] font-semibold">Séance terminée</h1>
      <Button size="primary-action" @click="goHome">Accueil</Button>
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

        <ul
          v-if="cues.length && !next"
          class="flex flex-col gap-0.5 text-base text-player-muted"
          data-testid="cues"
        >
          <li v-for="c in cues" :key="c">{{ c }}</li>
        </ul>

        <div v-if="timed" class="flex flex-col items-center">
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
        <div v-else-if="reps" class="flex flex-col items-center">
          <p class="player-timer" data-testid="reps">{{ reps.big }}</p>
          <p class="text-xl font-semibold tracking-widest">RÉPÉTITIONS</p>
          <p v-if="reps.range" class="text-lg text-player-muted">{{ reps.range }}</p>
        </div>
        <p v-else-if="paused" class="text-xl font-semibold tracking-widest">EN PAUSE</p>

        <p v-if="set" class="text-xl font-medium" data-testid="set">{{ set }}</p>

        <div
          v-if="next"
          class="flex w-full items-center gap-3 text-left text-lg"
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
          class="flex w-full items-center justify-center gap-2 rounded-md border-2 border-state-caution px-3 py-2 text-lg font-semibold"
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
