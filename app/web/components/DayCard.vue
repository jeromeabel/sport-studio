<script setup lang="ts">
import { computed, type Component } from "vue";
import { ArrowLeftRight, Check, NotebookPen, Play } from "@lucide/vue";
import { cardReplaces, cardSummary, type DayCard, type DayMode } from "../../domain/day-card";
import { activityCover, activityFrame, cardFrame, FREE_DAY, seanceCover } from "../lib/covers";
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
  /** Note déjà écrite sur ce jour : montrée sur la carte, le bouton dit « Modifier la note ». */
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
const overline = computed(() => (undone.value ? "Au programme ce jour-là" : "Au programme"));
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
/** Toute la carte ouvre la séance : sa fiche, ou le détail de ce qui a été fait. */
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
const NOTE = computed<Side>(() => ({
  label: props.note ? "Modifier la note" : "Ajouter une note",
  event: "note",
  icon: NotebookPen,
  testid: "card-note",
}));
/**
 * Gestes à côté du bouton plein, dans l'ordre. Sans bouton plein, le premier porte son nom. Un jour
 * passé, la note passe devant : expliquer sert plus que changer le programme d'hier.
 */
const sides = computed<Side[]>(() => {
  const { state } = props.card;
  if (state === "planned" && isActivity.value)
    return [{ label: "Autre chose", event: "other", icon: ArrowLeftRight, testid: "card-other" }];
  if (state === "planned" || muted.value) return isPast.value ? [NOTE.value, MODIFY] : [MODIFY];
  if (state === "done") return props.modifiable ? [MODIFY, NOTE.value] : [NOTE.value];
  return state === "stopped" ? [NOTE.value] : [];
});
const named = computed(() => (main.value ? null : (sides.value[0] ?? null)));
const squares = computed(() => (main.value ? sides.value : sides.value.slice(1)));
function onSide(side: Side): void {
  if (side.event === "modify") emit("modify");
  else if (side.event === "other") emit("other");
  else emit("note");
}
/** Encre pleine pour les petites lignes : faite, ou posées sur la couverture (le gris s'y perd). */
const fullInk = computed(() => inverted.value || (!!cover.value && !muted.value));
</script>

<template>
  <section
    data-testid="day-card"
    :data-state="card.state"
    :data-undone="undone"
    class="relative isolate flex flex-col gap-3 overflow-hidden rounded-2xl p-4"
    :class="[
      cover ? 'plate min-h-46 border' : 'border bg-surface',
      undone || muted ? 'plate-off border-dashed border-border-strong' : 'border-border',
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
      <div :class="cover ? 'plate-halo max-w-[68%] text-balance' : ''">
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
      <div class="flex items-start gap-3">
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
        <!-- Sur toute la largeur, par-dessus la couverture : un halo papier détache le texte du trait. -->
        <div class="min-w-0 flex-1" :class="cover ? 'plate-halo max-w-[68%] text-balance' : ''">
          <p data-testid="card-overline" class="text-sm font-semibold text-muted-foreground">
            {{ overline }}
          </p>
          <button
            v-if="tappable"
            type="button"
            data-testid="card-title"
            class="block w-full border-0 bg-transparent p-0 text-left text-xl leading-tight font-bold after:absolute after:inset-0"
            :class="muted ? 'text-muted-foreground' : ''"
            @click="emit('view')"
          >
            {{ title }}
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
          <p v-if="note" data-testid="card-note-text" class="mt-1 line-clamp-2 text-sm italic">
            {{ note }}
          </p>
        </div>
      </div>

      <div
        v-if="main || named"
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
          v-else-if="named"
          type="button"
          variant="outline"
          size="xl"
          :class="cover ? 'bg-plate' : ''"
          :data-testid="named.testid"
          v-bind="named.event === 'modify' ? { 'aria-label': named.label } : {}"
          @click="onSide(named)"
        >
          <component :is="named.icon" class="size-5" aria-hidden="true" />
          {{ named.event === "modify" ? "Modifier" : named.label }}
        </Button>
        <button
          v-for="q in squares"
          :key="q.testid"
          type="button"
          :data-testid="q.testid"
          class="flex size-12 shrink-0 items-center justify-center rounded-lg border border-border-strong"
          :class="cover ? 'bg-plate' : 'bg-surface-2'"
          @click="onSide(q)"
        >
          <component :is="q.icon" class="size-5" aria-hidden="true" />
          <span class="sr-only">{{ q.label }}</span>
        </button>
      </div>
    </template>
  </section>
</template>
