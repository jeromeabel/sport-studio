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
import { Button } from "@/components/ui/button";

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
/** Faite ou arrêtée : pastille ronde noire avant le surtitre ; les autres états, mot en contour. */
const badge = computed(() =>
  props.card.state === "done" ? Check : props.card.state === "stopped" ? Pause : null,
);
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
  event: "start" | "resume" | "declare" | "doneActivity" | "restore";
  plain?: boolean;
  /** En contour, même sans autre séance en cours. */
  outline?: boolean;
  icon: Component;
  /** Rond noir sans mot : flèche (ouvre la fiche, qui porte « Commencer ») ou lecture (reprend). */
  iconOnly?: boolean;
};
const main = computed<Main | null>(() => {
  const { state } = props.card;
  if (state === "planned" && isActivity.value && !isFuture.value)
    return { label: "Fait", event: "doneActivity", icon: Circle };
  if (state === "planned" && canStart.value && isToday.value)
    return { label: "Ouvrir la séance", event: "start", icon: ChevronRight, iconOnly: true };
  if (state === "planned" && canStart.value && isPast.value)
    return { label: "Fait", event: "declare", icon: Circle };
  if (state === "running" && isToday.value)
    return { label: "Reprendre", event: "resume", plain: true, icon: Play };
  if (resumeLabel.value)
    return { label: resumeLabel.value, event: "resume", plain: true, icon: Play, iconOnly: true };
  // Arrêtée sans reprise possible : elle se déclare faite, comme une séance prévue.
  if (state === "stopped" && !isFuture.value)
    return { label: "Fait", event: "declare", icon: Circle };
  // Retirée ou décalée : « Remettre » prend la place et la forme du bouton qu'elle avait, rien ne bouge.
  if ((state === "dropped" || state === "moved") && !isFuture.value) {
    const label = isToday.value ? "Remettre aujourd'hui" : "Remettre ce jour-là";
    return canStart.value && isToday.value && !isActivity.value
      ? { label, event: "restore", icon: Undo2, iconOnly: true, outline: true }
      : { label: "Remettre", event: "restore", icon: Undo2, outline: true };
  }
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
/**
 * À côté du bouton principal, un seul geste : « Modifier ». Seul, il porte son nom.
 * La note a son bouton en haut à droite, ou juste avant lui sur une carte faite (`noteBelow`).
 */
const canModify = computed(() => {
  const { state } = props.card;
  if (state === "running" || state === "empty") return false;
  return state !== "done" || props.modifiable === true;
});
/**
 * Une note se pose sur un jour qui a quelque chose à raconter ; à venir, seulement si elle existe.
 * Une note déjà écrite (du jour, par la page Notes) reste toujours ouvrable, quel que soit l'état.
 */
const showNote = computed(() => {
  if (props.note) return true;
  const { state } = props.card;
  if (state === "running" || isFuture.value) return false;
  if (state === "empty") return true;
  return state !== "planned" || (isPast.value && !isActivity.value);
});
/** Faite : la note rejoint « Modifier » en bas à gauche ; ailleurs, en haut à droite. */
const noteBelow = computed(() => showNote.value && props.card.state === "done");
const noteOnTop = computed(() => showNote.value && !noteBelow.value);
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
    :class="[
      cover ? 'plate' : 'bg-surface',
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

    <CardConfetti v-if="cover && card.state === 'done'" />

    <template v-if="card.state === 'empty'">
      <div :class="cover ? 'plate-outline max-w-[68%] text-balance' : ''">
        <p class="text-xl font-bold">{{ freeTitle(date, mode) }}</p>
      </div>
      <Button
        v-if="!isFuture"
        type="button"
        variant="outline"
        size="icon"
        data-testid="card-add"
        class="relative z-10 mt-auto size-12 self-start rounded-full"
        :class="cover ? 'bg-plate' : ''"
        @click="emit('other')"
      >
        <Plus class="size-5" aria-hidden="true" />
        <span class="sr-only">Ajouter une séance ou une activité</span>
      </Button>
    </template>
    <template v-else>
      <!-- Surtitre et état sur une même ligne, au même endroit dans tous les états ; le coin droit
           reste libre pour la note. -->
      <div
        class="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1"
        :class="[cover ? 'plate-halo' : '', noteOnTop ? 'pr-11' : '']"
      >
        <!-- « Fait » par inversion : rond plein et coche ; arrêtée : rond plein et pause. -->
        <span
          v-if="badge"
          data-testid="card-badge"
          class="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground"
          :class="cover ? 'text-plate' : 'text-background'"
          aria-hidden="true"
        >
          <component :is="badge" class="size-3.5" />
        </span>
        <p
          v-if="card.state !== 'stopped'"
          data-testid="card-overline"
          class="text-sm font-semibold"
          :class="badge ? '' : 'text-muted-foreground'"
        >
          {{ overline }}
        </p>
        <p
          v-if="status"
          data-testid="card-status"
          :data-tone="status.tone"
          class="text-sm font-semibold"
          :class="
            card.state === 'done'
              ? 'sr-only'
              : badge
                ? ''
                : [
                    'flex h-6 items-center rounded-full border border-border-strong px-2 text-shadow-none',
                    cover ? 'bg-plate' : '',
                  ]
          "
        >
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
          <p
            v-if="minutes !== undefined"
            data-testid="card-minutes"
            class="mt-0.5 text-sm"
            :class="fullInk ? '' : 'text-muted-foreground'"
          >
            {{ minutes }} min
          </p>
          <p
            v-if="summary"
            data-testid="card-summary"
            class="mt-0.5 text-sm first-letter:uppercase"
            :class="fullInk ? '' : 'text-muted-foreground'"
          >
            {{ summary }}
          </p>
          <div
            v-if="dashes.length"
            data-testid="card-dashes"
            class="mt-2.5 flex max-w-30 gap-1"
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

      <div
        v-if="main || canModify || noteBelow"
        class="pointer-events-none relative z-10 mt-auto flex items-center gap-2 *:pointer-events-auto"
      >
        <Button
          v-if="noteBelow"
          type="button"
          variant="ghost"
          size="icon"
          data-testid="card-note"
          class="relative size-12 rounded-full"
          :class="cover ? 'bg-white' : 'bg-surface-2'"
          @click="emit('note')"
        >
          <NotebookPen class="size-5" aria-hidden="true" />
          <span
            v-if="note"
            data-testid="card-note-dot"
            class="absolute top-2 right-2 size-2.5 rounded-full bg-foreground"
            aria-hidden="true"
          />
          <span class="sr-only">{{ noteLabel }}</span>
        </Button>
        <Button
          v-if="main?.iconOnly"
          type="button"
          :variant="outlined ? 'outline' : 'default'"
          size="icon"
          data-testid="card-open"
          class="size-12 rounded-full"
          :class="cover && outlined ? 'bg-plate' : ''"
          @click="onMain"
        >
          <component :is="main.icon" class="size-5" aria-hidden="true" />
          <span class="sr-only">{{ main.label }}</span>
        </Button>
        <Button
          v-else-if="main"
          type="button"
          :variant="outlined ? 'outline' : 'default'"
          :size="cover ? 'xl' : 'primary-action'"
          :data-testid="main.event === 'restore' ? 'card-restore' : undefined"
          :class="cover ? ['min-w-36', outlined ? 'bg-plate' : ''] : 'flex-1'"
          @click="onMain"
        >
          <component :is="main.icon" class="size-5" aria-hidden="true" />
          {{ main.label }}
        </Button>
        <!-- Sans bouton plein : le geste porte son nom, à la même place. -->
        <Button
          v-else-if="!noteBelow"
          type="button"
          variant="outline"
          size="xl"
          :class="cover ? 'bg-plate' : ''"
          data-testid="card-modify"
          @click="emit('modify')"
        >
          <Pencil class="size-5" aria-hidden="true" />
          Modifier
        </Button>
        <button
          v-if="(main || noteBelow) && canModify"
          type="button"
          data-testid="card-modify"
          class="flex size-12 shrink-0 items-center justify-center rounded-full"
          :class="
            noteBelow
              ? cover
                ? 'bg-white'
                : 'bg-surface-2'
              : ['border border-border-strong', cover ? 'bg-plate' : 'bg-surface-2']
          "
          @click="emit('modify')"
        >
          <Pencil class="size-5" aria-hidden="true" />
          <span class="sr-only">Modifier</span>
        </button>
      </div>
    </template>

    <!-- La note a sa place à part, en haut à droite ; le point dit qu'il y en a déjà une. En dernier dans le
         document : le titre et le geste du jour se lisent avant. -->
    <button
      v-if="noteOnTop"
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
        class="absolute top-2 right-2 size-2.5 rounded-full bg-foreground"
        aria-hidden="true"
      />
      <span class="sr-only">{{ noteLabel }}</span>
    </button>
  </section>
</template>
