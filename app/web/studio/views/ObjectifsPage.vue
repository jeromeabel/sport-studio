<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { CircleAlert } from "@lucide/vue";
import { DAY_NAMES } from "../../../domain/home";
import { goalTitle, objectifView, type ObjectifView } from "../../../domain/objectif-view";
import type { Fiche } from "../../../domain/fiche";
import type { Objectif } from "../../../domain/profil";
import { getFiche } from "../api";
import WeightChart from "../components/moi/WeightChart.vue";
import { missingImage } from "../exercise";
import { longDate } from "../home";
import { listContext } from "../list-context";
import { useMoi } from "../moi";
import { askGoal } from "../plan-goal";
import { useStudioStore } from "../store";
import { useJournal } from "../useJournal";
import { useStudioToday } from "../useStudioToday";
import { useWeight } from "../useWeight";

/** Où tu en es de chaque objectif, et ce que le plan en fait. En lecture. */
const props = defineProps<{ n: number }>();
const store = useStudioStore();
const moi = useMoi();
const router = useRouter();
const today = useStudioToday();
const journal = useJournal();
onMounted(() => void moi.load("objectifs"));
/** Celui que l'objectif nomme d'abord, puis ceux qui le citent. */
const tests = computed(() => {
  const main = row.value?.view.test;
  const rest = moi.followers(row.value?.o.id ?? null).filter((t) => t.slug !== main?.slug);
  return main ? [main, ...rest] : rest;
});

const context = computed(() => {
  const c = listContext(store.state, today.value);
  if (!c || !store.state || !journal.entries.value) return null;
  return {
    ...c,
    reperes: store.state.studio.reperes ?? [],
    entries: journal.entries.value,
    today: today.value,
  };
});

/** Image d'un PNG du catalogue : celle d'un exercice qui la porte et l'a sur le disque. */
function url(image: string | null | undefined): string | null {
  const c = context.value;
  if (!image || !c) return null;
  const e = c.exercises.find((x) => x.postures.some((p) => p.image === image));
  return e && !missingImage(store.state?.errors ?? [], e) ? store.imageUrl(e, image) : null;
}

type Row = { n: number; o: Objectif; view: ObjectifView; image: string | null };
const note = computed(() => moi.objectifsNote);
const rows = computed((): Row[] => {
  const c = context.value;
  const all = note.value?.data?.objectifs ?? [];
  if (!c) return [];
  const sorted = [
    ...all.filter((o) => o.rang === "prioritaire"),
    ...all.filter((o) => o.rang !== "prioritaire"),
  ];
  return sorted.map((o, i) => ({ n: i + 1, o, view: objectifView(o, c), image: url(o.image) }));
});
const groups = computed(() =>
  [
    { name: "En premier", rows: rows.value.filter((r) => r.o.rang === "prioritaire") },
    { name: "Ensuite", rows: rows.value.filter((r) => r.o.rang !== "prioritaire") },
  ].filter((g) => g.rows.length > 0),
);
const row = computed(() => rows.value.find((r) => r.n === props.n) ?? null);

/** Pesées de la fiche du profil, en plus de celles du journal ; sans elles, la courbe s'en passe. */
const fiche = ref<Fiche | null>(null);
onMounted(async () => {
  const res = await getFiche();
  if (res.ok) fiche.value = res.data.data;
});
const {
  points: weights,
  lines: weightMarks,
  ready: weightReady,
} = useWeight(
  () => fiche.value ?? { pesees: [] },
  () => journal.entries.value,
);

const PLAN_TEXT: Record<ObjectifView["plan"], string> = {
  aims: "Ton plan le vise.",
  touches: "Ton plan y touche, sans le viser.",
  none: "Ton plan ne le travaille pas.",
};
const nowDetail = (v: ObjectifView): string => {
  if (!v.test) return "Aucun test ne suit cet objectif";
  if (v.now.state === "declared" && !v.now.date) return `${v.test.label} · Déclaré`;
  if (!v.now.date) return v.test.label;
  const how = v.now.state === "declared" ? "Déclaré" : "Mesuré";
  return `${v.test.label} · ${how} le ${longDate(v.now.date)}`;
};
const nextTest = (v: ObjectifView): string => {
  if (v.nextTest) return longDate(v.nextTest);
  if (v.when) return v.when;
  if (v.test?.kind === "poids")
    return v.test.every === 1 ? "Chaque semaine" : `Toutes les ${v.test.every} semaines`;
  return "Aucun prévu";
};
const hereText = (v: ObjectifView): string => {
  const declared = v.now.state === "declared";
  if (v.done) return declared ? "Étape tenue, déclarée" : "Étape tenue";
  return declared ? "Tu es là, à mesurer" : "Tu es là";
};
const steps = computed(() =>
  (row.value?.view.steps ?? []).map((s) => ({ ...s, url: url(s.image) })),
);
const pictured = computed(() => steps.value.some((s) => s.url));
const exercises = computed(() =>
  (row.value?.o.exercices ?? []).flatMap((slug) => {
    const e = context.value?.exercises.find((x) => x.slug === slug);
    return e ? [{ slug, name: e.name, url: url(e.postures[0]?.image) }] : [];
  }),
);
const busy = computed(() => row.value?.view.days.some((d) => d.items.length > 0) ?? false);

const retry = () => {
  void moi.load("objectifs");
  void journal.read();
};
function seeInPlan(): void {
  const slug = context.value?.programme?.slug;
  if (!slug || !row.value) return;
  if (row.value.view.plan === "aims") askGoal(row.value.o.id);
  void router.push({ name: "studio-plan", params: { slug } });
}
const problem = computed(
  () => moi.errors.objectifs?.text ?? note.value?.error ?? journal.error.value ?? null,
);
const empty = computed(() => !!note.value && !note.value.data?.objectifs.length);
</script>

<template>
  <div class="page">
    <div v-if="problem" role="alert" class="flex flex-wrap items-center gap-4">
      <p><b>Tes objectifs ne se lisent pas</b> : {{ problem }}</p>
      <button type="button" class="action" @click="retry">Réessayer</button>
    </div>
    <div v-else-if="empty" data-testid="objectifs-empty">
      <h1 class="text-[2rem] leading-tight font-bold">Objectifs</h1>
      <p class="mt-2">Aucun objectif pour l'instant.</p>
      <RouterLink :to="{ name: 'studio-objectifs-edit' }" class="link inline-flex items-center"
        >Écrire un objectif ›</RouterLink
      >
    </div>
    <p v-else-if="!context || !note" class="text-muted-foreground">Chargement…</p>

    <div v-else class="cols">
      <nav aria-label="Objectifs" class="min-w-0">
        <template v-for="g in groups" :key="g.name">
          <h2 class="group">{{ g.name }}</h2>
          <ul>
            <li v-for="r in g.rows" :key="r.o.id">
              <RouterLink
                :to="{ name: 'studio-objectifs', params: { n: r.n } }"
                class="row"
                :class="{ on: r.n === n }"
                :aria-current="r.n === n ? 'page' : undefined"
                data-testid="goal-row"
              >
                <span v-if="r.image" class="thumb plate"><img :src="r.image" alt="" /></span>
                <span v-else class="thumb none" aria-hidden="true">{{ r.view.tile }}</span>
                <span class="min-w-0">
                  <b class="block leading-snug">{{ goalTitle(r.o) }}</b>
                  <span class="line-clamp-2 text-sm text-muted-foreground">{{
                    r.view.now.value ?? "Pas mesuré"
                  }}</span>
                </span>
              </RouterLink>
            </li>
          </ul>
        </template>
        <RouterLink
          :to="{ name: 'studio-objectifs-edit' }"
          class="mt-6 ml-2.5 inline-flex min-h-9 items-center text-sm text-muted-foreground hover:text-foreground"
          >Modifier les objectifs ›</RouterLink
        >
        <RouterLink
          :to="{ name: 'studio-tests' }"
          class="ml-2.5 flex min-h-9 w-fit items-center text-sm text-muted-foreground hover:text-foreground"
          data-testid="all-tests"
          >Tous les tests ›</RouterLink
        >
      </nav>

      <article v-if="row" class="min-w-0" data-testid="goal">
        <h1 class="flex items-start gap-2.5 text-[2rem] leading-tight font-bold">
          <svg
            viewBox="0 0 16 16"
            class="mt-1.5 size-7 flex-none"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="6.6" />
            <circle cx="8" cy="8" r="2.4" />
          </svg>
          <span class="min-w-0">{{ row.view.title }}</span>
        </h1>
        <p class="text-muted-foreground" data-testid="goal-plan">{{ PLAN_TEXT[row.view.plan] }}</p>

        <dl class="state">
          <div>
            <dt>Aujourd'hui</dt>
            <dd class="big">{{ row.view.now.value ?? "Pas mesuré" }}</dd>
            <dd class="text-muted-foreground">{{ nowDetail(row.view) }}</dd>
          </div>
          <div>
            <dt>Prochaine étape</dt>
            <dd class="big">{{ row.view.next ?? "Pas encore écrite" }}</dd>
          </div>
          <div>
            <dt>Prochain test</dt>
            <dd class="big">{{ nextTest(row.view) }}</dd>
          </div>
        </dl>

        <div v-if="row.view.test?.kind === 'poids' && weights.length" class="mt-8 max-w-[44rem]">
          <WeightChart
            :class="{ invisible: !weightReady }"
            :points="weights"
            :lines="weightMarks"
            :today="today"
          />
        </div>

        <section v-if="steps.length" class="mt-10">
          <h2 class="text-[1.25rem] font-bold">Le chemin</h2>
          <ol class="path" :class="{ pictured }" data-testid="path">
            <li v-for="(s, i) in steps" :key="i" :class="s.state">
              <span v-if="pictured" class="step-image" :class="{ plate: s.url }"
                ><img v-if="s.url" :src="s.url" alt=""
              /></span>
              <span class="block">{{ s.text }}</span>
              <span v-if="s.state === 'here'" class="block text-sm text-muted-foreground">{{
                hereText(row.view)
              }}</span>
              <span v-else-if="s.state === 'past'" class="sr-only">Étape passée</span>
            </li>
          </ol>
          <p v-if="row.view.note" class="mt-4 max-w-[60ch]" data-testid="path-note">
            {{ row.view.note }}
          </p>
        </section>

        <p v-if="row.o.attention" class="warning">
          <CircleAlert class="mt-0.5 size-5 flex-none text-status-warning" aria-hidden="true" />
          <span>{{ row.o.attention }}</span>
        </p>

        <section v-if="row.o.methode" class="mt-10">
          <h2 class="text-[1.25rem] font-bold">Comment y aller</h2>
          <ol class="mt-2">
            <li v-for="(m, i) in row.o.methode" :key="i" class="method">
              <b class="font-semibold">{{ i + 1 }}. {{ m.texte }}</b>
              <span class="text-muted-foreground">{{ m.jusqua }}</span>
            </li>
          </ol>
        </section>

        <section v-if="exercises.length" class="mt-10">
          <h2 class="text-[1.25rem] font-bold">Les exercices qui le travaillent</h2>
          <ul class="mt-3 flex flex-wrap gap-4">
            <li v-for="e in exercises" :key="e.slug" class="w-[9.5rem]">
              <RouterLink :to="{ name: 'studio-exercise', params: { slug: e.slug } }" class="tile">
                <span class="tile-image plate"><img v-if="e.url" :src="e.url" alt="" /></span>
                <span class="mt-2 block leading-snug font-semibold">{{ e.name }}</span>
              </RouterLink>
            </li>
          </ul>
        </section>

        <section class="mt-10" data-testid="goal-tests">
          <h2 class="text-[1.25rem] font-bold">Ses tests</h2>
          <ul v-if="tests.length" class="mt-2">
            <li v-for="t in tests" :key="t.slug">
              <RouterLink
                :to="{ name: 'studio-test', params: { slug: t.slug } }"
                class="link inline-flex items-center"
                >{{ t.label }}</RouterLink><span
                v-if="t.status === 'paused'"
                class="ml-2 text-muted-foreground"
                >en pause</span
              >
            </li>
          </ul>
          <p v-else class="mt-2 text-muted-foreground">Aucun test.</p>
        </section>

        <section class="mt-10">
          <h2 class="text-[1.25rem] font-bold">Dans ton plan</h2>
          <template v-if="busy">
            <ul class="week" data-testid="goal-week">
              <li
                v-for="d in row.view.days"
                :key="d.day"
                :class="{ none: !d.items.length }"
                :style="
                  d.items[0]?.sorte ? { '--sorte': `var(--sorte-${d.items[0].sorte})` } : undefined
                "
              >
                <span class="text-sm text-muted-foreground">{{ DAY_NAMES[d.day] }}</span>
                <span v-if="!d.items.length" class="sr-only">Rien pour cet objectif</span>
                <div v-for="i in d.items" :key="i.key">
                  <b class="block leading-snug">{{ i.name }}</b>
                  <span class="block text-sm text-muted-foreground">{{ i.weeks }}</span>
                  <span v-if="i.dose" class="block text-sm"
                    ><template v-if="i.exercise">{{ i.exercise }} : </template
                    ><template v-for="(part, k) in i.dose.split(' → ')" :key="k"
                      ><template v-if="k"> → </template
                      ><span class="whitespace-nowrap">{{ part }}</span></template
                    ></span
                  >
                </div>
              </li>
            </ul>
            <button type="button" class="action" data-testid="see-plan" @click="seeInPlan">
              {{ row.view.plan === "aims" ? "Voir ces jours dans Plan ›" : "Voir le plan ›" }}
            </button>
          </template>
          <p v-else class="mt-2 text-muted-foreground">Aucun jour.</p>
        </section>
      </article>
      <div v-else role="alert">
        <p>Cet objectif n'existe pas.</p>
        <RouterLink :to="{ name: 'studio-objectifs', params: { n: 1 } }" class="link"
          >Voir le premier ›</RouterLink
        >
      </div>
    </div>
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
  grid-template-columns: 22rem minmax(0, 1fr);
  gap: 3.5rem;
  align-items: start;
}
.group {
  margin: 1.5rem 0 0.4rem 0.6rem;
  color: var(--muted-foreground);
  font-weight: 600;
}
.group:first-child {
  margin-top: 0.4rem;
}
.row {
  display: flex;
  align-items: center;
  gap: 1rem;
  border-radius: 1rem;
  padding: 0.6rem;
}
.row:hover {
  background: var(--surface);
}
.row.on {
  background: var(--surface-2);
}
.thumb {
  display: grid;
  grid-template: 100% / 100%;
  width: 3.75rem;
  height: 3.75rem;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: 0.75rem;
}
.thumb.none {
  border: 1px solid var(--border);
  color: var(--muted-foreground);
  font-weight: 700;
}
.thumb img {
  width: 100%;
  height: 100%;
  padding: 0.2rem;
  object-fit: contain;
}
.state {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-top: 1.75rem;
}
.state > div + div {
  border-left: 1px solid var(--border);
  padding-left: 2.25rem;
}
.state > div {
  padding-right: 1.5rem;
}
.state dt {
  color: var(--muted-foreground);
}
.state .big {
  font-size: 1.75rem;
  line-height: 1.2;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.path {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.9rem;
}
.path li {
  min-width: 0;
  flex: 1;
  border-top: 4px solid var(--border);
  padding: 0.7rem 0.5rem 0 0;
  color: var(--muted-foreground);
  line-height: 1.3;
  overflow-wrap: break-word;
}
/* Peu d'étapes : des images à la taille des autres chemins. */
.path.pictured li {
  max-width: 18rem;
}
.path .past {
  border-color: var(--foreground);
  color: var(--foreground);
}
.path .here {
  border-color: var(--primary);
  color: var(--foreground);
  font-weight: 700;
}
.step-image {
  display: grid;
  grid-template: 100% / 100%;
  aspect-ratio: 1.15;
  margin-bottom: 0.6rem;
  overflow: hidden;
  border-radius: 0.75rem;
}
.next .step-image {
  opacity: 0.55;
}
.step-image img,
.tile-image img {
  width: 100%;
  height: 100%;
  padding: 0.4rem;
  object-fit: contain;
}
.method {
  display: grid;
  grid-template-columns: 22rem minmax(0, 1fr);
  gap: 1rem;
  padding-block: 0.3rem;
}
.warning {
  display: flex;
  gap: 0.6rem;
  margin-top: 2rem;
  border-left: 4px solid var(--status-warning);
  border-radius: 1rem;
  padding: 1rem 1.25rem;
  background: var(--surface-2);
}
.tile {
  display: block;
}
.tile:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.tile-image {
  display: grid;
  grid-template: 100% / 100%;
  height: 8rem;
  overflow: hidden;
  border-radius: 1rem;
}
.week {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0.4rem;
  margin: 0.75rem 0 1.25rem;
}
.week li {
  --sorte: var(--muted-foreground);
  display: flex;
  min-height: 7.5rem;
  flex-direction: column;
  gap: 0.6rem;
  border-radius: 0.75rem;
  padding: 0.7rem 0.75rem;
  background: color-mix(in srgb, var(--sorte) 20%, var(--surface));
  overflow-wrap: anywhere;
}
.week .none {
  border: 1px solid var(--border);
  background: none;
}
.action {
  display: inline-flex;
  min-height: 2.5rem;
  align-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  padding-inline: 1rem;
  font-size: 0.94rem;
  font-weight: 600;
}
.action:hover {
  background: var(--surface-2);
}
.link {
  min-height: 2.25rem;
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>
