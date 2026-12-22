<script setup lang="ts">
import { computed, ref } from "vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { X } from "@lucide/vue";
import { clearException } from "../../../../domain/week-type";
import { useProgrammeDrafts, type ProgrammeEntry } from "../../programme-drafts";
import { dateTitle, noteBeside, planText, weekTitle } from "../../programme-view";
import { MENU, MENU_ITEM } from "../desk/ui";

/** Ce qui diffère de la semaine type, un jour par rangée. */
const props = defineProps<{ entry: ProgrammeEntry }>();
const emit = defineEmits<{ show: [week: number] }>();
const drafts = useProgrammeDrafts();
const open = ref(false);
const plan = computed(() => props.entry.draft.plan);
const rows = computed(() =>
  plan.value.exceptions.map((e) => ({
    ...e,
    date: dateTitle(props.entry.draft.start, e.week, e.day),
    text: planText(e.plan, drafts.studio!),
    note: noteBeside(e.plan.note, planText(e.plan, drafts.studio!)),
  })),
);
function show(week: number): void {
  open.value = false;
  emit("show", week);
}
</script>

<template>
  <section aria-label="Ajouts et modifications" data-testid="exceptions">
    <div class="flex min-h-11 items-center gap-3 px-1">
      <h2 class="min-w-0 flex-1 text-base font-bold">Ajouts et modifications</h2>
      <PopoverRoot v-model:open="open">
        <PopoverTrigger
          class="hover-tint h-10 shrink-0 rounded-xl border border-border-strong px-3 text-sm font-semibold"
          data-testid="pick-week"
          >Modifier une semaine ou un jour</PopoverTrigger
        >
        <PopoverPortal>
          <PopoverContent align="end" :side-offset="4" :class="MENU" aria-label="Quelle semaine ?">
            <button
              v-for="n in plan.weeks"
              :key="n"
              type="button"
              :class="MENU_ITEM"
              :data-week="n"
              @click="show(n)"
            >
              {{ weekTitle(entry.draft.start, n) }}
            </button>
          </PopoverContent>
        </PopoverPortal>
      </PopoverRoot>
    </div>
    <p v-if="rows.length === 0" class="px-1 text-sm text-muted-foreground">
      Aucune : toutes les semaines suivent la semaine type.
    </p>
    <ul v-else class="divide-y divide-border border-y border-border">
      <li v-for="r in rows" :key="`${r.week}:${r.day}`" class="flex items-center gap-2">
        <button
          type="button"
          class="hover-tint min-h-13 min-w-0 flex-1 rounded-lg px-1 py-1.5 text-left"
          data-testid="exception"
          @click="show(r.week)"
        >
          <span class="block font-semibold">{{ r.text }}</span>
          <span class="block text-sm text-muted-foreground"
            >{{ r.date }} · semaine {{ r.week }}</span
          >
          <span v-if="r.note" class="mt-0.5 line-clamp-2 max-w-[75ch] text-sm" :title="r.note">{{
            r.note
          }}</span>
        </button>
        <button
          type="button"
          class="hover-tint grid size-9 shrink-0 place-items-center rounded-lg"
          :aria-label="`Revenir à la semaine type : ${r.date}`"
          data-testid="exception-remove"
          @click="
            drafts.editPlan((w) => clearException(w, r.week, r.day), {
              toast: 'Revenu à la semaine type.',
            })
          "
        >
          <X class="size-4" aria-hidden="true" />
        </button>
      </li>
    </ul>
  </section>
</template>
