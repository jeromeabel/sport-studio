<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ChevronLeft, NotebookPen } from "@lucide/vue";
import { dayMonth } from "../../domain/home";
import type { ReleveEntry, Sides } from "../../domain/journal";
import { choiceMode } from "../../domain/bilan";
import {
  conditionsText,
  isOldMeasure,
  isSided,
  isValidValue,
  sidesValue,
  type RepereView,
} from "../../domain/reperes";
import ReleveWhen from "./ReleveWhen.vue";
import RepereInput from "./RepereInput.vue";
import SidesInput from "./SidesInput.vue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * Noter un test (lots 17, 20), en plein écran : la question, le résultat, « Date » (jamais dans le futur), un mot.
 * `editing` : le résultat qu'on corrige ou efface. La première valeur proposée est la dernière.
 */
const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{ view: RepereView; today: string; editing?: ReleveEntry }>();
const emit = defineEmits<{
  save: [
    {
      value: number;
      date: string;
      sides?: Sides;
      time?: string;
      fasting?: true;
      note?: string;
    },
  ];
  remove: [];
}>();

const repere = computed(() => props.view.repere);
const value = ref<number | null>(null);
/** Niveau des deux côtés ; `null` tant qu'il en manque un. */
const sides = ref<Sides | null>(null);
/** Un ancien résultat noté sans les côtés se corrige comme il a été noté : rien d'inventé. */
const sided = computed(
  () =>
    isSided(repere.value) && (!props.editing || !!props.editing.sides || props.editing.value === 0),
);
const date = ref(props.today);
/** Une pesée dépend de l'heure et du repas : elle seule les demande. */
const weighing = computed(() => repere.value.kind === "poids");
const time = ref("");
const fasting = ref(false);
const clock = (d: Date): string =>
  `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const note = ref("");
const noteOpen = ref(false);
watch(
  open,
  (o) => {
    if (!o) return;
    const from = props.editing ?? props.view.last;
    // Une ancienne mesure (autre unité) n'est pas une valeur de ce test.
    value.value =
      from && !isOldMeasure(repere.value, from) && isValidValue(repere.value, from.value)
        ? from.value
        : null;
    sides.value = from?.sides && !isOldMeasure(repere.value, from) ? { ...from.sides } : null;
    date.value = props.editing?.date ?? props.today;
    time.value = props.editing ? (props.editing.time ?? "") : clock(new Date());
    // Jamais coché d'avance : ce serait inventer une condition.
    fasting.value = props.editing?.fasting === true;
    note.value = props.editing?.note ?? "";
    noteOpen.value = !!note.value;
  },
  { immediate: true },
);

const dateOk = computed(() => /^\d{4}-\d{2}-\d{2}$/.test(date.value) && date.value <= props.today);
/** Un poids à zéro serait une faute de frappe. */
const valid = computed(
  () =>
    dateOk.value &&
    (sided.value
      ? sides.value !== null
      : value.value !== null && isValidValue(repere.value, value.value)),
);
/** Un autre résultat déjà à cette date : il sera remplacé. */
const replaced = computed(() =>
  dateOk.value
    ? props.view.releves.find((e) => e.date === date.value && e.id !== props.editing?.id)
    : undefined,
);

/** Entrée enregistre, sauf sur un bouton (−/+ : le clic doit passer d'abord). */
function onEnter(e: KeyboardEvent): void {
  if ((e.target as HTMLElement | null)?.closest("button")) return;
  save();
}

function save(): void {
  const both = sided.value ? sides.value : null;
  const v = both ? sidesValue(both) : value.value;
  if (!valid.value || v === null) return;
  const n = note.value.trim();
  emit("save", {
    value: v,
    date: date.value,
    ...(both && { sides: both }),
    ...(weighing.value && time.value && { time: time.value }),
    ...(weighing.value && fasting.value && { fasting: true as const }),
    ...(n && { note: n }),
  });
  open.value = false;
}
function remove(): void {
  emit("remove");
  open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="releve-sheet"
      class="top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none bg-background p-0 sm:max-w-none"
    >
      <header class="mx-auto flex w-full max-w-xl shrink-0 items-center gap-3 px-4 pt-3">
        <Button
          type="button"
          variant="ghost"
          class="size-12 shrink-0 rounded-full bg-surface"
          aria-label="Retour sans enregistrer"
          data-testid="releve-close"
          @click="open = false"
        >
          <ChevronLeft class="size-6" aria-hidden="true" />
        </Button>
        <DialogTitle class="min-w-0 flex-1 text-xl leading-tight font-bold text-balance">{{
          repere.label
        }}</DialogTitle>
        <Button
          type="button"
          variant="outline"
          class="size-12 shrink-0 rounded-full"
          aria-label="Ajouter une note"
          :aria-expanded="noteOpen"
          @click="noteOpen = true"
        >
          <NotebookPen class="size-5" aria-hidden="true" />
        </Button>
      </header>

      <div class="min-h-0 flex-1 overflow-y-auto">
        <div class="mx-auto flex max-w-xl flex-col gap-4 px-4 pt-4 pb-4">
          <div class="flex flex-col gap-1">
            <DialogDescription v-if="!repere.question" class="sr-only"
              >Résultat du test</DialogDescription
            >
            <DialogDescription
              v-else
              data-testid="releve-question"
              class="text-lg text-balance text-foreground"
              >{{ repere.question }}</DialogDescription
            >
            <p
              v-if="view.last && !editing"
              data-testid="releve-last"
              class="text-base text-muted-foreground"
            >
              Dernière fois : {{ view.last.text }}, {{ dayMonth(view.last.date)
              }}{{ conditionsText(view.last) }}
            </p>
          </div>
          <ReleveWhen v-if="!weighing" v-model:date="date" :today="today" :replaced="replaced" />

          <label v-if="noteOpen" class="flex flex-col gap-1">
            <span class="text-base">Note</span>
            <textarea
              v-model="note"
              rows="2"
              class="rounded-lg border border-border bg-background p-2 text-base"
            />
          </label>

          <div @keydown.enter="onEnter">
            <SidesInput
              v-if="sided"
              v-model="sides"
              :repere="repere"
              :allow-none="choiceMode(repere) !== 'pair'"
            />
            <RepereInput v-else v-model="value" :repere="repere" />
          </div>
          <ReleveWhen
            v-if="weighing"
            v-model:date="date"
            v-model:time="time"
            v-model:fasting="fasting"
            weighing
            :today="today"
            :replaced="replaced"
          />

          <Button
            v-if="editing"
            type="button"
            variant="ghost"
            size="xl"
            class="self-start"
            data-testid="releve-remove"
            @click="remove"
            >Effacer</Button
          >
        </div>
      </div>

      <footer
        class="mx-auto w-full max-w-xl shrink-0 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <Button
          type="button"
          size="primary-action"
          :disabled="!valid"
          data-stable="bouton"
          @click="save"
          >Enregistrer</Button
        >
      </footer>
    </DialogContent>
  </Dialog>
</template>
