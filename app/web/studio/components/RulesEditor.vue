<script setup lang="ts">
import { Button } from "@/components/ui/button";
import type { ProgrammeForm } from "../programme";
import ListEditor from "./ListEditor.vue";

/** Règles du programme : titre + points ; la liste est modifiée en place (v-model sur le tableau). */
const rules = defineModel<ProgrammeForm["rules"]>({ required: true });
const add = () => rules.value.push({ title: "", items: [] });
</script>

<template>
  <fieldset class="flex flex-col gap-3">
    <legend class="mb-1 font-semibold">Règles</legend>
    <div
      v-for="(rule, ri) in rules"
      :key="ri"
      class="flex flex-col gap-2 border-l-2 border-border pl-3"
    >
      <div class="flex items-end gap-2">
        <div class="flex flex-1 flex-col gap-1">
          <label :for="`pr-rule-${ri}`" class="text-sm text-muted-foreground">Titre</label>
          <input
            :id="`pr-rule-${ri}`"
            v-model="rule.title"
            class="rounded-md border border-border bg-background px-2 py-1"
          />
        </div>
        <Button type="button" variant="outline" @click="rules.splice(ri, 1)">
          Retirer la règle
        </Button>
      </div>
      <ListEditor v-model="rule.items" label="Points" />
    </div>
    <Button type="button" variant="outline" class="self-start" @click="add">
      Ajouter une règle
    </Button>
  </fieldset>
</template>
