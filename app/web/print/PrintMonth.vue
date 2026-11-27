<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { monthGrid, monthTitle, programmeMonths } from "../../domain/print";
import { useAppStore } from "../stores/app";
import PrintBar from "./PrintBar.vue";
import { parseMonth } from "./print-params";

const DAY_HEADS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const CONSULT =
  "Consulter sans attendre : engourdissement, perte de force, douleur continue, réveils nocturnes.";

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
      Importer d'abord un bundle (écran Données).
      <RouterLink to="/donnees" class="underline">Données</RouterLink>
    </p>
    <p v-else-if="!programme || !month" class="p-4">Aucun programme dans le bundle.</p>
    <article v-else class="print-sheet print-month">
      <header class="print-head">
        <h1>Sport — {{ monthTitle(month) }}</h1>
        <p class="print-meta">
          {{ [programme.name, programme.goal].filter(Boolean).join(" · ") }}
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
                  <span class="print-box" aria-hidden="true"></span>
                  <span>{{ it.label }}</span>
                </li>
              </ul>
            </td>
          </tr>
        </tbody>
      </table>
      <footer class="print-foot">
        <div v-if="programme.rules.length" class="print-rules">
          <section v-for="(r, ri) in programme.rules" :key="ri">
            <h3>{{ r.title }}</h3>
            <ul>
              <li v-for="(it, ii) in r.items" :key="ii">{{ it }}</li>
            </ul>
          </section>
        </div>
        <p>{{ CONSULT }}</p>
      </footer>
    </article>
  </div>
</template>
