<script setup lang="ts">
import { computed, onBeforeUnmount, useId } from "vue";
import { ChevronDown, ImageOff, TextQuote, TriangleAlert } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { formatDose } from "../../../domain/dose-view";
import type { Exercise, Step } from "../../../domain/schema";
import type { StepForm } from "../seance";
import { studioImageUrl } from "../store";
import { DOSE_COL } from "../layout";
import DayChips from "./DayChips.vue";
import DoseFields from "./DoseFields.vue";

/**
 * Une étape en une ligne : vignette, nom, marques, texte affiché, six champs de dose ; le dépli
 * porte jours, statut, texte affiché, exercice et id, et les déplacements. Chaque modification
 * remonte l'étape entière (`update:step`).
 */
const props = defineProps<{
  step: StepForm;
  exercises: Exercise[];
  /** Exercice pas encore utilisé dans une séance enregistrée. */
  isNew: boolean;
  open: boolean;
  /** Erreurs de l'API par champ (`label`, `dose.reps`, `""` pour l'étape). */
  errors: Record<string, string>;
  /** Une image de posture de l'exercice manque sur le disque (`missingImage`). */
  imageMissing?: boolean;
  /** Texte tapé des champs de dose invalides (retour de détour), relayé à `DoseFields`. */
  rawText?: Record<string, string>;
}>();
const emit = defineEmits<{
  "update:step": [StepForm];
  toggle: [];
  up: [];
  down: [];
  remove: [];
  "open-exercise": [slug: string];
  /** Saisie de dose valide ou non (une dose invalide n'atteint pas l'étape). */
  valid: [boolean];
  /** Texte des champs de dose invalides, relayé de `DoseFields`. */
  "update:rawText": [Record<string, string>];
}>();

const id = useId();

// Étape retirée ou remontée : sa saisie invalide disparaît avec elle.
onBeforeUnmount(() => emit("valid", true));

const exercise = computed(() =>
  props.step.slug ? props.exercises.find((e) => e.slug === props.step.slug) : undefined,
);
const posture = computed(() => {
  const image = exercise.value?.postures[0]?.image;
  return exercise.value && image && !props.imageMissing
    ? studioImageUrl(exercise.value, image)
    : undefined;
});

const marks = computed(() => [
  ...(props.isNew ? ["Nouveau"] : []),
  ...(props.step.slug && !exercise.value ? ["introuvable"] : []),
  ...(exercise.value && !posture.value ? ["Sans image"] : []),
]);

const subline = computed(() => {
  const detail = props.step.detail ?? "";
  if (props.step.slug) return detail;
  if (props.step.repere) return `Test : ${props.step.repere}`;
  return detail ? `Texte seul · ${detail}` : "Texte seul";
});

/** Étape modifiée ; une valeur `undefined` retire le champ. */
function patch(p: Partial<Omit<Step, "id">>): void {
  const next = { ...props.step, ...p } as Record<string, unknown>;
  for (const [k, v] of Object.entries(next)) if (v === undefined) delete next[k];
  emit("update:step", next as StepForm);
}

/** Texte généré par le formateur de dose ; jamais automatique, `detail` reste libre. */
const fillDetail = () => props.step.dose && patch({ detail: formatDose(props.step.dose) });
const text = (v: string) => (v === "" ? undefined : v);

const errorLines = computed(() =>
  Object.entries(props.errors).map(([k, m]) => (k ? `${k} : ${m}` : m)),
);
const mark = "rounded-sm border border-border px-1.5 text-xs font-medium text-muted-foreground";
</script>

<template>
  <li
    class="flex flex-col gap-3 border-b border-border py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    tabindex="-1"
    data-testid="step"
    :data-step-id="step.id"
  >
    <div class="grid grid-cols-[2.5rem_minmax(0,1fr)_auto_2.5rem] items-center gap-3">
      <span
        class="flex size-10 items-center justify-center overflow-hidden rounded-md bg-surface text-muted-foreground"
        :title="
          step.slug ? (posture ? undefined : 'Sans image') : step.repere ? 'Test' : 'Texte seul'
        "
      >
        <img v-if="posture" :src="posture" alt="" class="size-full object-contain" />
        <ImageOff v-else-if="step.slug" class="size-5" aria-hidden="true" />
        <TextQuote v-else class="size-5" aria-hidden="true" />
      </span>

      <div class="flex min-w-0 flex-col">
        <span class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span data-testid="step-name" class="font-semibold">
            <button
              v-if="exercise"
              type="button"
              data-action="open-exercise"
              class="text-left underline underline-offset-4"
              @click="emit('open-exercise', exercise.slug)"
            >
              {{ step.label }}
            </button>
            <template v-else>{{ step.label || "Sans nom" }}</template>
          </span>
          <span v-for="m in marks" :key="m" data-mark :class="mark">{{ m }}</span>
          <span
            v-if="step.status === 'caution'"
            data-mark
            class="flex items-center gap-1 text-sm font-medium text-state-caution"
          >
            <TriangleAlert class="size-4" aria-hidden="true" />prudence
          </span>
          <span v-else-if="step.status === 'paused'" data-mark :class="mark">en pause</span>
        </span>
        <span v-if="subline" class="truncate text-sm text-muted-foreground">{{ subline }}</span>
      </div>

      <DoseFields
        inline
        :class="DOSE_COL"
        :model-value="step.dose"
        :raw-text="rawText"
        @update:model-value="patch({ dose: $event })"
        @valid="emit('valid', $event)"
        @update:raw-text="emit('update:rawText', $event)"
      />

      <Button
        type="button"
        variant="ghost"
        size="icon"
        data-action="toggle"
        :aria-expanded="open"
        aria-label="Détails de l'étape"
        @click="emit('toggle')"
      >
        <ChevronDown :class="open ? 'rotate-180' : ''" aria-hidden="true" />
      </Button>
    </div>

    <div v-if="open" data-testid="step-details" class="flex flex-col gap-3 pb-2 pl-13">
      <div class="grid grid-cols-[repeat(auto-fit,minmax(14rem,1fr))] gap-3">
        <div class="flex flex-col gap-1">
          <label :for="`${id}-label`" class="text-sm text-muted-foreground">Nom</label>
          <input
            :id="`${id}-label`"
            :value="step.label"
            data-field="label"
            class="rounded-md border border-border bg-background px-2 py-1"
            @input="patch({ label: ($event.target as HTMLInputElement).value })"
          />
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-sm text-muted-foreground">Jours</span>
          <DayChips :model-value="step.days" @update:model-value="patch({ days: $event })" />
        </div>
        <div class="flex flex-col gap-1">
          <label :for="`${id}-status`" class="text-sm text-muted-foreground">Statut</label>
          <select
            :id="`${id}-status`"
            :value="step.status ?? ''"
            data-field="status"
            class="rounded-md border border-border bg-background px-2 py-1"
            @change="
              patch({
                status: (($event.target as HTMLSelectElement).value || undefined) as Step['status'],
              })
            "
          >
            <option value="">Aucun</option>
            <option value="paused">en pause (masquée au téléphone)</option>
            <option value="caution">prudence (avertissement)</option>
          </select>
        </div>
      </div>

      <div class="flex flex-col gap-1">
        <label :for="`${id}-detail`" class="text-sm text-muted-foreground">Texte affiché</label>
        <div class="flex items-center gap-2">
          <input
            :id="`${id}-detail`"
            :value="step.detail ?? ''"
            data-field="detail"
            class="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1"
            @input="patch({ detail: text(($event.target as HTMLInputElement).value) })"
          />
          <Button
            type="button"
            variant="ghost"
            :disabled="!step.dose"
            data-action="fill-detail"
            @click="fillDetail"
          >
            Remplir depuis la dose
          </Button>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span class="text-muted-foreground">Exercice</span>
        <button
          v-if="exercise"
          type="button"
          class="font-semibold underline underline-offset-4"
          @click="emit('open-exercise', exercise.slug)"
        >
          {{ exercise.name }}
        </button>
        <span v-else-if="step.slug">« {{ step.slug }} » introuvable dans les exercices</span>
        <span v-else-if="step.repere">test « {{ step.repere }} »</span>
        <span v-else>texte seul</span>
        <span data-field="id" class="text-muted-foreground" title="Identifiant stable">
          id {{ step.id }}
        </span>
        <span class="ml-auto flex gap-1">
          <Button type="button" variant="ghost" data-action="step-up" @click="emit('up')">
            Monter
          </Button>
          <Button type="button" variant="ghost" data-action="step-down" @click="emit('down')">
            Descendre
          </Button>
          <Button type="button" variant="ghost" data-action="remove-step" @click="emit('remove')">
            Retirer
          </Button>
        </span>
      </div>
    </div>

    <ul v-if="errorLines.length" class="list-disc pl-18 text-sm text-destructive">
      <li v-for="e in errorLines" :key="e">{{ e }}</li>
    </ul>
    <!-- Avertissements de règles de l'étape, dans son <li>. -->
    <slot />
  </li>
</template>
