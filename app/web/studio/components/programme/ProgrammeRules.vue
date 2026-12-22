<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  useProgrammeDrafts,
  type ProgrammeDraft,
  type ProgrammeEntry,
} from "../../programme-drafts";
import ListEditor from "../ListEditor.vue";
import { MENU_FIELD } from "../desk/ui";

/** Règles du programme : un titre et ses lignes. Une ligne laissée vide n'est pas gardée. */
defineProps<{ entry: ProgrammeEntry }>();
const drafts = useProgrammeDrafts();
type Rules = ProgrammeDraft["rules"];
const set = (fn: (r: Rules) => Rules, o?: { merge?: string; toast?: string }): void =>
  drafts.edit((d) => ({ ...d, rules: fn(d.rules) }), o);
const change = (n: number, c: Partial<Rules[number]>, merge: string): void =>
  set((r) => r.map((x, i) => (i === n ? { ...x, ...c } : x)), { merge });
</script>

<template>
  <div
    v-for="(r, n) in entry.draft.rules"
    :key="n"
    class="mb-3 flex flex-col gap-2 border-b border-border pb-3"
    data-testid="rule"
  >
    <div class="flex items-center gap-2">
      <input
        :value="r.title"
        :aria-label="`Titre de la règle ${n + 1}`"
        placeholder="Titre"
        :class="MENU_FIELD"
        class="min-w-0 flex-1 font-semibold"
        @input="change(n, { title: ($event.target as HTMLInputElement).value }, `rule-title:${n}`)"
      />
      <Button
        variant="ghost"
        size="lg"
        :aria-label="`Retirer la règle ${n + 1}`"
        @click="set((x) => x.filter((_, i) => i !== n), { toast: 'Règle retirée.' })"
        >Retirer</Button
      >
    </div>
    <ListEditor
      :model-value="r.items"
      :label="`Lignes de « ${r.title || 'la règle'} »`"
      @update:model-value="change(n, { items: $event }, `rule-items:${n}:${$event.length}`)"
    />
  </div>
  <Button
    variant="outline"
    size="lg"
    data-testid="rule-add"
    @click="set((r) => [...r, { title: '', items: [''] }])"
    >Ajouter une règle</Button
  >
</template>
