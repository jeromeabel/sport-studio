<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { cueParts } from "../../../domain/cue";
import { exerciseSeances, sectionOf, toAsk, variants } from "../../../domain/exercise-list";
import { planName } from "../../../domain/plan-grid";
import { CARE_TEXT } from "../../../domain/seance-view";
import EditableText from "../components/exercises/EditableText.vue";
import InvalidNote from "../components/InvalidNote.vue";
import { missingImage } from "../exercise";
import { useExerciseDrafts } from "../exercise-drafts";
import { listContext, waitingFor } from "../list-context";
import { namedGoals, useMoi } from "../moi";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";

/** Un exercice : on lit la fiche, on touche un texte pour le corriger, il s'écrit seul. */
const props = defineProps<{ slug: string }>();
const store = useStudioStore();
const drafts = useExerciseDrafts();
const moi = useMoi();
const today = useStudioToday();
onMounted(() => void moi.load("objectifs"));

const context = computed(() => listContext(store.state, today.value));
const exercise = computed(() => context.value?.exercises.find((e) => e.slug === props.slug));
const invalid = computed(() =>
  store.state?.invalid.find((n) =>
    [`catalogue/${props.slug}.md`, `data/catalogue/${props.slug}.md`].includes(n.path),
  ),
);
const text = computed(() => drafts.text(props.slug));
const entry = computed(() => drafts.get(props.slug));
const status = computed(() => drafts.status(props.slug));

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const cues = computed(() =>
  (text.value?.cues ?? []).map((cue) => {
    const { word, text: said } = cueParts(cue);
    return { word, shown: capital(said) };
  }),
);
/** La majuscule n'est que de l'affichage : la note garde sa casse et son mot de tête. */
function editCue(i: number, shown: string): void {
  const cue = text.value?.cues[i];
  if (cue === undefined) return;
  const { word, text: said } = cueParts(cue);
  const lower = said.charAt(0) !== said.charAt(0).toUpperCase();
  const next = lower ? shown.charAt(0).toLowerCase() + shown.slice(1) : shown;
  drafts.edit(props.slug, i, word ? `${word} : ${next}` : next);
}

const images = computed(() => {
  const e = exercise.value;
  if (!e || missingImage(store.state?.errors ?? [], e)) return [];
  return e.postures.map((p) => ({ url: store.imageUrl(e, p.image), label: p.label }));
});
const others = computed(() => images.value.slice(2));
const ways = computed(() => variants(exercise.value?.notes ?? ""));
const FIRST = 3;
const allWays = ref(false);
const shownWays = computed(() =>
  [
    { id: "easier", title: "Plus facile", list: others.value.length ? [] : ways.value.easier },
    { id: "harder", title: "Plus dur", list: ways.value.harder },
  ]
    .filter((w) => w.list.length)
    .map((w) => ({ ...w, shown: allWays.value ? w.list : w.list.slice(0, FIRST) })),
);
const moreWays = computed(() => shownWays.value.some((w) => w.shown.length < w.list.length));

const care = computed(
  () =>
    !!context.value &&
    !!exercise.value &&
    toAsk(context.value, waitingFor(store.state))(exercise.value),
);
const seances = computed(() => (context.value ? exerciseSeances(context.value, props.slug) : []));
const goals = computed(() =>
  namedGoals(
    (context.value?.programme?.objectifs ?? []).filter((o) =>
      seances.value.some((s) => o.cibles.includes(s.slug)),
    ),
    moi.objectifs?.rows ?? null,
  ).slice(0, 3),
);
</script>

<template>
  <div class="page">
    <template v-if="exercise && text">
      <div class="flex items-center gap-4">
        <RouterLink :to="{ name: 'studio-exercises' }" class="back">‹ Exercices</RouterLink>
        <div
          class="flex h-9 min-w-0 flex-1 items-center gap-x-3 text-sm whitespace-nowrap"
          role="status"
          data-testid="exercise-status"
        >
          <template v-if="entry?.conflict">
            <span class="font-semibold">Cette note a changé ailleurs.</span>
            <button type="button" class="link" @click="drafts.reload(slug)">Recharger</button>
            <button type="button" class="link" @click="drafts.keepMine(slug)">
              Garder ma version
            </button>
          </template>
          <template v-else-if="status === 'error'">
            <span class="min-w-0 truncate" :title="entry?.error ?? undefined"
              ><b>Pas enregistré</b> : {{ entry?.error }}</span
            >
            <button type="button" class="link" @click="drafts.save(slug)">Réessayer</button>
          </template>
          <span v-else class="text-muted-foreground">{{
            status === "saving" ? "Enregistrement…" : "Enregistré"
          }}</span>
        </div>
      </div>
      <div class="cols">
        <div class="min-w-0">
          <ul class="images" :class="{ single: images.length === 1 }">
            <li v-for="p in images.slice(0, 2)" :key="p.url" class="image plate">
              <img :src="p.url" :alt="p.label" />
            </li>
            <li v-if="!images.length" class="image bg-surface-2" />
          </ul>
          <section v-if="others.length" data-testid="other-ways">
            <h2 class="mt-8 mb-4 text-[1.25rem] font-bold">D'autres façons</h2>
            <ul class="flex flex-wrap gap-4">
              <li v-for="p in others" :key="p.url" class="other">
                <span class="image plate"><img :src="p.url" alt="" /></span>
                <span class="mt-1.5 block text-sm">{{ p.label }}</span>
              </li>
            </ul>
          </section>
        </div>
        <div class="min-w-0">
          <h1 class="text-[2rem] leading-tight font-bold">
            <EditableText
              :key="slug"
              field="name"
              label="Nom de l'exercice"
              :value="text.name"
              @edit="drafts.edit(slug, 'name', $event)"
            />
          </h1>
          <p class="mt-1 text-muted-foreground">
            {{ sectionOf(exercise.type) }} · {{ exercise.zones.join(", ") }}
          </p>
          <p v-if="care" class="mt-3 font-semibold">{{ CARE_TEXT }}</p>
          <p class="mt-3 text-sm text-muted-foreground">
            Touche un texte pour le corriger. Il change partout.
          </p>
          <dl class="cues">
            <template v-for="(c, i) in cues" :key="`${slug}-${i}`">
              <dt class="text-muted-foreground">{{ c.word }}</dt>
              <dd>
                <EditableText
                  :field="String(i)"
                  :label="c.word ?? 'Consigne'"
                  :value="c.shown"
                  @edit="editCue(i, $event)"
                />
              </dd>
            </template>
          </dl>
          <section v-for="w in shownWays" :key="w.id" class="mt-6" :data-testid="w.id">
            <h2 class="mb-1 text-[1.25rem] font-bold">{{ w.title }}</h2>
            <ul>
              <li v-for="x in w.shown" :key="x" class="py-[0.3rem]">{{ x }}</li>
            </ul>
          </section>
          <button
            v-if="moreWays"
            type="button"
            class="link mt-2 text-sm"
            data-testid="all-ways"
            @click="allWays = true"
          >
            Voir toutes les façons
          </button>
          <section class="mt-7" data-testid="exercise-seances">
            <h2 class="mb-1 text-[1.25rem] font-bold">Où il est</h2>
            <p class="leading-8">
              <template v-for="(s, i) in seances" :key="s.slug"
                ><template v-if="i">, </template
                ><RouterLink
                  :to="{ name: 'studio-seance', params: { slug: s.slug } }"
                  class="link font-semibold"
                  >{{ planName(s) }}</RouterLink
                ></template
              >
              <template v-if="!seances.length">Dans aucune séance de ton plan.</template>
            </p>
          </section>
          <section v-if="goals.length" class="mt-6">
            <h2 class="mb-1 text-[1.25rem] font-bold">Objectifs</h2>
            <ul class="mt-2 flex flex-col items-start gap-2">
              <li v-for="g in goals" :key="g.id" class="max-w-full">
                <RouterLink to="/studio/moi/objectifs" class="goal" :title="g.name">
                  <svg
                    viewBox="0 0 16 16"
                    class="mr-2 size-4 flex-none"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    aria-hidden="true"
                  >
                    <circle cx="8" cy="8" r="6.6" />
                    <circle cx="8" cy="8" r="2.4" />
                  </svg>
                  <span class="truncate">{{ g.name }}</span><span class="flex-none">&nbsp;›</span>
                </RouterLink>
              </li>
            </ul>
          </section>
          <RouterLink
            :to="{ name: 'studio-exercise-settings', params: { slug } }"
            class="link mt-8 inline-flex items-center text-sm text-muted-foreground"
            >Tous les réglages ›</RouterLink
          >
        </div>
      </div>
    </template>
    <InvalidNote v-else-if="invalid && store.state" :note="invalid" :root="store.state.root" />
    <div v-else-if="store.state" role="alert">
      <p>Cet exercice n'existe pas.</p>
      <RouterLink :to="{ name: 'studio-exercises' }" class="link">Voir les exercices ›</RouterLink>
    </div>
    <p v-else-if="!store.error" class="text-muted-foreground">Chargement…</p>
  </div>
</template>

<style scoped>
.page {
  max-width: 112.5rem;
  margin-inline: auto;
  padding: 1.5rem 2.5rem 6rem;
}
.cols {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  gap: 4rem;
  align-items: start;
  margin-top: 0.75rem;
}
.images {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}
.images.single {
  grid-template-columns: minmax(0, 1fr);
}
.image {
  display: grid;
  grid-template: 100% / 100%;
  aspect-ratio: 1.1;
  overflow: hidden;
  border-radius: 1rem;
}
.image img {
  width: 100%;
  height: 100%;
  padding: 0.75rem;
  object-fit: contain;
}
.other {
  width: 9.5rem;
}
.other .image {
  height: 8rem;
  aspect-ratio: auto;
}
.cues {
  display: grid;
  grid-template-columns: 5.5rem minmax(0, 1fr);
  gap: 0.5rem 1rem;
  margin: 1rem 0 2rem;
}
.goal {
  display: inline-flex;
  max-width: 100%;
  min-height: 2.5rem;
  align-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  padding-inline: 1rem;
  font-weight: 600;
}
.link {
  min-height: 2.25rem;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.back {
  display: inline-flex;
  min-height: 2.25rem;
  align-items: center;
  color: var(--muted-foreground);
  font-weight: 600;
}
.back:hover {
  color: var(--foreground);
}
</style>
