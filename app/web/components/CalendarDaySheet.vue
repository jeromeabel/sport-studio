<script setup lang="ts">
import { ChevronRight, Footprints } from "@lucide/vue";
import { computed } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import ModifySheet from "./ModifySheet.vue";
import SheetHandle from "./SheetHandle.vue";
import { dayAgenda, type AgendaLine } from "../../domain/day-agenda";
import { activityIcon, seanceDotIcon } from "../lib/seance-icons";
import { useCalendarInput } from "../composables/useCalendarInput";
import { useDayModify } from "../composables/useDayModify";
import { useDayState } from "../composables/useDayState";
import { useAppStore } from "../stores/app";

/**
 * Feuille d'un jour du Calendrier (lot 21) : tout ce qui est prévu ce jour-là, la note du jour,
 * puis deux boutons en contour : « Modifier » (aujourd'hui et à venir, s'il y a un choix ; mêmes
 * choix qu'à l'accueil) et « Voir le jour › » (aujourd'hui : l'accueil). Aucun bouton plein.
 */
const props = defineProps<{ date: string }>();
const open = defineModel<boolean>("open", { required: true });

const store = useAppStore();
const router = useRouter();
const input = useCalendarInput();
const agenda = computed(() => (input.value ? dayAgenda(input.value, props.date) : null));

const day = useDayState(() => props.date);
const isToday = computed(() => props.date === store.today);

/** « Changer » : la page des choix, pour ce jour. */
function onOther(): void {
  void router.push({ name: "autre", ...(!isToday.value && { query: { date: props.date } }) });
}
const { open: modifyOpen, choices, modify, pick } = useDayModify(day, { onOther });
const modifiable = computed(() => day.mode.value !== "past" && choices.value.length > 0);

/** La feuille du jour se ferme, celle des choix prend sa place. */
function onModify(): void {
  open.value = false;
  modify();
}

const dayLink = computed(() =>
  isToday.value ? { name: "home" } : { name: "day", params: { date: props.date } },
);

const iconOf = (l: AgendaLine) =>
  !l.subject
    ? Footprints
    : l.subject.kind === "seance"
      ? seanceDotIcon(l.subject.type)
      : activityIcon(l.subject.activity);
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="day-sheet"
      class="top-auto bottom-0 left-0 max-h-[90dvh] max-w-none translate-x-0 translate-y-0 gap-3 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <SheetHandle />
      <DialogTitle>{{ agenda?.heading ?? "" }}</DialogTitle>
      <DialogDescription class="sr-only">Ce qui est prévu ce jour-là.</DialogDescription>

      <ul v-if="agenda && agenda.lines.length > 0" class="flex flex-col">
        <li
          v-for="(l, i) in agenda.lines"
          :key="i"
          data-testid="day-sheet-line"
          :data-kind="l.kind"
          class="flex min-h-14 items-center gap-3 py-2"
        >
          <component :is="iconOf(l)" v-if="iconOf(l)" class="size-5 shrink-0" aria-hidden="true" />
          <span class="min-w-0 flex-1">
            <span class="block font-semibold">{{ l.title }}</span>
            <span class="block text-sm text-muted-foreground">{{ l.sub }}</span>
          </span>
        </li>
      </ul>
      <p v-else data-testid="day-sheet-empty" class="text-muted-foreground">
        Rien de prévu ce jour-là
      </p>

      <p v-if="agenda?.note" data-testid="day-sheet-note" class="truncate text-sm">
        {{ agenda.note }}
      </p>

      <div class="flex flex-col gap-2 pt-1">
        <Button
          v-if="modifiable"
          type="button"
          variant="outline"
          size="xl"
          class="w-full"
          data-testid="day-sheet-modify"
          @click="onModify"
        >
          Modifier
        </Button>
        <Button as-child variant="outline" size="xl" class="w-full">
          <RouterLink :to="dayLink" data-testid="day-sheet-open">
            Voir le jour
            <ChevronRight class="size-5" aria-hidden="true" />
          </RouterLink>
        </Button>
      </div>
    </DialogContent>
  </Dialog>
  <ModifySheet
    v-model:open="modifyOpen"
    :choices="choices"
    v-bind="day.mode.value === 'future' ? { help: 'Ne change que ce jour.' } : {}"
    @pick="pick"
  />
</template>
