<script setup lang="ts">
import { computed } from "vue";
import { DAYS, type Programme, type Seance } from "../../../domain/schema";
import { gridModel } from "../programme";

/** Grille en lecture : semaines × jours, doses résolues, cellules touchées par un change. */
const props = defineProps<{ programme: Programme; seances: Seance[] }>();

const grid = computed(() => gridModel(props.programme, props.seances));
</script>

<template>
  <div class="flex flex-col gap-2">
    <div v-if="grid.errors.length" role="alert" class="border border-destructive p-3 text-sm">
      <p class="font-semibold">Erreurs de résolution</p>
      <ul class="list-disc pl-5">
        <li v-for="e in grid.errors" :key="e">{{ e }}</li>
      </ul>
    </div>
    <div class="overflow-x-auto">
      <table class="w-full table-fixed border-collapse text-sm" data-testid="grid">
        <thead>
          <tr>
            <th class="w-20 border border-border p-1 text-left">Semaine</th>
            <th v-for="d in DAYS" :key="d" class="border border-border p-1 text-left">{{ d }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="w in grid.weeks" :key="w.week" :data-week="w.week">
            <th class="border border-border p-1 text-left align-top font-normal">
              {{ w.week }}
              <span class="block text-muted-foreground">bloc {{ w.block }}</span>
            </th>
            <td
              v-for="c in w.cells"
              :key="c.day"
              :data-day="c.day"
              :class="[
                'border border-border p-1 align-top',
                { 'changed bg-state-prep': c.changed },
              ]"
            >
              <p v-if="c.note" class="italic text-muted-foreground">{{ c.note }}</p>
              <div v-for="(it, i) in c.items" :key="i" class="mb-1">
                <p :class="{ 'font-semibold': it.main }">
                  {{ it.label
                  }}<span v-if="it.main" class="text-muted-foreground"> (principal)</span>
                </p>
                <ul>
                  <li v-for="s in it.steps" :key="s.id" :data-step="s.id">
                    {{ s.label }} : {{ s.dose }}
                    <strong v-if="s.changed">· changé</strong>
                  </li>
                </ul>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
