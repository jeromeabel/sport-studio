<script setup lang="ts">
import { computed } from "vue";
import { ArrowLeftRight, ChevronRight, NotebookPen, Play } from "@lucide/vue";
import { cardSummary, DROP_LABEL, type DayCard, type DayMode } from "../../domain/day-card";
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
  drop: [];
  undo: [];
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
const inverted = computed(() => props.card.state === "done");
/** Retirée ou décalée : le titre s'efface, sans barre (le résumé dit déjà pourquoi). */
const muted = computed(() => props.card.state === "dropped" || props.card.state === "moved");
const canStart = computed(() => subject.value?.kind === "seance" && subject.value.exercises > 0);
const isActivity = computed(() => subject.value?.kind === "activity");
const isToday = computed(() => props.mode === "today");
const isPast = computed(() => props.mode === "past");
const isFuture = computed(() => props.mode === "future");
const dropLabel = computed(() => DROP_LABEL[props.mode]);
const resumeLabel = computed(() =>
  !isToday.value
    ? null
    : props.card.state === "stopped" && props.card.resumeAt !== undefined
      ? `Reprendre à l'exercice ${props.card.resumeAt}`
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
const noteClass = computed(() =>
  inverted.value
    ? "border-background/60 bg-transparent text-background hover:bg-transparent hover:text-background"
    : "",
);
</script>

<template>
  <section
    data-testid="day-card"
    :data-state="card.state"
    class="relative flex flex-col gap-3 overflow-hidden rounded-2xl p-4"
    :class="[
      inverted ? 'bg-foreground text-background' : cover ? 'plate' : 'hover-tint bg-surface',
      cover && 'min-h-46',
    ]"
  >
    <template v-if="card.state === 'empty'">
      <p class="text-xl font-semibold">{{ summary }}</p>
      <button
        v-if="!isFuture"
        type="button"
        class="flex min-h-12 items-center gap-1 self-start text-lg"
        @click="emit('other')"
      >
        <span class="underline underline-offset-4">Autre chose</span>
        <ChevronRight class="size-5" aria-hidden="true" />
      </button>
    </template>
    <template v-else>
      <!-- Couverture : encre sur papier, à droite, coupée en bas ; décorative. -->
      <div
        v-if="cover"
        data-testid="card-cover"
        class="pointer-events-none absolute inset-y-0 right-0 w-[46%] bg-plate"
        aria-hidden="true"
      >
        <img
          :src="cover"
          alt=""
          class="size-full object-cover object-top pt-2"
          :class="muted ? 'opacity-40' : ''"
        />
      </div>

      <div class="relative flex items-start gap-3" :class="cover ? 'w-[58%]' : ''">
        <component :is="icon" v-if="icon && !cover" class="size-6 shrink-0" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <p
            data-testid="card-overline"
            class="text-sm font-semibold"
            :class="inverted ? '' : 'text-muted-foreground'"
          >
            {{ overline }}
          </p>
          <button
            v-if="titleTappable"
            type="button"
            data-testid="card-title"
            class="flex min-h-12 w-full items-center gap-1 border-0 bg-transparent p-0 text-left text-xl leading-tight font-bold"
            @click="emit('view')"
          >
            <span class="min-w-0">{{ title }}</span>
            <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
          </button>
          <p v-else class="text-xl font-bold" :class="muted ? 'text-muted-foreground' : ''">
            {{ title }}
          </p>
          <p v-if="summary" class="text-sm" :class="inverted ? '' : 'text-muted-foreground'">
            {{ summary }}
          </p>
        </div>
      </div>

      <!-- Le bouton principal et « Autre chose » (⇄) sur une ligne, comme sur la maquette. -->
      <div v-if="main" class="relative mt-auto flex items-center gap-2">
        <Button
          type="button"
          :variant="secondary && !main.plain ? 'outline' : 'default'"
          :size="cover ? 'xl' : 'primary-action'"
          :class="cover ? 'px-3 text-base font-semibold' : 'flex-1'"
          @click="onMain"
        >
          <Play v-if="main.play" class="size-5" aria-hidden="true" />
          {{ main.label }}
        </Button>
        <button
          v-if="card.state === 'planned'"
          type="button"
          data-testid="card-other"
          class="flex size-12 shrink-0 items-center justify-center rounded-lg bg-surface-2"
          @click="emit('other')"
        >
          <ArrowLeftRight class="size-5" aria-hidden="true" />
          <span class="sr-only">Autre chose</span>
        </button>
      </div>

      <!-- Activité : « Autre chose » seulement. Le titre à chevron remplace « Voir ». -->
      <div
        v-if="card.state === 'planned' && (!isActivity || !main)"
        class="relative flex flex-wrap items-center gap-2"
      >
        <Button
          v-if="!isActivity"
          type="button"
          variant="outline"
          size="xl"
          class="px-3 text-base"
          @click="emit('drop')"
          >{{ dropLabel }}</Button
        >
        <button
          v-if="!main"
          type="button"
          data-testid="card-other"
          class="flex size-12 shrink-0 items-center justify-center rounded-lg bg-surface-2"
          @click="emit('other')"
        >
          <ArrowLeftRight class="size-5" aria-hidden="true" />
          <span class="sr-only">Autre chose</span>
        </button>
      </div>
      <Button
        v-else-if="card.state === 'dropped' || card.state === 'moved'"
        type="button"
        variant="outline"
        size="xl"
        class="relative mt-auto self-start px-3 text-base"
        @click="emit('undo')"
        >Finalement, je la fais</Button
      >
      <div
        v-else-if="card.state === 'done' || card.state === 'stopped'"
        class="relative flex flex-wrap items-center gap-2"
        :class="main ? '' : 'mt-auto'"
      >
        <Button
          v-if="card.state === 'done' && !isToday && declared"
          type="button"
          variant="outline"
          size="xl"
          class="px-3 text-base"
          :class="noteClass"
          @click="emit('undeclare')"
          >Pas faite finalement</Button
        >
        <Button
          type="button"
          variant="outline"
          size="xl"
          class="px-3 text-base"
          :class="noteClass"
          @click="emit('note')"
        >
          <NotebookPen class="size-5" aria-hidden="true" />
          Ajouter une note
        </Button>
      </div>
      <!-- Hors de la chaîne : l'aide ne dépend pas de l'ordre des branches. -->
      <p
        v-if="card.state === 'planned' && isFuture && !isActivity"
        class="relative text-sm text-muted-foreground"
        :class="cover ? 'w-[58%]' : ''"
      >
        Ne change que ce jour.
      </p>
    </template>
  </section>
</template>
