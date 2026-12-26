<script setup lang="ts">
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";
import { SORTE_LABEL } from "../../../domain/plan-grid";
import { seanceList, type ListEntry } from "../../../domain/seance-list";
import InvalidNote from "../components/InvalidNote.vue";
import { itemImage } from "../item-image";
import { listContext } from "../list-context";
import { DAY_NAME } from "../programme";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";

/** Toutes les séances en images : celles du plan dans l'ordre des jours, puis les autres. */
const store = useStudioStore();
const today = useStudioToday();

const context = computed(() => listContext(store.state, today.value));
const programme = computed(() => context.value?.programme ?? null);
const linkOf = (e: ListEntry): RouteLocationRaw =>
  e.slug !== null
    ? { name: "studio-seance", params: { slug: e.slug } }
    : {
        name: "studio-plan",
        params: { slug: programme.value!.slug },
        query: e.first
          ? { volet: "jour", semaine: String(e.first.week), jour: DAY_NAME[e.first.day] }
          : {},
      };
const groups = computed(() => {
  const c = context.value;
  if (!c) return [];
  const list = seanceList(c);
  const cards = (entries: ListEntry[]) =>
    entries.map((e) => ({
      ...e,
      key: e.slug ?? `activite-${"activity" in e.item ? e.item.activity : ""}`,
      to: linkOf(e),
      image: itemImage(e.item, c, store.state?.errors),
    }));
  return [
    { title: "Dans ton plan", cards: cards(list.inPlan) },
    { title: "Hors du plan", cards: cards(list.outside) },
  ].filter((g) => g.cards.length);
});
const invalid = computed(
  () => store.state?.invalid.filter((n) => n.path.startsWith("data/seances/")) ?? [],
);
</script>

<template>
  <div class="page">
    <h1 class="text-[2rem] leading-tight font-bold">Séances</h1>
    <div v-if="store.state && invalid.length" class="mt-6 flex flex-col gap-3">
      <InvalidNote v-for="n in invalid" :key="n.path" :note="n" :root="store.state.root" />
    </div>
    <p v-if="store.state && !groups.length" class="mt-6 text-muted-foreground">
      Pas encore de séance.
    </p>
    <section v-for="g in groups" :key="g.title" class="mt-6">
      <h2 v-if="programme" class="text-[1.25rem] font-bold">{{ g.title }}</h2>
      <ul class="grid-cards mt-4">
        <li v-for="c in g.cards" :key="c.key">
          <RouterLink :to="c.to" class="card" data-testid="seance-card">
            <span class="cover" :class="c.image ? 'plate' : 'bg-surface-2'">
              <img v-if="c.image" :src="c.image" alt="" />
            </span>
            <span class="mt-3 font-bold" data-testid="seance-name">{{ c.name }}</span>
            <span class="text-sm text-muted-foreground" data-testid="seance-about">
              <template v-if="c.tests">Tests</template>
              <span
                v-else-if="c.sorte"
                class="font-bold"
                :style="{ color: `var(--sorte-${c.sorte})` }"
                >{{ SORTE_LABEL[c.sorte] }}</span><template
                v-if="(c.tests || c.sorte) && c.minutes"
              >
                · </template
              >{{ c.minutes }}
            </span>
            <span v-if="c.when" class="text-sm" data-testid="seance-when">{{ c.when }}</span>
          </RouterLink>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.page {
  max-width: 112.5rem;
  margin-inline: auto;
  padding: 1.75rem 2.5rem 6rem;
}
.grid-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
  gap: 2rem 1.5rem;
}
.card {
  display: flex;
  flex-direction: column;
  border-radius: 1rem;
}
.cover {
  display: grid;
  grid-template: 100% / 100%;
  aspect-ratio: 8 / 5;
  overflow: hidden;
  border-radius: 1rem;
}
.cover img {
  width: 100%;
  height: 100%;
  padding: 0.9rem;
  object-fit: contain;
}
</style>
