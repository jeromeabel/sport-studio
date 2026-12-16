<script setup lang="ts">
import { computed, ref, toRaw } from "vue";
import { RouterLink, RouterView } from "vue-router";
import { ImageOff, Plus } from "@lucide/vue";
import { EXERCISE_TYPES } from "../../../domain/schema";
import { exercisePath, TYPE_LABELS } from "../catalogue";
import { filterExercises, missingImage } from "../exercise";
import InvalidNote from "../components/InvalidNote.vue";
import { useStudioStore } from "../store";
import { errorsFor } from "../text";
import { newExercises } from "../usage";

/** Exercices : liste à gauche (recherche, filtres), fiche ouverte à droite (route enfant). */
const store = useStudioStore();

const query = ref("");
const type = ref("");
const zone = ref("");
const share = ref<"" | "public" | "private">("");

const exercises = computed(() =>
  [...(store.state?.studio.exercises ?? [])].sort((a, b) => a.name.localeCompare(b.name, "fr")),
);
const zones = computed(() =>
  [...new Set(exercises.value.flatMap((e) => e.zones))].sort((a, b) => a.localeCompare(b, "fr")),
);
const shown = computed(() =>
  filterExercises(exercises.value, {
    text: query.value,
    type: type.value,
    zone: zone.value,
    ...(share.value ? { share: share.value } : {}),
  }),
);
const count = computed(() =>
  shown.value.length === 0
    ? "Aucun exercice"
    : `${shown.value.length} exercice${shown.value.length > 1 ? "s" : ""}`,
);

const fresh = computed(
  () =>
    new Set(
      store.state
        ? newExercises(toRaw(store.state).studio, store.state.propositions).map((n) => n.slug)
        : [],
    ),
);
const errors = computed(() => store.state?.errors ?? []);
/** Sans posture du tout (`postures: []`, permis) ou image introuvable. */
const noImage = (e: { slug: string; private: boolean; postures: unknown[] }) =>
  e.postures.length === 0 || missingImage(errors.value, e);
const errorCount = (e: { slug: string; private: boolean }) =>
  errorsFor(errors.value, exercisePath(e.slug, e.private)).length;

const invalid = computed(() =>
  (store.state?.invalid ?? []).filter(
    (i) => i.path.startsWith("catalogue/") || i.path.startsWith("data/catalogue/"),
  ),
);

const field = "h-9 rounded-md border border-border bg-background px-2 text-sm";
const mark = "rounded-sm border border-current px-1.5 text-xs font-semibold";
</script>

<template>
  <div class="grid grid-cols-[20rem_minmax(0,1fr)] items-start">
    <nav
      aria-label="Exercices"
      class="sticky top-14 flex h-[calc(100dvh-3.5rem)] flex-col gap-3 overflow-auto border-r border-border p-4"
    >
      <input
        v-model="query"
        type="search"
        aria-label="Chercher un exercice"
        placeholder="Chercher un exercice"
        :class="[field, 'w-full']"
      />
      <div class="flex flex-wrap gap-2">
        <select v-model="type" aria-label="Type" :class="field">
          <option value="">Type</option>
          <option v-for="t in EXERCISE_TYPES" :key="t" :value="t">{{ TYPE_LABELS[t] }}</option>
        </select>
        <select v-model="zone" aria-label="Zone" :class="field">
          <option value="">Zone</option>
          <option v-for="z in zones" :key="z" :value="z">{{ z }}</option>
        </select>
        <select v-model="share" aria-label="Public / privé" :class="field">
          <option value="">Public / privé</option>
          <option value="public">Public</option>
          <option value="private">Privé</option>
        </select>
      </div>

      <p class="text-sm text-muted-foreground">
        {{ store.state ? count : "Chargement…" }}
      </p>
      <ul class="flex flex-col gap-0.5" data-testid="exercises">
        <li v-for="e in shown" :key="e.slug">
          <RouterLink
            :to="`/studio/exercices/${e.slug}`"
            class="flex items-center gap-3 rounded-md p-2 hover:bg-surface-2 aria-[current=page]:bg-select aria-[current=page]:text-select-foreground"
          >
            <span
              class="flex size-11 shrink-0 items-center justify-center rounded-md bg-surface text-muted-foreground"
            >
              <ImageOff v-if="noImage(e)" class="size-5" aria-hidden="true" />
              <img
                v-else
                :src="store.imageUrl(e, e.postures[0].image)"
                alt=""
                class="size-11 object-contain"
              />
            </span>
            <span class="flex min-w-0 flex-col gap-0.5">
              <span data-testid="name" class="truncate font-semibold">{{ e.name }}</span>
              <span class="text-sm opacity-80">
                {{
                  [TYPE_LABELS[e.type], e.zones.join(", "), e.private ? "privé" : ""]
                    .filter(Boolean)
                    .join(" · ")
                }}
              </span>
              <span
                v-if="fresh.has(e.slug) || noImage(e) || errorCount(e)"
                class="flex flex-wrap gap-1"
              >
                <span v-if="fresh.has(e.slug)" :class="mark">Nouveau</span>
                <span v-if="noImage(e)" :class="mark">Sans image</span>
                <span v-if="errorCount(e)" :class="mark">{{ errorCount(e) }} erreur(s)</span>
              </span>
            </span>
          </RouterLink>
        </li>
      </ul>
      <RouterLink
        to="/studio/exercices/_nouveau"
        class="inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-2 text-sm font-semibold underline-offset-4 hover:underline"
      >
        <Plus class="size-4" aria-hidden="true" />Nouvel exercice
      </RouterLink>

      <template v-if="invalid.length && store.state">
        <h2 class="font-semibold">Notes invalides</h2>
        <InvalidNote v-for="n in invalid" :key="n.path" :note="n" :root="store.state.root" />
      </template>
    </nav>

    <RouterView v-slot="{ Component }">
      <component :is="Component" v-if="Component" :key="$route.fullPath" />
      <p v-else class="p-6 text-muted-foreground">Choisir un exercice dans la liste.</p>
    </RouterView>
  </div>
</template>
