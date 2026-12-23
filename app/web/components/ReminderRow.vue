<script setup lang="ts">
/** Rappel dans l'agenda du téléphone (lot 24) : un fichier `.ics`, rien n'est suivi par l'appli. */
import { computed, ref } from "vue";
import { useStorage } from "@vueuse/core";
import { DAY_NAMES } from "../../domain/home";
import { reminderIcs } from "../../domain/ics";
import { DAYS, type Day } from "../../domain/schema";
import { Button } from "@/components/ui/button";
import { shareOrDownload } from "../lib/share-file";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const choice = useStorage<{ days: Day[]; time: string }>("rappel", { days: [], time: "18:00" });
const message = ref("");
const ready = computed(() => choice.value.days.length > 0 && choice.value.time !== "");

function toggle(day: Day): void {
  const { days } = choice.value;
  choice.value.days = DAYS.filter((d) => (d === day ? !days.includes(d) : days.includes(d)));
  message.value = "";
}

async function add(): Promise<void> {
  message.value = "";
  try {
    const ics = reminderIcs({ ...choice.value, from: store.today, now: new Date() });
    const result = await shareOrDownload(
      new File([ics], "rappel-seance.ics", { type: "text/calendar" }),
    );
    if (result === "downloaded")
      message.value = "Fichier dans Téléchargements : ouvre-le pour l'ajouter à ton agenda.";
  } catch {
    message.value = "Rappel impossible à créer.";
  }
}
</script>

<template>
  <div class="flex flex-col gap-3 px-4 py-3" data-testid="reminder">
    <div>
      <p>Rappel</p>
      <p class="text-sm text-muted-foreground">
        Chaque semaine, dans l'agenda du téléphone. Pour le changer ou l'arrêter, supprime-le
        là-bas.
      </p>
    </div>
    <div class="grid grid-cols-4 gap-2" role="group" aria-label="Jours du rappel">
      <button
        v-for="d in DAYS"
        :key="d"
        type="button"
        class="flex min-h-12 items-center justify-center rounded-lg border border-border-strong text-sm aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
        :aria-pressed="choice.days.includes(d)"
        :aria-label="DAY_NAMES[d]"
        :data-testid="`reminder-${d}`"
        @click="toggle(d)"
      >
        {{ d }}
      </button>
    </div>
    <label class="flex min-h-12 items-center justify-between gap-3">
      Heure
      <input
        v-model="choice.time"
        type="time"
        class="h-12 rounded-lg border border-border-strong bg-transparent px-3 tabular-nums"
        data-testid="reminder-time"
      />
    </label>
    <Button
      variant="outline"
      size="xl"
      class="h-auto min-h-12 whitespace-normal"
      :disabled="!ready"
      data-testid="reminder-add"
      @click="add"
    >
      Ajouter un rappel au calendrier
    </Button>
    <p class="text-sm text-muted-foreground" role="status">
      {{ message || (ready ? "" : "Choisis au moins un jour et une heure.") }}
    </p>
  </div>
</template>
