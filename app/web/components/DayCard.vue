<script setup lang="ts">
import { computed } from "vue";
import { ChevronRight, NotebookPen } from "@lucide/vue";
import { cardSummary, DROP_LABEL, type DayCard, type DayMode } from "../../domain/day-card";
import { activityIcon, seanceIcon } from "../lib/seance-icons";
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
  return s.kind === "seance" ? seanceIcon(s.type) : activityIcon(s.activity);
});
const summary = computed(() => cardSummary(props.card, props.mode));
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
    class="flex flex-col gap-3 rounded-2xl p-4"
    :class="inverted ? 'bg-foreground text-background' : 'hover-tint bg-surface'"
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
      <div class="flex items-start gap-3">
        <component :is="icon" v-if="icon" class="size-6 shrink-0" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <button
            v-if="titleTappable"
            type="button"
            data-testid="card-title"
            class="flex min-h-12 w-full items-center gap-1 border-0 bg-transparent p-0 text-left text-xl font-semibold"
            @click="emit('view')"
          >
            <span class="min-w-0 flex-1">{{ title }}</span>
            <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
          </button>
          <p v-else class="text-xl font-semibold" :class="muted ? 'text-muted-foreground' : ''">
            {{ title }}
          </p>
          <p class="text-base" :class="inverted ? '' : 'text-muted-foreground'">{{ summary }}</p>
        </div>
      </div>

      <Button
        v-if="card.state === 'planned' && isActivity && !isFuture"
        type="button"
        :variant="secondary ? 'outline' : 'default'"
        size="primary-action"
        @click="emit('doneActivity')"
        >C'est fait</Button
      >
      <Button
        v-else-if="card.state === 'planned' && canStart && isToday"
        type="button"
        :variant="secondary ? 'outline' : 'default'"
        size="primary-action"
        @click="emit('start')"
        >Commencer</Button
      >
      <Button
        v-else-if="card.state === 'planned' && canStart && isPast"
        type="button"
        :variant="secondary ? 'outline' : 'default'"
        size="primary-action"
        @click="emit('declare')"
        >Je l'ai faite</Button
      >
      <Button
        v-else-if="card.state === 'running' && isToday"
        type="button"
        variant="default"
        size="primary-action"
        @click="emit('resume')"
        >Reprendre</Button
      >
      <Button
        v-else-if="resumeLabel"
        type="button"
        variant="default"
        size="primary-action"
        @click="emit('resume')"
        >{{ resumeLabel }}</Button
      >
      <!-- Arrêtée sans reprise possible : elle se déclare faite, comme une séance prévue. -->
      <Button
        v-else-if="card.state === 'stopped' && !isFuture"
        type="button"
        :variant="secondary ? 'outline' : 'default'"
        size="primary-action"
        @click="emit('declare')"
        >Je l'ai faite</Button
      >

      <!-- Activité : « Autre chose » seulement. Le titre à chevron remplace « Voir ». -->
      <div v-if="card.state === 'planned'" class="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Button
          v-if="!isActivity"
          type="button"
          variant="outline"
          size="xl"
          @click="emit('drop')"
          >{{ dropLabel }}</Button
        >
        <button
          type="button"
          class="flex min-h-12 items-center gap-1 text-lg"
          @click="emit('other')"
        >
          <span class="underline underline-offset-4">Autre chose</span>
          <ChevronRight class="size-5" aria-hidden="true" />
        </button>
      </div>
      <Button
        v-else-if="card.state === 'dropped' || card.state === 'moved'"
        type="button"
        variant="outline"
        size="xl"
        @click="emit('undo')"
        >Finalement, je la fais</Button
      >
      <template v-else-if="card.state === 'done' || card.state === 'stopped'">
        <Button
          v-if="card.state === 'done' && !isToday && declared"
          type="button"
          variant="outline"
          size="xl"
          :class="noteClass"
          @click="emit('undeclare')"
          >Pas faite finalement</Button
        >
        <Button type="button" variant="outline" size="xl" :class="noteClass" @click="emit('note')">
          <NotebookPen class="size-5" aria-hidden="true" />
          Ajouter une note
        </Button>
      </template>
      <!-- Hors de la chaîne : l'aide ne dépend pas de l'ordre des branches. -->
      <p
        v-if="card.state === 'planned' && isFuture && !isActivity"
        class="text-sm text-muted-foreground"
      >
        Ne change que ce jour.
      </p>
    </template>
  </section>
</template>
