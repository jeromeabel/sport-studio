<script setup lang="ts">
import { computed, ref, toRaw, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { ArrowLeftRight, Info, PencilLine, Plus, X } from "@lucide/vue";
import { CHIPS, filterExercises, fold, type ChipId } from "../../../../domain/exercise-filter";
import { itemLabel, missingItems } from "../../../../domain/materiel";
import { replacementOrder } from "../../../../domain/replace-step";
import { MOVEMENT_LABELS } from "../../../../domain/body";
import type { Exercise } from "../../../../domain/schema";
import { TYPE_LABELS } from "../../catalogue";
import { useDesk } from "../../desk";
import { exerciseRoute } from "../../ideas";
import { exerciseImage, stepExercise } from "../../nav";
import { useStudioStore } from "../../store";
import { newExercises } from "../../usage";
import InvalidNote from "../InvalidNote.vue";
import ExerciseSheet from "./ExerciseSheet.vue";

/**
 * Colonne de droite : le catalogue en lignes, pour ajouter ou remplacer. À côté d'un exercice
 * ouvert seul (`/studio/exercices/…`), une tuile ouvre sa fiche au centre.
 */
const route = useRoute();
const router = useRouter();
const browsing = computed(
  () => route.name === "studio-exercise" || route.name === "studio-exercise-new",
);
const store = useStudioStore();
const desk = useDesk();

const query = ref("");
const chip = ref<ChipId>("tout");
const onlyMine = ref(true);

// « Remplacer » part d'une liste entière, puis la recherche d'avant revient.
const kept = ref<{ query: string; chip: ChipId } | null>(null);
watch(
  () => desk.replacing !== null,
  (on) => {
    if (on) {
      kept.value ??= { query: query.value, chip: chip.value };
      query.value = "";
      chip.value = "tout";
    } else if (kept.value) {
      ({ query: query.value, chip: chip.value } = kept.value);
      kept.value = null;
    }
  },
);

const studio = computed(() => (store.state ? toRaw(store.state).studio : null));
const known = computed(() => store.state?.materiel.state === "ok");
const target = computed(
  () =>
    (!browsing.value &&
      desk.form?.phases.flatMap((p) => p.steps).find((s) => s.id === desk.replacing)) ||
    null,
);
const all = computed<Exercise[]>(() => {
  if (!studio.value) return [];
  return target.value
    ? replacementOrder(
        stepExercise(target.value, studio.value),
        studio.value.exercises,
        desk.available,
      )
    : [...studio.value.exercises].sort((a, b) => a.name.localeCompare(b.name, "fr"));
});
const found = computed(() =>
  filterExercises(all.value, {
    chip: chip.value,
    query: query.value,
    available: onlyMine.value ? desk.available : null,
  }),
);
/** Jamais servis : dit seulement quand c'est l'exception, sinon le mot est partout. */
const fresh = computed(() => {
  const list =
    store.state && studio.value ? newExercises(studio.value, toRaw(store.state).propositions) : [];
  return new Set(list.length * 4 <= all.value.length ? list.map((e) => e.slug) : []);
});
const testsOn = computed(() => chip.value === "tests" && !query.value.trim() && !browsing.value);
const invalid = computed(() =>
  (store.state?.invalid ?? []).filter((n) => /^(data\/)?catalogue\//.test(n.path)),
);

type Tile = {
  key: string;
  name: string;
  image: string | null;
  missing: string;
  /** Geste ou sorte, pour comparer sans ouvrir la fiche. */
  sort: string;
  exercise: Exercise | null;
  test: string | null;
};
const tiles = computed<Tile[]>(() => {
  if (!studio.value) return [];
  if (testsOn.value) {
    return (studio.value.reperes ?? []).map((r) => ({
      key: `test:${r.slug}`,
      name: r.label,
      image: exerciseImage(stepExercise({ repere: r.slug }, studio.value!)),
      missing: "",
      sort: "Test",
      exercise: null,
      test: r.slug,
    }));
  }
  return found.value.shown.map((e) => ({
    key: e.slug,
    name: e.name,
    image: exerciseImage(e),
    missing: desk.available ? missingItems(e, desk.available).map(itemLabel).join(", ") : "",
    sort: [
      e.movement ? MOVEMENT_LABELS[e.movement] : TYPE_LABELS[e.type],
      ...(fresh.value.has(e.slug) ? ["nouveau"] : []),
    ].join(" · "),
    exercise: e,
    test: null,
  }));
});
const hidden = computed(() => (testsOn.value ? 0 : found.value.hidden));

function choose(t: Tile): void {
  if (browsing.value) {
    if (t.exercise) void router.push({ name: "studio-exercise", params: { slug: t.key } });
    return;
  }
  if (t.exercise) {
    if (desk.replacing) desk.replaceWith(t.exercise);
    else desk.addExercise(t.exercise);
    return;
  }
  const r = studio.value?.reperes?.find((x) => x.slug === t.test);
  if (r) desk.addTest(r);
}
function lift(t: Tile, e: DragEvent): void {
  desk.dragged = t.exercise
    ? { kind: "exercise", slug: t.exercise.slug }
    : { kind: "test", slug: t.test! };
  if (!e.dataTransfer) return;
  e.dataTransfer.effectAllowed = "copy";
  e.dataTransfer.setData("text/plain", t.name);
}
const searching = computed(() => fold(query.value) !== "");
</script>

<template>
  <div class="flex h-full min-h-0 flex-col" data-testid="shelf">
    <ExerciseSheet v-if="desk.sheet && !browsing && store.state" :slug="desk.sheet" />
    <div v-show="!desk.sheet || browsing" class="flex min-h-0 flex-1 flex-col">
      <div class="shrink-0 px-3.5 pb-2">
        <div class="flex h-12 items-center gap-2 pr-9">
          <h2 class="min-w-0 flex-1 truncate text-base font-bold" data-testid="shelf-title">
            {{
              browsing
                ? "Exercices"
                : target
                  ? `Remplacer ${target.label} par…`
                  : "Ajouter un exercice"
            }}
          </h2>
          <button
            type="button"
            class="hover-tint grid size-9 shrink-0 place-items-center rounded-full"
            :class="!target && 'invisible'"
            aria-label="Annuler le remplacement"
            data-testid="cancel-replace"
            @click="desk.stopReplace()"
          >
            <X class="size-5" aria-hidden="true" />
          </button>
        </div>
        <input
          v-model="query"
          type="search"
          aria-label="Chercher un exercice"
          placeholder="Nom, zone, muscle"
          class="h-11 w-full rounded-xl border border-border-strong bg-background px-3"
          data-testid="shelf-search"
        />
        <div
          class="mt-2 flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Sorte d'exercice"
        >
          <button
            v-for="c in CHIPS"
            :key="c.id"
            type="button"
            :aria-pressed="chip === c.id && !searching"
            :class="(target || browsing) && c.id === 'tests' && 'invisible'"
            :data-chip="c.id"
            class="h-9 rounded-full border border-border px-2.5 text-sm aria-pressed:bg-select aria-pressed:text-select-foreground"
            @click="
              chip = c.id;
              query = '';
            "
          >
            {{ c.label }}
          </button>
        </div>
        <label v-if="known" class="mt-1 flex h-9 cursor-pointer items-center gap-2.5 text-sm">
          <input
            v-model="onlyMine"
            type="checkbox"
            class="size-5 accent-primary"
            data-testid="only-mine"
          />
          Avec mon matériel seulement
        </label>
        <p v-else class="mt-1 flex h-9 items-center text-sm text-muted-foreground">
          <RouterLink
            :to="{ name: 'studio-moi-note', params: { note: 'materiel' } }"
            class="flex min-h-9 items-center underline underline-offset-4"
            data-testid="to-materiel"
            >{{
              store.state?.materiel.state === "invalid"
                ? "Matériel illisible : tout est montré"
                : "Décris ton matériel : tout est montré"
            }}</RouterLink
          >
        </p>
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto px-3.5 pb-24 [scrollbar-gutter:stable]">
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,236px),1fr))] gap-1.5">
          <li
            v-for="t in tiles"
            :key="t.key"
            :draggable="!browsing"
            class="flex h-[68px] items-center overflow-hidden rounded-xl border border-border bg-surface has-[[data-add]:hover]:border-border-strong has-[[aria-current=page]]:border-accent"
            :data-tile="t.key"
            @dragstart="lift(t, $event)"
            @dragend="desk.dragged = null"
          >
            <button
              type="button"
              class="flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-xl pl-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              :aria-label="`${browsing ? 'Ouvrir' : desk.replacing ? 'Prendre' : 'Ajouter'} : ${t.name}`"
              :aria-current="browsing && route.params.slug === t.key ? 'page' : undefined"
              data-add
              @click="choose(t)"
            >
              <span
                class="size-14 shrink-0 overflow-hidden rounded-lg"
                :class="t.image && 'bg-plate-paper'"
              >
                <img
                  v-if="t.image"
                  :src="t.image"
                  alt=""
                  loading="lazy"
                  draggable="false"
                  class="size-full object-contain p-0.5"
                />
              </span>
              <span class="min-w-0 flex-1 text-sm leading-[18px]">
                <span class="line-clamp-2 font-semibold" :title="t.name">{{ t.name }}</span>
                <span
                  class="block truncate text-[13px]"
                  :class="t.missing ? 'text-state-caution' : 'text-muted-foreground'"
                  :title="t.missing ? `Il manque : ${t.missing}` : undefined"
                  >{{ t.missing ? `Il manque : ${t.missing}` : t.sort }}</span
                >
              </span>
              <component
                :is="browsing ? PencilLine : desk.replacing ? ArrowLeftRight : Plus"
                class="size-5 shrink-0"
                :class="browsing && 'mr-3'"
                aria-hidden="true"
              />
            </button>
            <button
              v-if="!browsing"
              type="button"
              class="hover-tint mx-1 grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground"
              :class="!t.exercise && 'invisible'"
              :aria-label="`Fiche : ${t.name}`"
              title="Voir la fiche"
              data-help
              @click="t.exercise && (desk.sheet = t.exercise.slug)"
            >
              <Info class="size-5" aria-hidden="true" />
            </button>
          </li>
          <li v-if="!testsOn && !target && (browsing || desk.slug)">
            <RouterLink
              :to="
                browsing || !desk.slug
                  ? { name: 'studio-exercise-new' }
                  : { ...exerciseRoute(desk.slug, '_nouveau'), query: { titre: desk.form?.title } }
              "
              class="hover-tint flex h-[68px] items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong px-3 text-sm font-semibold"
              data-testid="new-exercise"
              ><Plus class="size-5" aria-hidden="true" /> Nouvel exercice</RouterLink
            >
          </li>
        </ul>
        <p v-if="tiles.length === 0" class="py-4 text-sm text-muted-foreground">
          {{ testsOn ? "Aucun test." : "Aucun exercice trouvé." }}
        </p>
        <p v-if="hidden > 0" class="py-4 text-sm text-muted-foreground" data-testid="hidden-count">
          {{ hidden }} exercice{{ hidden > 1 ? "s" : "" }} caché{{ hidden > 1 ? "s" : "" }} : le
          matériel manque.
        </p>
        <template v-if="invalid.length && store.state">
          <h3 class="pt-4 pb-2 font-semibold">Notes illisibles</h3>
          <InvalidNote v-for="n in invalid" :key="n.path" :note="n" :root="store.state.root" />
        </template>
      </div>
    </div>
  </div>
</template>
