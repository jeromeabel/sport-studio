<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { MUSCLE_LABELS } from "../../../domain/body";
import { exerciseSections, toAsk } from "../../../domain/exercise-list";
import { MUSCLES, type Muscle } from "../../../domain/schema";
import { CARE_TEXT } from "../../../domain/seance-view";
import BodyPick from "../components/exercises/BodyPick.vue";
import InvalidNote from "../components/InvalidNote.vue";
import { listContext, waitingFor } from "../list-context";
import { postureUrl } from "../preview";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";

/** Les exercices en images : ceux du plan d'abord, tous à la demande, ou par partie du corps. */
const store = useStudioStore();
const today = useStudioToday();
const route = useRoute();
const router = useRouter();

const query = ref("");
const context = computed(() => listContext(store.state, today.value));
const hasPlan = computed(() => !!context.value?.programme);
const all = computed(() => !hasPlan.value || route.query.tous === "1");
const muscle = computed<Muscle | null>(() => MUSCLES.find((m) => m === route.query.muscle) ?? null);
/** Le filtre vit dans l'adresse : revenir d'un exercice le retrouve. */
function go(next: { all?: boolean; muscle?: Muscle | null }): void {
  const { all: everywhere, muscle: part } = { all: all.value, muscle: muscle.value, ...next };
  void router.replace({
    query: {
      ...(everywhere && hasPlan.value ? { tous: "1" } : {}),
      ...(part ? { muscle: part } : {}),
    },
  });
}
const pick = (m: Muscle): void => go({ muscle: m === muscle.value ? null : m });

const sections = computed(() => {
  const c = context.value;
  if (!c) return [];
  const ask = toAsk(c, waitingFor(store.state));
  return exerciseSections(c, {
    scope: all.value ? "all" : "plan",
    query: query.value,
    muscle: muscle.value,
  }).map((s) => ({
    title: s.title,
    cards: s.items.map(({ exercise, under }) => ({
      slug: exercise.slug,
      name: exercise.name,
      image: postureUrl(store.state?.errors ?? [], exercise),
      under: ask(exercise) ? CARE_TEXT : under,
    })),
  }));
});
/** Chercher partout ne sert que si quelque chose restreint encore la liste. */
const canWiden = computed(() => !!muscle.value || (!all.value && !query.value.trim()));
const invalid = computed(
  () => store.state?.invalid.filter((n) => /^(data\/)?catalogue\//.test(n.path)) ?? [],
);
const title = (m: Muscle): string => MUSCLE_LABELS[m].replace(/^./, (c) => c.toUpperCase());
</script>

<template>
  <div class="page">
    <h1 class="text-[2rem] leading-tight font-bold">Exercices</h1>
    <div v-if="store.state && invalid.length" class="mt-6 flex flex-col gap-3">
      <InvalidNote v-for="n in invalid" :key="n.path" :note="n" :root="store.state.root" />
    </div>
    <div v-if="context" class="cols">
      <div class="side">
        <input
          v-model="query"
          type="search"
          class="search"
          placeholder="Chercher un exercice"
          aria-label="Chercher un exercice"
        />
        <div v-if="hasPlan" class="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            class="chip"
            data-testid="scope-plan"
            :aria-pressed="!all"
            @click="go({ all: false })"
          >
            Dans ton plan
          </button>
          <button
            type="button"
            class="chip"
            data-testid="scope-all"
            :aria-pressed="all"
            @click="go({ all: true })"
          >
            Tous
          </button>
        </div>
        <p class="mt-6 flex min-h-9 items-center whitespace-pre" data-testid="muscle-line">
          <template v-if="muscle"
            ><b>{{ title(muscle) }}</b
            >{{ " · "
            }}<button type="button" class="link" @click="go({ muscle: null })">
              {{ "Tout le corps" }}
            </button></template
          ><span v-else class="text-muted-foreground">Touche une partie du corps</span>
        </p>
        <BodyPick :chosen="muscle" @pick="pick" />
      </div>
      <div class="min-w-0">
        <div v-if="!sections.length" class="empty">
          <p>Aucun exercice ici.</p>
          <button
            v-if="canWiden"
            type="button"
            class="link mt-2 font-semibold"
            data-testid="search-all"
            @click="go({ all: true, muscle: null })"
          >
            Chercher dans tous les exercices
          </button>
        </div>
        <section v-for="s in sections" :key="s.title" class="mb-10">
          <h2 class="mb-4 text-[1.25rem] font-bold">
            {{ s.title }}
            <span class="font-normal text-muted-foreground">{{ s.cards.length }}</span>
          </h2>
          <ul class="grid-cards">
            <li v-for="c in s.cards" :key="c.slug">
              <RouterLink
                :to="{ name: 'studio-exercise', params: { slug: c.slug } }"
                class="card"
                data-testid="exercise-card"
              >
                <span class="image" :class="c.image ? 'plate' : 'bg-surface-2'">
                  <img v-if="c.image" :src="c.image" alt="" loading="lazy" />
                </span>
                <span class="name font-bold" data-testid="exercise-name">{{ c.name }}</span>
                <span class="text-sm text-muted-foreground" data-testid="exercise-under">{{
                  c.under
                }}</span>
              </RouterLink>
            </li>
          </ul>
        </section>
      </div>
    </div>
    <p v-else-if="!store.error" class="mt-6 text-muted-foreground">Chargement…</p>
  </div>
</template>

<style scoped>
.page {
  max-width: 112.5rem;
  margin-inline: auto;
  padding: 1.75rem 2.5rem 6rem;
}
.cols {
  display: grid;
  grid-template-columns: 18rem minmax(0, 1fr);
  gap: 3rem;
  align-items: start;
  margin-top: 1.5rem;
}
.side {
  position: sticky;
  top: 1.5rem;
}
.search {
  width: 100%;
  height: 3rem;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  padding-inline: 1.25rem;
}
.chip {
  min-height: 2.5rem;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  padding-inline: 1rem;
  color: var(--muted-foreground);
  font-weight: 550;
}
.chip[aria-pressed="true"] {
  border-color: var(--foreground);
  background: var(--foreground);
  color: var(--background);
}
.link {
  min-height: 2.25rem;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.empty {
  max-width: 40rem;
  border: 1px dashed var(--border-strong);
  border-radius: 1rem;
  padding: 3rem;
}
.grid-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(13.5rem, 1fr));
  gap: 1.75rem 1.25rem;
}
.card {
  display: flex;
  flex-direction: column;
  border-radius: 1rem;
}
.card:hover .name {
  text-decoration: underline;
  text-underline-offset: 0.2em;
}
.image {
  display: grid;
  grid-template: 100% / 100%;
  aspect-ratio: 1.1;
  margin-bottom: 0.6rem;
  overflow: hidden;
  border-radius: 1rem;
}
.image img {
  width: 100%;
  height: 100%;
  padding: 0.6rem;
  object-fit: contain;
}
</style>
