<script setup lang="ts">
import { dayMonth } from "../../domain/home";
import type { ReleveEntry } from "../../domain/journal";

/** Quand le résultat a été pris ; pour une pesée, aussi l'heure et « À jeun » (lot 26). */
const date = defineModel<string>("date", { required: true });
const time = defineModel<string>("time", { default: "" });
const fasting = defineModel<boolean>("fasting", { default: false });
defineProps<{ today: string; weighing?: boolean; replaced?: ReleveEntry | undefined }>();

/** L'heure proposée est celle de maintenant : elle ne vaut rien pour un autre jour. */
function onDate(e: Event): void {
  date.value = (e.target as HTMLInputElement).value;
  time.value = "";
}
const field = "min-h-12 min-w-0 rounded-xl border border-border bg-background px-3 text-base";
</script>

<template>
  <div v-if="weighing" class="flex flex-col gap-2">
    <div class="grid grid-cols-2 gap-3">
      <label class="flex min-w-0 flex-col gap-1">
        <span class="text-base">Date</span>
        <input
          type="date"
          :value="date"
          :max="today"
          data-testid="releve-date"
          :class="field"
          @input="onDate"
        />
      </label>
      <label class="flex min-w-0 flex-col gap-1">
        <span class="text-base">Heure</span>
        <input v-model="time" type="time" data-testid="releve-time" :class="field" />
      </label>
    </div>
    <label class="flex min-h-12 cursor-pointer items-center justify-between gap-3">
      <span class="text-base">À jeun</span>
      <input
        v-model="fasting"
        type="checkbox"
        data-testid="releve-fasting"
        class="size-6 shrink-0 cursor-pointer accent-foreground"
      />
    </label>
  </div>
  <div v-else class="flex items-center justify-between gap-3">
    <label for="releve-date" class="text-base">Date</label>
    <input
      id="releve-date"
      v-model="date"
      type="date"
      :max="today"
      data-testid="releve-date"
      :class="field"
    />
  </div>
  <p v-if="replaced" data-testid="releve-replaces" class="text-sm text-muted-foreground">
    Remplace le résultat du {{ dayMonth(replaced.date) }}.
  </p>
</template>
