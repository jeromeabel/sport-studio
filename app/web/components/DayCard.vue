<script setup lang="ts">
import { computed } from "vue";
import { ArrowLeftRight, Check, NotebookPen, Play } from "@lucide/vue";
import {
  cardReplaces,
  cardStatus,
  cardSummary,
  type DayCard,
  type DayMode,
} from "../../domain/day-card";
import { activityCover, activityFrame, cardFrame, FREE_DAY, seanceCover } from "../lib/covers";
import { activityIcon, iconOfSeance } from "../lib/seance-icons";
import { Button } from "@/components/ui/button";

/** `secondary` : une autre séance tourne, son « Reprendre » garde le seul bouton plein. */
const props = defineProps<{
  card: DayCard;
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
  /** « Modifier la séance » : ouvre la feuille des choix (reporter, changer, retirer, remettre). */
  modify: [];
  view: [];
  other: [];
  note: [];
  doneActivity: [];
  declare: [];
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
/** Titre de l'élément remplacé, sur sa propre ligne sous le résumé. */
const replaced = computed(() => cardReplaces(props.card));
/** Séance arrêtée : papier orange pastel, bord en pointillé (jour passé ou aujourd'hui). */
const stoppedCard = computed(() => props.card.state === "stopped");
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
/** Le bouton principal : plein, sauf si une autre séance tourne déjà (`secondary`). */
type Main = {
  label: string;
  event: "start" | "resume" | "declare" | "doneActivity";
  plain?: boolean;
  play?: boolean;
};
const main = computed<Main | null>(() => {
  const { state } = props.card;
  if (state === "planned" && isActivity.value && !isFuture.value)
    return { label: "Fait", event: "doneActivity" };
  if (state === "planned" && canStart.value && isToday.value)
    return { label: "Commencer", event: "start", play: true };
  if (state === "planned" && canStart.value && isPast.value)
    return { label: "Fait", event: "declare" };
  if (state === "running" && isToday.value)
    return { label: "Reprendre", event: "resume", plain: true, play: true };
  if (resumeLabel.value)
    return { label: resumeLabel.value, event: "resume", plain: true, play: true };
  // Arrêtée sans reprise possible : elle se déclare faite, comme une séance prévue.
  if (state === "stopped" && !isFuture.value) return { label: "Fait", event: "declare" };
  return null;
});
function onMain(): void {
  const m = main.value;
  if (!m) return;
  if (m.event === "start") emit("start");
  else if (m.event === "resume") emit("resume");
  else if (m.event === "declare") emit("declare");
  else emit("doneActivity");
}
/**
 * À côté du bouton plein, un seul geste : changer d'avis. Sans bouton plein, il porte son nom.
 * La note n'est pas ici : elle a son bouton en haut à droite (`showNote`).
 */
type Side = { label: string; event: "modify" | "other"; testid: string };
const MODIFY: Side = { label: "Modifier la séance", event: "modify", testid: "card-modify" };
const side = computed<Side | null>(() => {
  const { state } = props.card;
  if (state === "planned" && isActivity.value)
    return { label: "Autre chose", event: "other", testid: "card-other" };
  if (state === "running" || state === "empty") return null;
  return state === "done" && !props.modifiable ? null : MODIFY;
});
function onSide(s: Side): void {
  if (s.event === "modify") emit("modify");
  else emit("other");
}
/**
 * Une note se pose sur un jour qui a quelque chose à raconter ; à venir, seulement si elle existe.
 * Une note déjà écrite (du jour, par « Mes notes ») reste toujours ouvrable, quel que soit l'état.
 */
const showNote = computed(() => {
  if (props.note) return true;
  const { state } = props.card;
  if (state === "empty" || state === "running") return false;
  if (isFuture.value) return !!props.note;
  return state !== "planned" || (isPast.value && !isActivity.value);
});
/** Encre pleine pour les petites lignes : faite, ou posées sur la couverture (le gris s'y perd). */
const fullInk = computed(() => inverted.value || (!!cover.value && !muted.value));
</script>

<template>
  <section
    data-testid="day-card"
    :data-state="card.state"
    :data-undone="undone"
    class="relative isolate flex min-h-54 flex-col gap-3 overflow-hidden rounded-2xl border p-4"
    :class="[
      cover || stoppedCard ? 'plate' : 'bg-surface',
      stoppedCard
        ? 'plate-pause border-dashed border-border-strong'
        : undone || muted
          ? 'plate-off border-dashed border-border-strong'
          : 'border-border',
    ]"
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
      <img
        :src="cover"
        alt=""
        class="absolute w-auto max-w-none"
        :class="undone || muted ? 'opacity-35 grayscale' : ''"
        :style="coverStyle"
      />
    </div>

    <template v-if="card.state === 'empty'">
      <!-- La note a sa place à part, en haut à droite ; le point dit qu'il y en a déjà une. -->
      <button
        v-if="note"
        type="button"
        data-testid="card-note"
        class="absolute top-2 right-2 z-10 flex size-12 items-center justify-center rounded-full border border-border-strong"
        :class="cover ? 'bg-plate' : 'bg-surface-2'"
        @click="emit('note')"
      >
        <NotebookPen class="size-5" aria-hidden="true" />
        <span
          v-if="note"
          data-testid="card-note-dot"
          class="absolute top-2 right-2 size-2.5 rounded-full bg-accent"
          aria-hidden="true"
        />
        <span class="sr-only">{{ note ? "Modifier la note" : "Ajouter une note" }}</span>
      </button>
      <div :class="cover ? 'plate-outline max-w-[68%] text-balance' : ''">
        <p class="text-xl font-bold">{{ summary }}</p>
        <p v-if="!isPast" class="max-w-[10rem] text-sm">Profite, ou bouge comme tu veux.</p>
      </div>
      <!-- Pas de bouton plein sur un jour vide : « Autre chose » est une action secondaire. -->
      <Button
        v-if="!isFuture"
        type="button"
        variant="outline"
        size="xl"
        class="mt-auto self-start"
        :class="cover ? 'bg-plate' : ''"
        @click="emit('other')"
      >
        <ArrowLeftRight class="size-5" aria-hidden="true" />
        Autre chose
      </Button>
    </template>
    <template v-else>
      <!-- Surtitre et état sur une même ligne, au même endroit dans tous les états ; le coin droit
           reste libre pour la note. -->
      <div
        class="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1"
        :class="[cover ? 'plate-halo' : '', showNote ? 'pr-11' : '']"
      >
        <p data-testid="card-overline" class="text-sm font-semibold text-muted-foreground">
          {{ overline }}
        </p>
        <!-- « Fait » par inversion : pastille pleine et coche ; tout autre état, pastille à contour. -->
        <p
          v-if="status"
          data-testid="card-status"
          :data-tone="status.tone"
          class="flex h-6 items-center gap-1 rounded-full border px-2 text-sm font-semibold text-shadow-none"
          :class="
            status.tone === 'done'
              ? ['border-foreground bg-foreground', cover ? 'text-plate' : 'text-background']
              : ['border-border-strong', cover ? 'bg-plate' : '']
          "
        >
          <Check v-if="status.tone === 'done'" class="size-3.5" aria-hidden="true" />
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
        <div class="min-w-0 flex-1" :class="cover ? 'plate-outline max-w-[68%] text-balance' : ''">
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

      <!-- La note a sa place à part, en haut à droite ; le point dit qu'il y en a déjà une. -->
      <button
        v-if="showNote"
        type="button"
        data-testid="card-note"
        class="absolute top-2 right-2 z-10 flex size-12 items-center justify-center rounded-full border border-border-strong"
        :class="cover ? 'bg-plate' : 'bg-surface-2'"
        @click="emit('note')"
      >
        <NotebookPen class="size-5" aria-hidden="true" />
        <span
          v-if="note"
          data-testid="card-note-dot"
          class="absolute top-2 right-2 size-2.5 rounded-full bg-accent"
          aria-hidden="true"
        />
        <span class="sr-only">{{ note ? "Modifier la note" : "Ajouter une note" }}</span>
      </button>

      <div
        v-if="main || side"
        class="pointer-events-none relative z-10 mt-auto flex items-center gap-2 *:pointer-events-auto"
      >
        <Button
          v-if="main"
          type="button"
          :variant="secondary && !main.plain ? 'outline' : 'default'"
          :size="cover ? 'xl' : 'primary-action'"
          :class="cover ? (secondary && !main.plain ? 'bg-plate' : '') : 'flex-1'"
          @click="onMain"
        >
          <Play v-if="main.play" class="size-5" aria-hidden="true" />
          {{ main.label }}
        </Button>
        <!-- Sans bouton plein : le geste porte son nom, à la même place. -->
        <Button
          v-else-if="side"
          type="button"
          variant="outline"
          size="xl"
          :class="cover ? 'bg-plate' : ''"
          :data-testid="side.testid"
          v-bind="side.event === 'modify' ? { 'aria-label': side.label } : {}"
          @click="onSide(side)"
        >
          <ArrowLeftRight class="size-5" aria-hidden="true" />
          {{ side.event === "modify" ? "Modifier" : side.label }}
        </Button>
        <button
          v-if="main && side"
          type="button"
          :data-testid="side.testid"
          class="flex size-12 shrink-0 items-center justify-center rounded-lg border border-border-strong"
          :class="cover ? 'bg-plate' : 'bg-surface-2'"
          @click="onSide(side)"
        >
          <ArrowLeftRight class="size-5" aria-hidden="true" />
          <span class="sr-only">{{ side.label }}</span>
        </button>
      </div>
    </template>
  </section>
</template>
