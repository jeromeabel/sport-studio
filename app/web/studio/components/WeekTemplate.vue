<script setup lang="ts">
import { reactive, useId } from "vue";
import { X } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import {
  ACTIVITIES,
  DAYS,
  type Activity,
  type Block,
  type Day,
  type Seance,
} from "../../../domain/schema";
import type { Warning } from "../../../domain/rules";
import RuleWarnings from "./RuleWarnings.vue";
import {
  ACTIVITY_LABELS,
  addDayItem,
  removeDayItem,
  setActivityLabel,
  setDayNote,
} from "../programme";

/** Semaine type d'un bloc : 7 colonnes L→D, éléments, marque « principal », note du jour. */
const props = defineProps<{
  days: Block["days"];
  seances: Seance[];
  warnings?: Warning[];
  /** Index (0-based) du bloc, pour retrouver ses avertissements (`day:<bi>:<jour>`). */
  block?: number;
}>();
const emit = defineEmits<{ "update:days": [Block["days"]]; main: [Day, number] }>();

const id = useId();
const choice = reactive<Record<Day, string>>(
  Object.fromEntries(DAYS.map((d) => [d, ""])) as Record<Day, string>,
);

const title = (slug: string) => props.seances.find((s) => s.slug === slug)?.title ?? slug;

/** Choix « s:<slug> » (séance) ou « a:<activité> » ; libellé d'activité modifiable ensuite. */
function add(day: Day): void {
  const [kind, value] = choice[day].split(":") as [string, string];
  if (!value) return;
  const item =
    kind === "s"
      ? { seance: value }
      : { activity: value as Activity, label: ACTIVITY_LABELS[value as Activity] };
  emit("update:days", addDayItem(props.days, day, item));
  choice[day] = "";
}
</script>

<template>
  <div class="grid grid-cols-7 gap-2">
    <div
      v-for="d in DAYS"
      :key="d"
      :data-template-day="d"
      class="flex min-w-0 flex-col gap-2 border border-border p-2"
    >
      <p class="font-semibold">{{ d }}</p>
      <RuleWarnings :warnings="warnings ?? []" :path="`day:${block}:${d}`" />
      <div
        v-for="(it, i) in days[d]?.items ?? []"
        :key="i"
        :data-item="i"
        class="flex flex-col gap-1 border-b border-border pb-2"
      >
        <div class="flex items-start gap-1">
          <span class="min-w-0 flex-1 break-words text-sm">
            {{ "seance" in it ? title(it.seance) : ACTIVITY_LABELS[it.activity] }}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            :aria-label="`Retirer l'élément ${i + 1} (${d})`"
            data-action="remove-item"
            @click="emit('update:days', removeDayItem(days, d, i))"
          >
            <X />
          </Button>
        </div>
        <input
          v-if="'activity' in it"
          :value="it.label"
          :aria-label="`Libellé (${d}, élément ${i + 1})`"
          data-field="activity-label"
          class="min-w-0 rounded-md border border-border bg-background px-1 text-sm"
          @input="
            emit(
              'update:days',
              setActivityLabel(days, d, i, ($event.target as HTMLInputElement).value),
            )
          "
        />
        <button
          type="button"
          :aria-pressed="it.main === true"
          data-action="main"
          class="self-start rounded-md border border-border px-1 text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          @click="emit('main', d, i)"
        >
          principal
        </button>
      </div>
      <select
        v-model="choice[d]"
        :aria-label="`Ajouter un élément (${d})`"
        data-field="add-item"
        class="min-w-0 rounded-md border border-border bg-background text-sm"
        @change="add(d)"
      >
        <option value="">+ ajouter…</option>
        <optgroup label="Séances">
          <option v-for="s in seances" :key="s.slug" :value="`s:${s.slug}`">{{ s.title }}</option>
        </optgroup>
        <optgroup label="Activités">
          <option v-for="a in ACTIVITIES" :key="a" :value="`a:${a}`">
            {{ ACTIVITY_LABELS[a] }}
          </option>
        </optgroup>
      </select>
      <label :for="`${id}-${d}-note`" class="text-sm text-muted-foreground">Note du jour</label>
      <input
        :id="`${id}-${d}-note`"
        :value="days[d]?.note ?? ''"
        data-field="day-note"
        class="min-w-0 rounded-md border border-border bg-background px-1 text-sm"
        @input="emit('update:days', setDayNote(days, d, ($event.target as HTMLInputElement).value))"
      />
    </div>
  </div>
</template>
