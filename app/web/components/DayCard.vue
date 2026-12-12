<script setup lang="ts">
import { computed, type Component } from "vue";
import { ArrowLeftRight, Check, ChevronRight, NotebookPen, Play } from "@lucide/vue";
import { cardReplaces, cardSummary, type DayCard, type DayMode } from "../../domain/day-card";
import { cardFrame, seanceCover } from "../lib/covers";
import { activityIcon, iconOfSeance } from "../lib/seance-icons";
import { Button } from "@/components/ui/button";

/** `secondary` : une autre séance tourne, son « Reprendre » garde le seul bouton plein. */
const props = defineProps<{
  card: DayCard;
  mode: DayMode;
  secondary?: boolean;
  /** La carte `done` vient d'une séance déclarée. */
  declared?: boolean;
  /** La carte `done` ou `stopped` a un détail d'exercices. */
  viewable?: boolean;
  /** Carte `done` : il reste un choix dans la feuille « Modifier » (reporter, défaire). */
  modifiable?: boolean;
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
/** Couverture de la séance (lavis à l'encre) ; sans elle, la carte reste en texte, avec son icône. */
const cover = computed(() =>
  subject.value?.kind === "seance" ? seanceCover(subject.value) : null,
);
const coverStyle = computed(() => {
  const f = subject.value?.kind === "seance" ? cardFrame(subject.value) : null;
  return f ? { height: `${f.height}px`, bottom: `${f.bottom}px`, right: `${f.right}px` } : {};
});
const overline = computed(() =>
  subject.value?.kind === "activity" ? "Activité du jour" : "Séance du jour",
);
const summary = computed(() => cardSummary(props.card, props.mode, true));
/** « à la place de … » : sur sa propre ligne, sous le résumé. */
const replacesLine = computed(() => cardReplaces(props.card));
const inverted = computed(() => props.card.state === "done");
/** Retirée ou décalée : le titre s'efface, sans barre (le résumé dit déjà pourquoi). */
const muted = computed(() => props.card.state === "dropped" || props.card.state === "moved");
const canStart = computed(() => subject.value?.kind === "seance" && subject.value.exercises > 0);
const isActivity = computed(() => subject.value?.kind === "activity");
const isToday = computed(() => props.mode === "today");
const isPast = computed(() => props.mode === "past");
const isFuture = computed(() => props.mode === "future");
/** Libellé court : l'exercice de reprise est dans le résumé (« Arrêtée · exercice 2 sur 5 »). */
const resumeLabel = computed(() =>
  isToday.value && props.card.state === "stopped" && props.card.resumeAt !== undefined
    ? "Reprendre"
    : null,
);
/** Le titre ouvre la fiche (prévue) ou le détail de l'entrée (faite, arrêtée). */
const titleTappable = computed(() => {
  const { state } = props.card;
  if (state === "planned") return subject.value?.kind === "seance";
  return (state === "done" || state === "stopped") && !!props.viewable && !props.declared;
});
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
    return { label: "C'est fait", event: "doneActivity" };
  if (state === "planned" && canStart.value && isToday.value)
    return { label: "Commencer", event: "start", play: true };
  if (state === "planned" && canStart.value && isPast.value)
    return { label: "Je l'ai faite", event: "declare" };
  if (state === "running" && isToday.value)
    return { label: "Reprendre", event: "resume", plain: true, play: true };
  if (resumeLabel.value)
    return { label: resumeLabel.value, event: "resume", plain: true, play: true };
  // Arrêtée sans reprise possible : elle se déclare faite, comme une séance prévue.
  if (state === "stopped" && !isFuture.value) return { label: "Je l'ai faite", event: "declare" };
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
 * Une seule rangée d'actions, au même endroit dans tous les états : un bouton nommé, puis au plus
 * un carré d'icône. Le bouton plein s'il y en a un ; sinon l'action du moment, en contour.
 */
type Side = { label: string; event: "modify" | "other" | "note"; icon: Component; testid: string };
const MODIFY: Side = {
  label: "Modifier la séance",
  event: "modify",
  icon: ArrowLeftRight,
  testid: "card-modify",
};
const side = computed<Side | null>(() => {
  const { state } = props.card;
  if (state === "planned" && isActivity.value)
    return { label: "Autre chose", event: "other", icon: ArrowLeftRight, testid: "card-other" };
  // Retirée ou décalée : même geste que prévue, la feuille propose de la remettre.
  if (state === "planned" || muted.value) return MODIFY;
  if (state === "done" || state === "stopped")
    return { label: "Ajouter une note", event: "note", icon: NotebookPen, testid: "card-note" };
  return null;
});
/** Faite, avec un choix restant : « Modifier » nommé, la note garde son carré. */
const doneModify = computed(() => props.card.state === "done" && !!props.modifiable);
function onSide(): void {
  const e = side.value?.event;
  if (e === "modify") emit("modify");
  else if (e === "other") emit("other");
  else if (e === "note") emit("note");
}
/** Encre pleine pour les petites lignes : faite, ou posées sur la couverture (le gris s'y perd). */
const fullInk = computed(() => inverted.value || (!!cover.value && !muted.value));
/** Dernier mot du titre, tenu avec le chevron (insécable) ; le début garde ses coupures. */
const titleCut = computed(() => title.value.lastIndexOf(" ") + 1);
const titleHead = computed(() => title.value.slice(0, titleCut.value));
const titleLast = computed(() => title.value.slice(titleCut.value));
</script>

<template>
  <section
    data-testid="day-card"
    :data-state="card.state"
    class="relative flex flex-col gap-3 overflow-hidden rounded-2xl p-4"
    :class="cover ? 'plate min-h-46 border border-border' : 'border border-border bg-surface'"
  >
    <template v-if="card.state === 'empty'">
      <p class="text-xl font-semibold">{{ summary }}</p>
      <!-- Pas de bouton plein sur un jour vide : « Autre chose » est une action secondaire. -->
      <Button
        v-if="!isFuture"
        type="button"
        variant="outline"
        size="xl"
        class="self-start"
        @click="emit('other')"
      >
        <ArrowLeftRight class="size-5" aria-hidden="true" />
        Autre chose
      </Button>
    </template>
    <template v-else>
      <!-- Couverture : encre sur papier, agrandie et coupée exprès par le bord de la carte
           (`cardFrame`) ; décorative. Les boutons, opaques, passent dessus. -->
      <div
        v-if="cover"
        data-testid="card-cover"
        class="pointer-events-none absolute inset-0"
        aria-hidden="true"
      >
        <img
          :src="cover"
          alt=""
          class="absolute w-auto max-w-none"
          :class="muted ? 'opacity-60' : ''"
          :style="coverStyle"
        />
      </div>

      <div class="relative flex items-start gap-3">
        <!-- Sans couverture (activité, séance sans type) : l'icône dans une tuile, comme une vignette. -->
        <span
          v-if="icon && !cover"
          data-testid="card-icon"
          class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-2"
          :class="muted ? 'text-muted-foreground' : ''"
          aria-hidden="true"
        >
          <component :is="icon" class="size-6" />
        </span>
        <!-- Sur toute la largeur, par-dessus la couverture : un halo papier détache le texte du trait. -->
        <div class="min-w-0 flex-1" :class="cover ? 'plate-halo' : ''">
          <p data-testid="card-overline" class="text-sm font-semibold text-muted-foreground">
            {{ overline }}
          </p>
          <!-- Le chevron suit le dernier mot (insécable) : jamais seul au bout d'une ligne. -->
          <button
            v-if="titleTappable"
            type="button"
            data-testid="card-title"
            class="block min-h-12 w-full border-0 bg-transparent p-0 text-left text-xl leading-tight font-bold"
            @click="emit('view')"
          >
            {{ titleHead
            }}<span data-testid="card-title-last" class="whitespace-nowrap"
              >{{ titleLast }}&nbsp;<ChevronRight
                class="inline size-5 align-[-0.125em]"
                aria-hidden="true"
            /></span>
          </button>
          <p v-else class="text-xl font-bold" :class="muted ? 'text-muted-foreground' : ''">
            {{ title }}
          </p>
          <p
            v-if="summary"
            data-testid="card-summary"
            class="flex items-center gap-2 text-sm"
            :class="fullInk ? '' : 'text-muted-foreground'"
          >
            <!-- « Fait » par inversion : la pastille pleine, comme dans la bande de la semaine. -->
            <span
              v-if="inverted"
              data-testid="card-done-mark"
              class="flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground"
              :class="cover ? 'text-plate' : 'text-background'"
              aria-hidden="true"
            >
              <Check class="size-3.5" />
            </span>
            <span class="min-w-0">{{ summary }}</span>
          </p>
          <p
            v-if="replacesLine"
            data-testid="card-replaces"
            class="text-sm"
            :class="fullInk ? '' : 'text-muted-foreground'"
          >
            {{ replacesLine }}
          </p>
        </div>
      </div>

      <div v-if="main || side" class="relative mt-auto flex items-center gap-2">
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
        <Button
          v-else-if="doneModify"
          type="button"
          variant="outline"
          size="xl"
          :class="cover ? 'bg-plate' : ''"
          :data-testid="MODIFY.testid"
          :aria-label="MODIFY.label"
          @click="emit('modify')"
        >
          <ArrowLeftRight class="size-5" aria-hidden="true" />
          Modifier
        </Button>
        <template v-if="side">
          <button
            v-if="main || doneModify"
            type="button"
            :data-testid="side.testid"
            class="flex size-12 shrink-0 items-center justify-center rounded-lg border border-border-strong"
            :class="cover ? 'bg-plate' : 'bg-surface-2'"
            @click="onSide"
          >
            <component :is="side.icon" class="size-5" aria-hidden="true" />
            <span class="sr-only">{{ side.label }}</span>
          </button>
          <!-- Sans autre action (faite, jour à venir) : le geste porte son nom, à la même place. -->
          <Button
            v-else
            type="button"
            variant="outline"
            size="xl"
            :class="cover ? 'bg-plate' : ''"
            :data-testid="side.testid"
            v-bind="side.event === 'modify' ? { 'aria-label': side.label } : {}"
            @click="onSide"
          >
            <component :is="side.icon" class="size-5" aria-hidden="true" />
            {{ side.event === "modify" ? "Modifier" : side.label }}
          </Button>
        </template>
      </div>
    </template>
  </section>
</template>
