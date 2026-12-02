<script setup lang="ts">
import { onBeforeUnmount, useId } from "vue";
import { ArrowDown, ArrowUp, X } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { formatDose } from "../../../domain/dose-view";
import type { Step } from "../../../domain/schema";
import DayChips from "./DayChips.vue";
import DoseFields from "./DoseFields.vue";

/** Une étape de séance ; chaque modification remonte en `patch` (opérations du domaine). */
const props = defineProps<{
  step: Step;
  /** Nom de l'exercice du catalogue visé par `slug`, `null` s'il est introuvable. */
  exerciseName?: string | null;
  canUp: boolean;
  canDown: boolean;
  errors?: string[];
}>();
const emit = defineEmits<{
  update: [Partial<Omit<Step, "id">>];
  move: [-1 | 1];
  remove: [];
  valid: [boolean];
}>();

const id = useId();

// Étape retirée ou déplacée d'une phase à l'autre (remontée) : sa saisie invalide disparaît.
onBeforeUnmount(() => emit("valid", true));

/** Texte généré par le formateur de dose ; jamais automatique, `detail` reste libre. */
const fillDetail = () => props.step.dose && emit("update", { detail: formatDose(props.step.dose) });

const text = (v: string) => (v === "" ? undefined : v);
</script>

<template>
  <div
    class="flex flex-col gap-2 border border-border p-3"
    data-testid="step"
    :data-step-id="step.id"
  >
    <div class="flex items-center gap-2">
      <input
        :id="`${id}-label`"
        :value="step.label"
        data-field="label"
        aria-label="Libellé"
        placeholder="Libellé"
        class="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1 font-medium"
        @input="emit('update', { label: ($event.target as HTMLInputElement).value })"
      />
      <span data-field="id" class="text-sm text-muted-foreground" title="Identifiant stable">
        id {{ step.id }}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        :disabled="!canUp"
        aria-label="Monter l'étape"
        data-action="step-up"
        @click="emit('move', -1)"
      >
        <ArrowUp />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        :disabled="!canDown"
        aria-label="Descendre l'étape"
        data-action="step-down"
        @click="emit('move', 1)"
      >
        <ArrowDown />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Supprimer l'étape"
        data-action="remove-step"
        @click="emit('remove')"
      >
        <X />
      </Button>
    </div>

    <p class="text-sm text-muted-foreground">
      <template v-if="step.slug">
        Exercice : {{ exerciseName ?? `« ${step.slug} » introuvable dans les exercices` }}
      </template>
      <template v-else>Texte seul</template>
    </p>

    <div class="flex items-end gap-2">
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <label :for="`${id}-detail`" class="text-sm text-muted-foreground">
          Détail (texte affiché)
        </label>
        <input
          :id="`${id}-detail`"
          :value="step.detail ?? ''"
          data-field="detail"
          class="rounded-md border border-border bg-background px-2 py-1"
          @input="emit('update', { detail: text(($event.target as HTMLInputElement).value) })"
        />
      </div>
      <Button
        type="button"
        variant="outline"
        :disabled="!step.dose"
        data-action="fill-detail"
        @click="fillDetail"
      >
        Remplir depuis la dose
      </Button>
    </div>

    <div class="flex flex-col gap-1">
      <span class="text-sm text-muted-foreground">Dose (minuteur)</span>
      <DoseFields
        :model-value="step.dose"
        @update:model-value="emit('update', { dose: $event })"
        @valid="emit('valid', $event)"
      />
    </div>

    <div class="flex flex-wrap items-center gap-6">
      <div class="flex flex-col gap-1">
        <span class="text-sm text-muted-foreground">Jours</span>
        <DayChips :model-value="step.days" @update:model-value="emit('update', { days: $event })" />
      </div>
      <div class="flex flex-col gap-1">
        <label :for="`${id}-status`" class="text-sm text-muted-foreground">Statut</label>
        <select
          :id="`${id}-status`"
          :value="step.status ?? ''"
          data-field="status"
          class="rounded-md border border-border bg-background px-2 py-1"
          @change="
            emit('update', {
              status: (($event.target as HTMLSelectElement).value || undefined) as Step['status'],
            })
          "
        >
          <option value="">aucun</option>
          <option value="paused">en pause (masquée)</option>
          <option value="caution">prudence (avertissement)</option>
        </select>
      </div>
    </div>

    <ul v-if="errors?.length" class="list-disc pl-5 text-sm text-destructive">
      <li v-for="e in errors" :key="e">{{ e }}</li>
    </ul>
  </div>
</template>
