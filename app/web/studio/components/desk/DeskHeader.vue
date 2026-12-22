<script setup lang="ts">
import { computed, ref, toRaw } from "vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { Button } from "@/components/ui/button";
import { estimateMinutes } from "../../../../domain/minutes";
import { useColumns } from "../../columns";
import { useDesk } from "../../desk";
import { isIdea } from "../../ideas";
import { daysText, dayOf, plannedDays, seanceImages } from "../../nav";
import { stepCount } from "../../seance";
import { useSeanceDrafts, type DeskEntry } from "../../seance-drafts";
import { useStudioStore } from "../../store";
import { useStudioToday } from "../../useStudioToday";
import SeanceMenu from "./SeanceMenu.vue";
import { MENU, MENU_ITEM } from "./ui";

export type Issue = { text: string; step?: string; phase?: number };

/** En-tête de 148 px : rien n'y pousse rien, la ligne du bas porte alertes, erreurs et conflit. */
const props = defineProps<{ entry: DeskEntry; issues: Issue[] }>();
const emit = defineEmits<{ show: [issue: Issue] }>();
const store = useStudioStore();
const drafts = useSeanceDrafts();
const desk = useDesk();
const cols = useColumns();
const today = useStudioToday();
const open = ref(false);

const form = computed(() => props.entry.draft.form);
const studio = computed(() => toRaw(store.state!).studio);
const images = computed(() => seanceImages(form.value.phases, studio.value));
const count = computed(() => stepCount(form.value));
const idea = computed(() => isIdea(props.entry.slug));
const days = computed(() => {
  if (idea.value) return "Pas encore dans tes séances";
  const list = plannedDays(studio.value, today.value).get(props.entry.slug) ?? [];
  return list.length > 0 ? daysText(list, dayOf(today.value)) : "Pas cette semaine";
});
const dirty = computed(() => drafts.isDirty(props.entry.slug));
const setTitle = (title: string, merge = true): void =>
  desk.edit((f) => ({ ...f, title }), merge ? { merge: "title" } : {});
const fallback = computed(() => props.entry.saved?.form.title || "Nouvelle séance");

function show(i: Issue): void {
  open.value = false;
  emit("show", i);
}
const link = "min-h-9 shrink-0 font-semibold whitespace-nowrap underline underline-offset-4";
</script>

<template>
  <header
    class="grid h-[148px] shrink-0 items-center border-b border-border px-4"
    :class="
      cols.oneLine
        ? 'grid-cols-[200px_minmax(0,1fr)_auto] gap-4'
        : 'grid-cols-[168px_minmax(0,1fr)_auto] gap-3'
    "
    data-testid="desk-header"
  >
    <span
      class="grid h-[120px] grid-cols-3 gap-0.5 overflow-hidden rounded-[14px] bg-plate-paper p-0.5"
      aria-hidden="true"
    >
      <img
        v-for="src in images"
        :key="src"
        :src="src"
        alt=""
        class="h-full min-h-0 w-full min-w-0 object-contain"
      />
    </span>
    <div class="min-w-0">
      <input
        :value="form.title"
        aria-label="Nom de la séance"
        class="h-10 w-full min-w-0 truncate border-b border-dashed border-border-strong bg-transparent text-2xl font-bold outline-none focus-visible:border-solid focus-visible:border-ring"
        data-testid="title"
        @input="setTitle(($event.target as HTMLInputElement).value)"
        @change="!($event.target as HTMLInputElement).value.trim() && setTitle(fallback, false)"
      />
      <p class="mt-1 truncate text-base leading-6 font-bold" data-testid="summary">
        {{ count > 0 ? `${estimateMinutes(form)} min` : "Vide" }} · {{ count }} exercice{{
          count > 1 ? "s" : ""
        }}
        <span class="font-normal text-muted-foreground"> · {{ days }}</span>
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
              <button
                v-for="(i, n) in issues"
                :key="n"
                type="button"
                :class="MENU_ITEM"
                class="py-2 font-normal"
                data-testid="issue"
                @click="show(i)"
              >
                {{ i.text }}
              </button>
            </PopoverContent>
          </PopoverPortal>
        </PopoverRoot>
      </div>
    </div>
    <div v-if="!idea" class="flex items-center gap-1">
      <Button
        :variant="dirty ? 'default' : 'outline'"
        class="h-11 w-32 rounded-full"
        :aria-disabled="!dirty || entry.saving || entry.conflict"
        data-testid="save"
        @click="drafts.save(entry.slug)"
      >
        {{ entry.saving ? "Enregistre…" : dirty ? "Enregistrer" : "Enregistré" }}
      </Button>
      <SeanceMenu :entry />
    </div>
  </header>
</template>
