<script setup lang="ts">
import { computed, ref } from "vue";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { beyond, setWeeks } from "../../../../domain/week-type";
import { addDays, longDay, mondayOptions, programmeEnd } from "../../programme";
import { useProgrammeDrafts, type ProgrammeEntry } from "../../programme-drafts";
import { lostLines } from "../../programme-view";
import { useStudioToday } from "../../useStudioToday";
import Stepper from "../desk/Stepper.vue";

/** Lundi de début et nombre de semaines ; la fin se calcule. */
const props = defineProps<{ entry: ProgrammeEntry }>();
const drafts = useProgrammeDrafts();
const today = useStudioToday();
const plan = computed(() => props.entry.draft.plan);
const start = computed(() => props.entry.draft.start);
const mondays = computed(() => mondayOptions(today.value, start.value));
const end = computed(() =>
  longDay(addDays(programmeEnd({ start: start.value, weeks: plan.value.weeks }), -1)),
);
/** Durée demandée qui ferait perdre quelque chose. */
const asked = ref<number | null>(null);
const lost = computed(() =>
  asked.value === null
    ? []
    : lostLines(beyond(plan.value, asked.value), start.value, drafts.studio!),
);
const apply = (weeks: number, toast?: string): void =>
  drafts.editPlan((w) => setWeeks(w, weeks), toast ? { toast } : { merge: "weeks" });
function bump(dir: 1 | -1): void {
  const weeks = plan.value.weeks + dir;
  if (weeks < drafts.firstWeek) return;
  if (Object.values(beyond(plan.value, weeks)).some((l) => l.length > 0)) asked.value = weeks;
  else apply(weeks);
}
function confirm(): void {
  apply(asked.value!, "Programme raccourci.");
  asked.value = null;
}
</script>

<template>
  <div
    role="group"
    aria-label="Début et durée"
    class="flex flex-wrap items-center gap-x-4 gap-y-2 px-1"
    data-testid="duration"
  >
    <label class="flex items-center gap-2 text-sm text-muted-foreground">
      Début
      <select
        :value="start"
        class="h-11 rounded-xl border border-border bg-background px-3 text-base text-foreground disabled:opacity-60"
        :disabled="drafts.idea?.suite"
        data-field="start"
        @change="drafts.edit((d) => ({ ...d, start: ($event.target as HTMLSelectElement).value }))"
      >
        <option v-for="m in mondays" :key="m.value" :value="m.value">{{ m.label }}</option>
      </select>
    </label>
    <Stepper
      :value="String(plan.weeks)"
      :unit="plan.weeks > 1 ? 'semaines' : 'semaine'"
      label="Nombre de semaines"
      wide
      :at-min="plan.weeks <= drafts.firstWeek"
      @bump="bump"
    />
    <p class="text-sm text-muted-foreground">jusqu'au {{ end }}</p>
    <Dialog :open="asked !== null" @update:open="(o) => !o && (asked = null)">
      <DialogContent data-testid="shorten-dialog">
        <DialogTitle class="pr-10"
          >Passer à {{ asked }} semaine{{ (asked ?? 0) > 1 ? "s" : "" }} ?</DialogTitle
        >
        <DialogDescription>Ce qui vient après sera retiré :</DialogDescription>
        <ul class="max-h-[50dvh] list-disc overflow-y-auto pl-5">
          <li v-for="l in lost" :key="l">{{ l }}</li>
        </ul>
        <DialogFooter>
          <Button variant="outline" size="lg" @click="asked = null">Garder la durée</Button>
          <Button size="lg" data-testid="shorten-yes" @click="confirm">Raccourcir</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
