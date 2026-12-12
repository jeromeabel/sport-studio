<script setup lang="ts">
import { computed } from "vue";
import { ArrowLeftRight, Check, ChevronRight, NotebookPen, Play } from "@lucide/vue";
import {
  cardReplaces,
  cardSummary,
  cardTitleTier,
  type DayCard,
  type DayMode,
} from "../../domain/day-card";
import { seanceCover } from "../lib/covers";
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
}>();
const emit = defineEmits<{
  start: [];
  resume: [];
  undo: [];
  /** « Modifier la séance » : ouvre la feuille des choix (reporter, changer, retirer). */
  modify: [];
  view: [];
  other: [];
  note: [];
  doneActivity: [];
  declare: [];
  undeclare: [];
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
/** Faite, retirée ou décalée : carte calme (surface + contour), couverture en petite plaque. */
const quiet = computed(() => inverted.value || muted.value);
/** Grande couverture à droite : seulement sur la carte active (prévue, en cours, arrêtée). */
const bigCover = computed(() => cover.value !== null && !quiet.value);
const titleSize = computed(() =>
  bigCover.value && cardTitleTier(title.value) === "title" ? "text-lg" : "text-xl",
);
/** « Modifier » : la feuille des choix pour une séance ; une activité n'a que « Autre chose ». */
const canModify = computed(() => props.card.state === "planned");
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
    :class="[bigCover ? 'plate min-h-46 border border-border' : 'border border-border bg-surface']"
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
      <!-- Couverture : encre sur papier, ancrée en bas à droite ; décorative. Hauteur fixe et
           figure entière (`object-contain`) : elle ne grossit ni ne se recadre quand la carte
           grandit. Elle prend le tiers droit : le texte et les boutons ne passent jamais dessus. -->
      <div
        v-if="bigCover && cover"
        data-testid="card-cover"
        class="pointer-events-none absolute right-0 bottom-0 h-46 w-[36%] pt-2 pr-2"
        aria-hidden="true"
      >
        <img :src="cover" alt="" class="size-full object-contain object-bottom" />
      </div>

      <div class="relative flex items-start gap-3" :class="bigCover ? 'w-[64%]' : ''">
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
        <div class="min-w-0 flex-1">
          <p data-testid="card-overline" class="text-sm font-semibold text-muted-foreground">
            {{ overline }}
          </p>
          <!-- Le chevron suit le dernier mot (insécable) : jamais seul au bout d'une ligne. -->
          <button
            v-if="titleTappable"
            type="button"
            data-testid="card-title"
            class="block min-h-12 w-full border-0 bg-transparent p-0 text-left leading-tight font-bold"
            :class="titleSize"
            @click="emit('view')"
          >
            {{ titleHead
            }}<span data-testid="card-title-last" class="whitespace-nowrap"
              >{{ titleLast }}&nbsp;<ChevronRight
                class="inline size-5 align-[-0.125em]"
                aria-hidden="true"
            /></span>
          </button>
          <p v-else class="font-bold" :class="[titleSize, muted ? 'text-muted-foreground' : '']">
            {{ title }}
          </p>
          <p
            v-if="summary"
            data-testid="card-summary"
            class="flex items-center gap-2 text-sm"
            :class="inverted ? '' : 'text-muted-foreground'"
          >
            <!-- « Fait » par inversion : la pastille pleine, comme dans la bande de la semaine. -->
            <span
              v-if="inverted"
              data-testid="card-done-mark"
              class="flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground text-background"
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
            :class="inverted ? '' : 'text-muted-foreground'"
          >
            {{ replacesLine }}
          </p>
        </div>
        <!-- Carte calme : la couverture sur une petite plaque papier arrondie, à droite. -->
        <div
          v-if="quiet && cover"
          data-testid="card-cover"
          class="pointer-events-none size-20 shrink-0 overflow-hidden rounded-xl bg-plate"
          aria-hidden="true"
        >
          <img
            :src="cover"
            alt=""
            class="size-full object-cover object-top pt-1"
            :class="muted ? 'opacity-60' : ''"
          />
        </div>
      </div>

      <!-- Le bouton principal et « Modifier » (⇄) sur une ligne, comme sur la maquette. -->
      <div
        v-if="main || canModify"
        class="relative mt-auto flex items-center gap-2"
        :class="bigCover ? 'w-[64%]' : ''"
      >
        <Button
          v-if="main"
          type="button"
          :variant="secondary && !main.plain ? 'outline' : 'default'"
          :size="bigCover ? 'xl' : 'primary-action'"
          :class="bigCover ? 'min-h-14 min-w-0 shrink' : 'flex-1'"
          @click="onMain"
        >
          <Play v-if="main.play" class="size-5" aria-hidden="true" />
          {{ main.label }}
        </Button>
        <template v-if="canModify">
          <!-- Activité : rien à reporter ni à retirer (R9), « Autre chose » en un tap. -->
          <button
            v-if="isActivity"
            type="button"
            data-testid="card-other"
            class="flex size-12 shrink-0 items-center justify-center rounded-lg border border-border-strong bg-surface-2"
            @click="emit('other')"
          >
            <ArrowLeftRight class="size-5" aria-hidden="true" />
            <span class="sr-only">Autre chose</span>
          </button>
          <button
            v-else-if="main"
            type="button"
            data-testid="card-modify"
            class="flex size-12 shrink-0 items-center justify-center rounded-lg border border-border-strong bg-surface-2"
            @click="emit('modify')"
          >
            <ArrowLeftRight class="size-5" aria-hidden="true" />
            <span class="sr-only">Modifier la séance</span>
          </button>
          <!-- Sans bouton principal (jour à venir) : le geste porte son nom. -->
          <Button
            v-else
            type="button"
            variant="outline"
            size="xl"
            data-testid="card-modify"
            aria-label="Modifier la séance"
            @click="emit('modify')"
          >
            <ArrowLeftRight class="size-5" aria-hidden="true" />
            Modifier
          </Button>
        </template>
      </div>

      <Button
        v-if="card.state === 'dropped' || card.state === 'moved'"
        type="button"
        variant="outline"
        size="xl"
        class="relative mt-auto self-start"
        @click="emit('undo')"
        >Finalement, je la fais</Button
      >
      <div
        v-else-if="card.state === 'done' || card.state === 'stopped'"
        class="relative flex flex-wrap items-center gap-2"
        :class="[main ? '' : 'mt-auto', bigCover ? 'w-[64%]' : '']"
      >
        <Button
          v-if="card.state === 'done' && !isToday && declared"
          type="button"
          variant="outline"
          size="xl"
          @click="emit('undeclare')"
          >Pas faite finalement</Button
        >
        <Button type="button" variant="outline" size="xl" @click="emit('note')">
          <NotebookPen class="size-5" aria-hidden="true" />
          Ajouter une note
        </Button>
      </div>
    </template>
  </section>
</template>
