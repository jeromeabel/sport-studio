<script setup lang="ts">
import { computed, ref } from "vue";
import { useTimeoutFn } from "@vueuse/core";
import { Check, ChevronDown, Copy, Download, Pencil, Plus } from "@lucide/vue";
import { FAMILIES, type Family, type Fiche } from "../../../../domain/fiche";
import {
  FAMILY_NAME,
  frieze,
  historyText,
  historyYears,
  NO_FILTER,
  periodName,
  plainHistory,
  shownMoments,
  type HistoryFilter,
  type Quarter,
} from "../../../../domain/fiche-history";
import { tidy } from "../../profil-text";
import InfoBubble from "../plan/InfoBubble.vue";

/** Historique : filtres, frise par mois, puis les moments de la période en colonnes. */
const props = defineProps<{ fiche: Fiche; current: number | null }>();
const filter = defineModel<HistoryFilter>({ required: true });
const emit = defineEmits<{ add: []; edit: [index: number]; read: [avis: string] }>();

const h = computed(() => props.fiche.historique);
const grid = computed(() => frieze(h.value, filter.value));
const years = computed(() => [...historyYears(h.value)].reverse());
const numberOf = (endroit: string | undefined): number | null => {
  const i = props.fiche.endroits.findIndex((e) => e.id === endroit);
  return i < 0 ? null : i + 1;
};
const lines = computed(() =>
  h.value.lignes
    .filter((l) => l.famille === "gene")
    .map((l) => {
      const n = numberOf(l.endroit);
      return { id: l.id, name: n ? `${n}. ${l.nom}` : l.nom };
    }),
);
/** Rangs dans la grille : années, trimestres, puis un titre avant chaque famille. */
const rows = computed(() => {
  let at = 3;
  let before: Family | null = null;
  return grid.value.rows.map((r) => {
    const famille = r.line.famille;
    const title = famille === before ? null : at++;
    before = famille;
    return { ...r, title, famille, at: at++, n: numberOf(r.line.endroit) };
  });
});
const lastRow = computed(() => (rows.value.at(-1)?.at ?? 2) + 1);
const template = computed(
  () =>
    `13rem ${grid.value.columns
      .map((c) =>
        c.year === grid.value.coarse && grid.value.columns.length > 1 ? "4.5rem" : "minmax(0,1fr)",
      )
      .join(" ")}`,
);
const yearHeads = computed(() =>
  grid.value.years.map((year) => {
    const own = grid.value.columns.filter((c) => c.year === year).length;
    return { year, from: grid.value.columns.findIndex((c) => c.year === year), span: own };
  }),
);

const full = computed(() => filter.value.familles.length === FAMILIES.length);
const filtered = computed(
  () => !full.value || filter.value.ligne !== null || filter.value.annee !== null,
);
/** Changer un filtre rouvre toute la période : sinon la liste paraîtrait vide. */
const set = (change: Partial<HistoryFilter>) =>
  (filter.value = { ...filter.value, periode: null, ...change });
function toggleFamily(k: Family): void {
  const on = filter.value.familles;
  const familles = on.includes(k) ? on.filter((x) => x !== k) : [...on, k];
  if (!familles.length) return;
  set({ familles, ligne: familles.includes("gene") ? filter.value.ligne : null });
}
const isOn = (q: Quarter) => filter.value.periode?.du === q.du && filter.value.periode.au === q.au;
const pick = (q: Quarter) =>
  (filter.value = { ...filter.value, periode: isOn(q) ? null : { du: q.du, au: q.au } });

const columns = computed(() => {
  const shown = shownMoments(h.value, filter.value);
  const dated = filter.value.periode !== null || filter.value.annee !== null;
  return FAMILIES.filter((k) => filter.value.familles.includes(k)).map((k) => ({
    key: k,
    name: FAMILY_NAME[k],
    items: shown
      .filter((x) => x.famille === k)
      .map((x) => ({
        ...x,
        when: dated ? x.moment.quand : `${x.moment.quand} ${x.moment.du?.slice(0, 4) ?? ""}`,
      })),
  }));
});

const text = computed(() => historyText(h.value, filter.value));
const copied = ref<"Copié" | "Copie impossible" | null>(null);
const { start } = useTimeoutFn(() => (copied.value = null), 2000, { immediate: false });
async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(plainHistory(text.value));
    copied.value = "Copié";
  } catch {
    copied.value = "Copie impossible";
  }
  start();
}
const print = () => window.print();
</script>

<template>
  <section data-testid="history">
    <div class="head">
      <h2>
        Ton historique
        <InfoBubble label="Comment lire l'historique"
          >Touche un trimestre pour ne lire que lui, touche-le encore pour tout revoir. Les numéros
          sont ceux de « Endroits surveillés ». Copier et exporter prennent ce qui est affiché. Même
          mois ne veut pas dire même cause. C'est ce qui est noté, rien de plus.</InfoBubble
        >
      </h2>
      <div class="tools">
        <span role="status" class="muted">{{ copied }}</span>
        <template v-if="h.moments.length">
          <button
            type="button"
            class="round"
            aria-label="Copier l'historique affiché"
            title="Copier l'historique affiché"
            data-testid="history-copy"
            @click="copy"
          >
            <Check v-if="copied === 'Copié'" aria-hidden="true" /><Copy v-else aria-hidden="true" />
          </button>
          <button
            type="button"
            class="round"
            aria-label="Exporter l'historique affiché en PDF"
            title="Exporter l'historique affiché en PDF"
            data-testid="history-print"
            @click="print"
          >
            <Download aria-hidden="true" />
          </button>
        </template>
        <button type="button" class="pill" data-testid="moment-add" @click="emit('add')">
          <Plus aria-hidden="true" />Ajouter un moment
        </button>
      </div>
    </div>
    <p v-if="!h.moments.length" class="muted">Rien de noté.</p>
    <template v-else>
      <div class="filters" role="group" aria-label="Filtrer l'historique">
        <button
          v-for="k in FAMILIES"
          :key="k"
          type="button"
          class="chip"
          :aria-pressed="filter.familles.includes(k)"
          :data-testid="`family-${k}`"
          @click="toggleFamily(k)"
        >
          <Check aria-hidden="true" />{{ FAMILY_NAME[k] }}
        </button>
        <span class="select"
          ><select
            aria-label="Endroit"
            :disabled="!filter.familles.includes('gene')"
            :value="filter.ligne ?? ''"
            data-testid="filter-line"
            @change="set({ ligne: ($event.target as HTMLSelectElement).value || null })"
          >
            <option value="">Tous les endroits</option>
            <option v-for="l in lines" :key="l.id" :value="l.id">{{ l.name }}</option></select
          ><ChevronDown aria-hidden="true"
        /></span>
        <span class="select"
          ><select
            aria-label="Année"
            :value="filter.annee ?? ''"
            data-testid="filter-year"
            @change="set({ annee: Number(($event.target as HTMLSelectElement).value) || null })"
          >
            <option value="">Toutes les années</option>
            <option v-for="y in years" :key="y" :value="y">{{ y }}</option></select
          ><ChevronDown aria-hidden="true"
        /></span>
        <button
          type="button"
          class="link"
          :class="{ gone: !filtered }"
          data-testid="filter-reset"
          @click="filter = NO_FILTER"
        >
          Tout afficher
        </button>
      </div>

      <div class="frieze" :style="{ gridTemplateColumns: template }" data-testid="frieze">
        <span
          v-for="y in yearHeads"
          :key="y.year"
          class="year"
          :style="{ gridRow: 1, gridColumn: `${y.from + 2} / span ${y.span}` }"
          >{{ y.year }}</span
        >
        <button
          v-for="q in grid.quarters"
          :key="q.du"
          type="button"
          class="quarter"
          :aria-pressed="isOn(q)"
          :aria-label="q.name"
          :style="{ gridRow: `2 / ${lastRow}`, gridColumn: `${q.from + 2} / span ${q.span}` }"
          data-testid="quarter"
          @click="pick(q)"
        >
          {{ q.short }}
        </button>
        <template v-for="r in rows" :key="r.line.id">
          <span
            v-if="r.title"
            class="group"
            :class="{ gap: r.famille === 'soin' }"
            :style="{ gridRow: r.title }"
            >{{ r.famille === "soin" ? "" : FAMILY_NAME[r.famille] }}</span
          >
          <span class="name" :style="{ gridRow: r.at }"
            ><b v-if="r.n" class="number small">{{ r.n }}</b
            ><span class="truncate">{{ r.line.nom }}</span></span
          >
          <template v-for="(c, i) in r.cells" :key="i">
            <span
              v-if="c.kind === 'soin'"
              class="dots"
              :style="{ gridRow: r.at, gridColumn: c.at + 2 }"
              ><i v-for="n in c.count" :key="n" class="cell soin"></i
            ></span>
            <span
              v-else
              class="cell"
              :class="c.kind"
              :style="{ gridRow: r.at, gridColumn: `${c.at + 2} / span ${c.span}` }"
            ></span>
          </template>
        </template>
      </div>
      <p class="legend">
        <span><i class="cell fait"></i>fait</span>
        <span><i class="cell partie"></i>en partie, ou pas sûr</span>
        <span><i class="cell suspendu"></i>fait et arrêté dans le mois</span>
        <span><i class="cell arret"></i>arrêt noté</span>
        <span><i class="cell gene"></i>gêne notée</span>
        <span><i class="cell soin"></i>un rendez-vous ou un examen</span>
        <span><i class="cell soin-sans-mois"></i>mois non noté</span>
        <span>case vide{{ "\u00a0" }}: rien de noté</span>
      </p>

      <div class="moments" aria-live="polite" data-testid="moments">
        <h3>{{ periodName(h, filter) }}</h3>
        <div class="columns">
          <div v-for="c in columns" :key="c.key">
            <h4>{{ c.name }}</h4>
            <ul>
              <li v-if="!c.items.length" class="muted">Rien de noté.</li>
              <li
                v-for="x in c.items"
                :key="x.index"
                class="moment"
                :class="{ on: current === x.index }"
                data-testid="moment"
              >
                <i class="cell" :class="x.moment.sorte"></i>
                <div class="min-w-0 flex-1">
                  <span class="muted block">{{ x.when }}</span>
                  <span class="block">{{ tidy(x.moment.texte) }}</span>
                  <button
                    v-if="x.moment.avis"
                    type="button"
                    class="link"
                    @click="emit('read', x.moment.avis)"
                  >
                    Lire l'avis
                  </button>
                </div>
                <button
                  type="button"
                  class="round quiet"
                  :aria-label="`Modifier : ${x.moment.texte || 'ce moment'}`"
                  title="Modifier"
                  data-testid="moment-edit"
                  @click="emit('edit', x.index)"
                >
                  <Pencil aria-hidden="true" />
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </template>
    <Teleport to="body">
      <div class="history-print">
        <h1>{{ text.title }}</h1>
        <p>{{ text.what }}</p>
        <template v-for="b in text.blocks" :key="b.name">
          <h2>{{ b.name }}</h2>
          <ul>
            <li v-for="(i, n) in b.items" :key="n">{{ tidy(i) }}</li>
            <li v-if="!b.items.length">Rien de noté.</li>
          </ul>
        </template>
      </div>
    </Teleport>
  </section>
</template>
