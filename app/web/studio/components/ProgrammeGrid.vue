<script setup lang="ts">
import { computed } from "vue";
import type { Programme, Seance } from "../../../domain/schema";
import { activityIcon, seanceIcon } from "../../lib/seance-icons";
import { currentWeek, gridBlocks, type GridItem } from "../programme";

/**
 * Grille du programme : semaines × jours, groupées par bloc. Chaque case est un bouton qui ouvre
 * le jour (`open`), ou le ferme s'il est déjà ouvert (`open(null)`) ; marques « aujourd'hui », « changé » (dose changée par le bloc), jour ouvert.
 */
const props = defineProps<{
  programme: Programme;
  seances: Seance[];
  today: string;
  /** Date du jour ouvert dans le panneau. */
  open?: string;
  /** Relecture d'une proposition : semaines proposées, à partir de celle-ci (marque « proposé »). */
  fromWeek?: number;
}>();
const proposedWeek = (week: number): boolean =>
  props.fromWeek !== undefined && week >= props.fromWeek;
defineEmits<{ open: [date: string | null] }>();

const DAY_HEADS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

const grid = computed(() => gridBlocks(props.programme, props.seances));
const current = computed(() => currentWeek(props.programme, props.today));
const icon = (k: GridItem) => (k.activity ? activityIcon(k.activity) : seanceIcon(k.type));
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
      <table
        class="w-full min-w-[44rem] table-fixed border-separate border-spacing-1 text-sm"
        data-testid="grid"
        :aria-label="`Programme ${programme.name}, semaines × jours`"
      >
        <thead>
          <tr>
            <th class="w-24" />
            <th
              v-for="d in DAY_HEADS"
              :key="d"
              scope="col"
              class="px-1 text-left font-semibold text-muted-foreground"
            >
              {{ d }}
            </th>
          </tr>
        </thead>
        <tbody v-for="b in grid.blocks" :key="b.label">
          <tr>
            <th
              colspan="8"
              scope="rowgroup"
              data-block
              class="px-1 pt-3 text-left font-semibold text-muted-foreground"
            >
              {{ b.label }}
            </th>
          </tr>
          <tr
            v-for="r in b.rows"
            :key="r.week"
            :data-week="r.week"
            :aria-current="r.week === current ? 'date' : undefined"
            :data-proposed="proposedWeek(r.week) ? '' : undefined"
          >
            <th
              scope="row"
              class="rounded-md px-1 text-left align-top font-normal"
              :class="{ 'bg-muted': r.week === current }"
            >
              <span class="block font-semibold">S{{ r.week }}</span
              >{{ " " }}<span class="block text-muted-foreground">{{ r.range }}</span
              >{{ " "
              }}<span
                v-if="proposedWeek(r.week)"
                class="mt-0.5 inline-block rounded-sm border border-accent px-1 text-xs font-semibold"
                >proposé</span
              >
            </th>
            <td v-for="d in r.days" :key="d.date" class="h-full align-top">
              <button
                type="button"
                :data-date="d.date"
                :aria-pressed="d.date === open"
                :aria-current="d.date === today ? 'date' : undefined"
                :aria-label="d.key ? undefined : 'Rien de prévu'"
                class="flex h-full min-h-16 w-full flex-col items-start gap-0.5 rounded-md border p-1.5 text-left hover:bg-muted"
                :class="[
                  d.date === open ? 'border-2 border-foreground' : 'border-border',
                  d.key ? '' : 'border-dashed',
                  d.date === today ? 'bg-muted' : '',
                ]"
                @click="$emit('open', d.date === open ? null : d.date)"
              >
                <span v-if="d.key" class="flex items-start gap-1 font-semibold">
                  <component :is="icon(d.key)" aria-hidden="true" class="mt-0.5 size-4 shrink-0" />
                  {{ d.key.label }}
                </span>
                <span v-if="d.optionals.length" class="text-muted-foreground">
                  + {{ d.optionals.join(", ") }}
                </span>
                <span
                  v-if="d.changed"
                  class="rounded-sm border border-accent px-1 text-xs font-semibold"
                  >changé</span
                >
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p
      data-testid="legend"
      class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground"
    >
      <span class="flex items-center gap-1.5">
        <i aria-hidden="true" class="size-3 rounded-sm bg-muted ring-1 ring-border" />aujourd'hui
      </span>
      <span class="flex items-center gap-1.5">
        <i aria-hidden="true" class="size-3 rounded-sm border border-accent" />dose changée par le
        bloc
      </span>
      <span v-if="fromWeek !== undefined" class="flex items-center gap-1.5">
        <i aria-hidden="true" class="size-3 rounded-sm border border-accent" />semaine proposée
      </span>
      <span class="flex items-center gap-1.5">
        <i aria-hidden="true" class="size-3 rounded-sm border-2 border-foreground" />jour ouvert
      </span>
      <span class="ml-auto">Cliquer un jour pour l'ouvrir</span>
    </p>
  </div>
</template>
