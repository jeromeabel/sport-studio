<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { monthGrid, monthTitle, programmeMonths } from "../../domain/print";
import { useAppStore } from "../stores/app";
import PrintBar from "./PrintBar.vue";
import PrintFoot from "./PrintFoot.vue";
import { parseMonth } from "./print-params";

const DAY_HEADS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

const store = useAppStore();
const route = useRoute();
const router = useRouter();

const programme = computed(() => store.bundle?.programme ?? null);
const months = computed(() => (programme.value ? programmeMonths(programme.value) : []));
const month = computed(() => parseMonth(route.params.mois, months.value, store.today));
const rows = computed(() =>
  store.bundle && programme.value && month.value
    ? monthGrid(programme.value, store.bundle.seances, month.value)
    : [],
);
const options = computed(() => months.value.map((m) => ({ value: m, text: monthTitle(m) })));
const select = (m: string) => void router.replace({ name: "print-month", params: { mois: m } });
</script>

<template>
  <div data-testid="print-root" data-images-expected="0">
    <PrintBar label="Mois" :options="options" :selected="month" @select="select" />
    <p v-if="!store.bundle" class="p-4">
      Importer d'abord les séances.
      <RouterLink :to="{ name: 'settings' }" class="underline">Paramètres, Données</RouterLink>
    </p>
    <p v-else-if="!programme || !month" class="p-4">Aucun programme dans les séances importées.</p>
    <article v-else class="print-sheet print-month">
      <header class="print-head">
        <h1>Sport — {{ monthTitle(month) }}</h1>
        <p v-if="programme.goal" class="print-meta">
          {{ programme.goal }}
        </p>
      </header>
      <table class="print-table" :style="{ '--rows': rows.length }">
        <thead>
          <tr>
            <th>Sem.</th>
            <th v-for="d in DAY_HEADS" :key="d">{{ d }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.cells[0]!.date">
            <th scope="row">
              <span v-if="row.week !== null">S{{ row.week }}</span>
              <small v-if="row.blockStart !== null">★ bloc {{ row.blockStart }}</small>
            </th>
            <td
              v-for="c in row.cells"
              :key="c.date"
              class="print-cell"
              :class="{ 'print-dim': !c.inMonth || !c.inProgramme }"
            >
              <span class="print-day">{{ Number(c.date.slice(8)) }}</span>
              <ul>
                <li v-for="(it, i) in c.items" :key="i" :class="{ 'print-main': it.main }">
                  <span v-if="it.main" class="print-box" aria-hidden="true"></span>
                  <span>{{ it.label }}</span>
                </li>
              </ul>
            </td>
          </tr>
        </tbody>
      </table>
      <PrintFoot />
    </article>
  </div>
</template>
