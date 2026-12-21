<script setup lang="ts">
import { computed, type Component } from "vue";
import {
  ChevronRight,
  Check,
  Circle,
  NotebookPen,
  Pause,
  Pencil,
  Play,
  Plus,
  Undo2,
} from "@lucide/vue";
import {
  cardMinutes,
  cardReplaces,
  cardStatus,
  cardSummary,
  type DayCard,
  freeTitle,
  type DayMode,
} from "../../domain/day-card";
import { activityCover, activityFrame, cardFrame, FREE_DAY, seanceCover } from "../lib/covers";
import { activityIcon, iconOfSeance } from "../lib/seance-icons";
import CardConfetti from "./CardConfetti.vue";

/** `secondary` : une autre séance tourne, son « Reprendre » garde le seul bouton plein. */
const props = defineProps<{
  card: DayCard;
  date: string;
  mode: DayMode;
  secondary?: boolean;
  /** Carte `done` : il reste un choix dans la feuille « Modifier » (reporter, défaire). */
  modifiable?: boolean;
  /** Note déjà écrite sur ce jour : un point sur le bouton de note, qui l'ouvre. */
  note?: string;
}>();
const emit = defineEmits<{
  start: [];
  resume: [];
  /** « Modifier » : ouvre la feuille des choix (reporter, changer, retirer, remettre). */
  modify: [];
  view: [];
  other: [];
  note: [];
  doneActivity: [];
  declare: [];
  /** Retirée ou décalée : « Remettre », à la place du bouton qu'elle avait. */
  restore: [];
}>();

const subject = computed(() => (props.card.state === "empty" ? null : props.card.subject));
const title = computed(() =>
  subject.value?.kind === "seance" ? subject.value.title : (subject.value?.label ?? ""),
);
const icon = computed(() => {
  const s = subject.value;
  if (!s) return null;
  return s.kind === "seance" ? iconOfSeance(s) : activityIcon(s.activity);
});
/** Couverture au lavis (séance, activité, jour libre) ; sans elle, la carte reste en texte. */
const cover = computed(() => {
  const s = subject.value;
  if (!s) return FREE_DAY.url;
  return s.kind === "seance" ? seanceCover(s) : activityCover(s.activity);
});
const coverStyle = computed(() => {
  const s = subject.value;
  const f = !s ? FREE_DAY.frame : s.kind === "seance" ? cardFrame(s) : activityFrame(s.activity);
  return f ? { height: `${f.height}px`, bottom: `${f.bottom}px`, right: `${f.right}px` } : {};
});
/** Jour passé, rien de fait pour l'élément prévu : la carte le montre, sans mot de reproche. */
const undone = computed(
  () => isPast.value && (props.card.state === "planned" || props.card.state === "dropped"),
);
const overline = computed(() => (isActivity.value ? "Activité du jour" : "Séance du jour"));
/** Fait, pas fait, arrêtée… : à côté du surtitre, jamais dans le résumé. */
const status = computed(() => cardStatus(props.card, props.mode));
const summary = computed(() => cardSummary(props.card, props.mode, true));
const minutes = computed(() => cardMinutes(props.card));
/** Titre de l'élément remplacé, sur sa propre ligne sous le résumé. */
const replaced = computed(() => cardReplaces(props.card));
/**
 * Séance arrêtée (lot 20) : un trait par exercice. Plein = passé, moitié = celui de la reprise ;
 * sans reprise possible, seulement ce qui a été fait.
 */
const dashes = computed(() => {
  const c = props.card;
  if (c.state !== "stopped") return [];
  const at = isToday.value ? c.resumeAt : undefined;
  const full = at === undefined ? c.done : at - 1;
  return Array.from({ length: c.of }, (_, i) =>
    i < full ? "full" : i + 1 === at ? "half" : "empty",
  );
});
/**
 * Pastille d'état, à côté du surtitre : faite, arrêtée et en cours en contour de couleur de statut,
 * avec leur icône ; pas notée, retirée et décalée en contour neutre.
 */
const STATUS_ICON = { done: Check, stopped: Pause, running: Play, open: null } as const;
const STATUS_CLASS = {
  done: "border-status-success text-status-success",
  stopped: "border-status-warning text-status-warning",
  running: "border-status-info text-status-info",
  open: "border-border-strong",
} as const;
const statusIcon = computed(() => (status.value ? STATUS_ICON[status.value.tone] : null));
const inverted = computed(() => props.card.state === "done");
/** Retirée ou décalée : le titre s'efface, sans barre (le résumé dit déjà pourquoi). */
const muted = computed(() => props.card.state === "dropped" || props.card.state === "moved");
const canStart = computed(() => subject.value?.kind === "seance" && subject.value.exercises > 0);
const isActivity = computed(() => subject.value?.kind === "activity");
const isToday = computed(() => props.mode === "today");
const isPast = computed(() => props.mode === "past");
const isFuture = computed(() => props.mode === "future");
/** Libellé court : l'exercice de reprise est dans le résumé (« Exercice 2 sur 5 »). */
const resumeLabel = computed(() =>
  isToday.value && props.card.state === "stopped" && props.card.resumeAt !== undefined
    ? "Reprendre"
    : null,
);
/** Toute la carte, image comprise, ouvre la fiche de la séance. */
const tappable = computed(() => subject.value?.kind === "seance");
/**
 * Le bouton principal, une pilule compacte à mot : pleine, sauf si une autre séance tourne déjà
 * (`secondary`). `rest` complète le mot pour les lecteurs d'écran (« Ouvrir la séance »).
 */
type Main = {
  label: string;
  rest?: string;
  event: "start" | "resume" | "declare" | "doneActivity" | "restore";
  plain?: boolean;
  /** En contour, même sans autre séance en cours. */
  outline?: boolean;
  icon: Component;
};
const main = computed<Main | null>(() => {
  const { state } = props.card;
  if (state === "planned" && isActivity.value && !isFuture.value)
    return { label: "Fait", event: "doneActivity", icon: Circle };
  if (state === "planned" && canStart.value && isToday.value)
    return { label: "Ouvrir", rest: " la séance", event: "start", icon: ChevronRight };
  if (state === "planned" && canStart.value && isPast.value)
    return { label: "Fait", event: "declare", icon: Circle };
  if (state === "running" && isToday.value)
    return { label: "Reprendre", event: "resume", plain: true, icon: Play };
  if (resumeLabel.value)
    return { label: resumeLabel.value, event: "resume", plain: true, icon: Play };
  // Arrêtée sans reprise possible : elle se déclare faite, comme une séance prévue.
  if (state === "stopped" && !isFuture.value)
    return { label: "Fait", event: "declare", icon: Circle };
  // Retirée ou décalée : « Remettre » à la place du bouton qu'elle avait, en contour.
  if ((state === "dropped" || state === "moved") && !isFuture.value)
    return { label: "Remettre", event: "restore", icon: Undo2, outline: true };
  return null;
});
const outlined = computed(
  () => !!main.value && (main.value.outline === true || (props.secondary && !main.value.plain)),
);
function onMain(): void {
  const m = main.value;
  if (!m) return;
  if (m.event === "start") emit("start");
  else if (m.event === "resume") emit("resume");
  else if (m.event === "declare") emit("declare");
  else if (m.event === "restore") emit("restore");
  else emit("doneActivity");
}
/** Après le bouton principal : le crayon (« Modifier »), puis la note, ronds, toujours dans cet ordre. */
const canModify = computed(() => {
  const { state } = props.card;
  if (state === "running" || state === "empty") return false;
  return state !== "done" || props.modifiable === true;
});
/**
 * Note : à la même place dans tous les états (prévue, retirée, reportée, faite…), pour que la carte
 * ne change pas d'allure quand on la modifie ; ni en cours, ni à venir, sauf si elle existe déjà.
 */
const showNote = computed(() => {
  if (props.note) return true;
  return props.card.state !== "running" && !isFuture.value;
});
const noteLabel = computed(() => (props.note ? "Modifier la note" : "Ajouter une note"));
/** Encre pleine pour les petites lignes : faite, ou posées sur la couverture (le gris s'y perd). */
const fullInk = computed(() => inverted.value || (!!cover.value && !muted.value));
</script>

<template>
  <section
    data-testid="day-card"
    :data-state="card.state"
    :data-undone="undone"
    class="relative isolate flex min-h-54 flex-col gap-3 overflow-hidden rounded-2xl border p-4"
    :class="[cover ? 'plate' : 'bg-surface', undone || muted ? 'plate-off' : '', 'border-border']"
  >
    <!-- `isolate` : la couverture (-z-10) reste sous le texte, au-dessus du fond de la carte. Le titre
         étend sa zone de tap à toute la carte (`after`) ; les boutons repassent devant (z-10). -->
    <!-- Couverture : encre sur papier, agrandie et coupée exprès par le bord de la carte
         (`cardFrame`) ; décorative. -->
    <div
      v-if="cover"
      data-testid="card-cover"
      class="pointer-events-none absolute inset-0 -z-10"
      aria-hidden="true"
    >
      <img :src="cover" alt="" class="absolute w-auto max-w-none" :style="coverStyle" />
    </div>

    <CardConfetti v-if="cover && card.state === 'done'" />

    <template v-if="card.state === 'empty'">
      <div :class="cover ? 'plate-outline max-w-[68%] text-balance' : ''">
        <p class="text-xl font-bold">{{ freeTitle(date, mode) }}</p>
      </div>
    </template>
    <template v-else>
      <!-- Surtitre et pastille d'état sur une même ligne, au même endroit dans tous les états. -->
      <div
        class="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1"
        :class="cover ? 'plate-halo' : ''"
      >
        <p data-testid="card-overline" class="text-sm font-semibold text-muted-foreground">
          {{ overline }}
        </p>
        <p
          v-if="status"
          data-testid="card-status"
          :data-tone="status.tone"
          class="flex h-6 items-center gap-1 rounded-full border px-2 text-sm font-semibold text-shadow-none"
          :class="[STATUS_CLASS[status.tone], cover ? 'bg-plate' : '']"
        >
          <component :is="statusIcon" v-if="statusIcon" class="size-3.5" aria-hidden="true" />
          {{ status.label }}
        </p>
      </div>
      <div class="-mt-2 flex items-start gap-3">
        <!-- Sans couverture (activité libre, séance sans type) : l'icône dans une tuile. -->
        <span
          v-if="icon && !cover"
          data-testid="card-icon"
          class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-2"
          :class="muted ? 'text-muted-foreground' : ''"
          aria-hidden="true"
        >
          <component :is="icon" class="size-6" />
        </span>
        <!-- Par-dessus la couverture : un halo papier détache le texte du trait. -->
        <div
          class="min-w-0 flex-1"
          :class="cover ? ['plate-outline', isActivity ? '' : 'max-w-[68%] text-balance'] : ''"
        >
          <button
            v-if="tappable"
            type="button"
            data-testid="card-title"
            class="block w-full border-0 bg-transparent p-0 text-left text-xl leading-tight font-bold after:absolute after:inset-0"
            :class="muted ? 'text-muted-foreground' : ''"
            @click="emit('view')"
          >
            <span class="line-clamp-2">{{ title }}</span>
          </button>
          <p
            v-else
            class="line-clamp-2 text-xl leading-tight font-bold"
            :class="muted ? 'text-muted-foreground' : ''"
          >
            {{ title }}
          </p>
          <!-- Séance arrêtée : les tirets sur la ligne de la durée, la carte garde sa hauteur. -->
          <div v-if="minutes !== undefined || dashes.length" class="mt-0.5 flex items-center gap-3">
            <p
              v-if="minutes !== undefined"
              data-testid="card-minutes"
              class="text-sm"
              :class="fullInk ? '' : 'text-muted-foreground'"
            >
              {{ minutes }} min
            </p>
            <div
              v-if="dashes.length"
              data-testid="card-dashes"
              class="flex w-30 gap-1"
              aria-hidden="true"
            >
              <span
                v-for="(d, i) in dashes"
                :key="i"
                :data-fill="d"
                class="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-foreground/20"
              >
                <span
                  v-if="d !== 'empty'"
                  class="block h-full rounded-l-full bg-foreground"
                  :class="d === 'half' ? 'w-1/2' : 'w-full'"
                />
              </span>
            </div>
          </div>
          <p
            v-if="summary"
            data-testid="card-summary"
            class="mt-0.5 text-sm first-letter:uppercase"
            :class="fullInk ? '' : 'text-muted-foreground'"
          >
            {{ summary }}
          </p>
          <!-- Ce qui était prévu : gris et barré, sous ce qui a pris sa place. -->
          <p
            v-if="replaced"
            data-testid="card-replaces"
            class="truncate text-sm text-muted-foreground"
          >
            Remplace <s>{{ replaced }}</s>
          </p>
        </div>
      </div>
    </template>

    <!-- Rangée toujours réservée, même vide : la carte garde sa hauteur. Pilule à mot, crayon, note. -->
    <div
      data-testid="card-actions"
      class="pointer-events-none relative z-10 mt-auto flex min-h-12 items-center gap-2 *:pointer-events-auto"
    >
      <button
        v-if="card.state === 'empty' && !isFuture"
        type="button"
        data-testid="card-add"
        class="flex size-10 shrink-0 items-center justify-center rounded-full border border-border-strong"
        :class="cover ? 'bg-plate-paper' : 'bg-surface-2'"
        @click="emit('other')"
      >
        <Plus class="size-4" aria-hidden="true" />
        <span class="sr-only">Ajouter une séance ou une activité</span>
      </button>
      <button
        v-if="main"
        type="button"
        :data-testid="
          main.event === 'start'
            ? 'card-open'
            : main.event === 'restore'
              ? 'card-restore'
              : 'card-main'
        "
        :data-variant="outlined ? 'outline' : 'default'"
        class="flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold"
        :class="
          outlined
            ? ['border border-border-strong', cover ? 'bg-plate-paper' : 'bg-surface-2']
            : 'bg-primary text-primary-foreground'
        "
        @click="onMain"
      >
        <component :is="main.icon" class="size-4" aria-hidden="true" />
        <span>{{ main.label }}</span><span v-if="main.rest" class="sr-only">{{ main.rest }}</span>
      </button>
      <button
        v-if="canModify"
        type="button"
        data-testid="card-modify"
        class="flex size-10 shrink-0 items-center justify-center rounded-full border border-border-strong"
        :class="cover ? 'bg-plate-paper' : 'bg-surface-2'"
        @click="emit('modify')"
      >
        <Pencil class="size-4" aria-hidden="true" />
        <span class="sr-only">Modifier</span>
      </button>
      <!-- Le point dit qu'il y a déjà une note. -->
      <button
        v-if="showNote"
        type="button"
        data-testid="card-note"
        class="relative flex size-10 shrink-0 items-center justify-center rounded-full border border-border-strong"
        :class="cover ? 'bg-plate-paper' : 'bg-surface-2'"
        @click="emit('note')"
      >
        <NotebookPen class="size-4" aria-hidden="true" />
        <span
          v-if="note"
          data-testid="card-note-dot"
          class="absolute top-1 right-1 size-2.5 rounded-full bg-foreground"
          aria-hidden="true"
        />
        <span class="sr-only">{{ noteLabel }}</span>
      </button>
    </div>
  </section>
</template>
