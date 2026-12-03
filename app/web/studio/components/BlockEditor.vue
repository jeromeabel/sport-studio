<script setup lang="ts">
import { Button } from "@/components/ui/button";
import type { Warning } from "../../../domain/rules";
import type { Block, Change, Day, Dose, Seance } from "../../../domain/schema";
import type { ChangeTarget } from "../programme";
import ChangesEditor from "./ChangesEditor.vue";
import WeekTemplate from "./WeekTemplate.vue";

/**
 * Un bloc du programme, replié sous son résumé : semaines, semaine type, changes (à partir du
 * bloc 2). Les saisies invalides restent au parent (`weeksInvalid`, `valid`) : il décide si l'on
 * peut enregistrer.
 */
defineProps<{
  block: Block;
  index: number;
  seances: Seance[];
  warnings: Warning[];
  targets: ChangeTarget[];
  prefill: (seance: string, step: string) => Dose | undefined;
  weeksInvalid: boolean;
  removalBlocker: string | null;
  errors?: string[];
  /** « semaines 3 et 4 · semaine type : lundi, jeudi · 1 changement » */
  summary: string;
  open?: boolean;
  /** Bloc gardé d'une proposition de suite (semaines commencées) : lu, pas modifié. */
  readonly?: boolean;
}>();
const emit = defineEmits<{
  weeks: [string];
  remove: [];
  "update:days": [Block["days"]];
  "update:changes": [Change[]];
  main: [Day, number];
  valid: [boolean];
}>();
</script>

<template>
  <details
    :open="open || weeksInvalid || !!errors?.length"
    class="rounded-md border border-border px-3 py-2"
    data-testid="block"
  >
    <summary
      class="flex min-h-10 cursor-pointer flex-wrap items-baseline gap-x-3 marker:text-muted-foreground"
    >
      <span class="font-semibold">Bloc {{ index + 1 }}</span
      >{{ " " }}
      <span class="text-sm text-muted-foreground">{{ summary }}</span>
    </summary>
    <fieldset :disabled="readonly" class="flex min-w-0 flex-col gap-3 pt-3">
      <p v-if="readonly" class="text-sm text-muted-foreground" data-testid="kept-block">
        Bloc gardé : semaines déjà commencées, non modifiables ici.
      </p>
      <div class="flex flex-wrap items-end gap-3">
        <div class="flex w-28 flex-col gap-1">
          <label :for="`pr-b${index}-weeks`" class="text-sm text-muted-foreground">Semaines</label>
          <input
            :id="`pr-b${index}-weeks`"
            :value="block.weeks"
            type="number"
            min="1"
            data-field="block-weeks"
            :aria-invalid="weeksInvalid ? 'true' : undefined"
            class="rounded-md border border-border bg-background px-2 py-1"
            @input="emit('weeks', ($event.target as HTMLInputElement).value)"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          :disabled="removalBlocker != null"
          data-action="remove-block"
          @click="emit('remove')"
        >
          Supprimer le bloc
        </Button>
        <span
          v-if="removalBlocker"
          class="text-sm text-muted-foreground"
          data-testid="remove-block-reason"
        >
          {{ removalBlocker }}
        </span>
      </div>
      <p v-if="weeksInvalid" class="text-sm text-destructive">Semaines : un entier, 1 au moins.</p>
      <ul v-if="errors?.length" class="list-disc pl-5 text-sm text-destructive">
        <li v-for="e in errors" :key="e">{{ e }}</li>
      </ul>
      <WeekTemplate
        :days="block.days"
        :seances="seances"
        :warnings="warnings"
        :block="index"
        @update:days="emit('update:days', $event)"
        @main="(day, i) => emit('main', day, i)"
      />
      <ChangesEditor
        v-if="index > 0"
        :changes="block.changes"
        :targets="targets"
        :prefill="prefill"
        @update:changes="emit('update:changes', $event)"
        @valid="emit('valid', $event)"
      />
    </fieldset>
  </details>
</template>
