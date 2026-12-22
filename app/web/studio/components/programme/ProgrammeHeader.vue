<script setup lang="ts">
import { computed, ref } from "vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { Button } from "@/components/ui/button";
import { addDays, currentWeek, dayRange, programmeEnd } from "../../programme";
import { useProgrammeDrafts, type ProgrammeEntry } from "../../programme-drafts";
import { useStudioToday } from "../../useStudioToday";
import { MENU } from "../desk/ui";
import ProgrammeMenu from "./ProgrammeMenu.vue";

/** En-tête de hauteur fixe, comme celui d'une séance. */
const props = defineProps<{ entry: ProgrammeEntry; issues: string[] }>();
const drafts = useProgrammeDrafts();
const today = useStudioToday();
const open = ref(false);
const draft = computed(() => props.entry.draft);
const span = computed(() => ({ start: draft.value.start, weeks: draft.value.plan.weeks }));
const dates = computed(() => dayRange(span.value.start, addDays(programmeEnd(span.value), -1)));
const suite = computed(() => drafts.idea?.suite ?? false);
const when = computed(() => {
  const week = currentWeek(span.value, today.value);
  if (week !== null) return `semaine ${week} sur ${span.value.weeks}`;
  return span.value.start > today.value ? "à venir" : "fini";
});
const dirty = computed(() => drafts.isDirty(props.entry.slug));
const setName = (name: string, merge = true): void =>
  drafts.edit((d) => ({ ...d, name }), merge ? { merge: "name" } : {});
const link = "min-h-9 shrink-0 font-semibold whitespace-nowrap underline underline-offset-4";
</script>

<template>
  <header
    class="grid h-[148px] shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4"
    data-testid="programme-header"
  >
    <div class="min-w-0">
      <input
        :value="draft.name"
        aria-label="Nom du programme"
        :readonly="suite"
        class="h-10 w-full min-w-0 truncate border-b border-dashed border-border-strong bg-transparent text-2xl font-bold outline-none focus-visible:border-solid focus-visible:border-ring"
        data-testid="title"
        @input="setName(($event.target as HTMLInputElement).value)"
        @change="
          !($event.target as HTMLInputElement).value.trim() &&
          setName(entry.saved?.name || 'Nouveau programme', false)
        "
      />
      <p class="mt-1 truncate text-base leading-6 font-bold" data-testid="summary">
        <span class="inline-block first-letter:uppercase">{{ when }}</span>
        <span class="font-normal text-muted-foreground"> · {{ dates }}</span>
      </p>
      <div class="flex h-9 min-w-0 items-center gap-3 text-sm" data-testid="desk-line">
        <template v-if="entry.conflict">
          <span role="alert" class="min-w-0 truncate text-state-caution"
            >La note a changé ailleurs.</span
          >
          <button type="button" :class="link" @click="drafts.reload(entry.slug)">Recharger</button>
          <button type="button" :class="link" @click="drafts.keepMine(entry.slug)">
            Garder ma version
          </button>
        </template>
        <span
          v-else-if="entry.error"
          role="alert"
          class="truncate text-destructive"
          :title="entry.error"
          >{{ entry.error }}</span
        >
        <PopoverRoot v-else-if="issues.length > 0" v-model:open="open">
          <PopoverTrigger :class="link" class="text-state-caution" data-testid="issues">
            {{ issues.length }} point{{ issues.length > 1 ? "s" : "" }} à voir
          </PopoverTrigger>
          <PopoverPortal>
            <PopoverContent align="start" :side-offset="4" :class="MENU" aria-label="Points à voir">
              <ul class="divide-y divide-border">
                <li v-for="i in issues" :key="i" class="px-2 py-2" data-testid="issue">{{ i }}</li>
              </ul>
            </PopoverContent>
          </PopoverPortal>
        </PopoverRoot>
      </div>
    </div>
    <div v-if="!drafts.idea" class="flex items-center gap-1">
      <Button
        :variant="dirty ? 'default' : 'outline'"
        class="h-11 w-32 rounded-full"
        :aria-disabled="!dirty || entry.saving || entry.conflict"
        data-testid="save"
        @click="drafts.save(entry.slug)"
      >
        {{ entry.saving ? "Enregistre…" : dirty ? "Enregistrer" : "Enregistré" }}
      </Button>
      <ProgrammeMenu :entry />
    </div>
  </header>
</template>
