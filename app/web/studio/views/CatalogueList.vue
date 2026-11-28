<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { Button } from "@/components/ui/button";
import { EXERCISE_TYPES } from "../../../domain/schema";
import { exercisePath, TYPE_LABELS } from "../catalogue";
import InvalidNote from "../components/InvalidNote.vue";
import { useStudioStore } from "../store";
import { stripAccents } from "../text";

const store = useStudioStore();

const query = ref("");
const type = ref("");
const zone = ref("");
const scope = ref<"" | "public" | "private">("");

const exercises = computed(() =>
  [...(store.state?.studio.exercises ?? [])].sort((a, b) => a.name.localeCompare(b.name, "fr")),
);
const zones = computed(() =>
  [...new Set(exercises.value.flatMap((e) => e.zones))].sort((a, b) => a.localeCompare(b, "fr")),
);

const normalize = (s: string) => stripAccents(s).toLowerCase();

const shown = computed(() => {
  const q = normalize(query.value.trim());
  return exercises.value.filter(
    (e) =>
      (q === "" || normalize([e.name, e.slug, ...e.zones].join(" ")).includes(q)) &&
      (type.value === "" || e.type === type.value) &&
      (zone.value === "" || e.zones.includes(zone.value)) &&
      (scope.value === "" || e.private === (scope.value === "private")),
  );
});

const invalid = computed(() =>
  (store.state?.invalid ?? []).filter(
    (i) => i.path.startsWith("catalogue/") || i.path.startsWith("data/catalogue/"),
  ),
);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Erreurs de `checkStudio` qui nomment la note : chemin entier, borné (début ou espace avant ;
 * espace, `:`, `,` ou fin après). `catalogue/abc.md` ne compte pas pour `catalogue/ab.md`, ni
 * `data/catalogue/ab.md` pour `catalogue/ab.md` ; « en double : A et B » compte pour A et B.
 */
const errorCount = (path: string) => {
  const re = new RegExp(`(?:^|\\s)${escapeRe(path)}(?=[\\s:,]|$)`);
  return store.state?.errors.filter((e) => re.test(e)).length ?? 0;
};
</script>

<template>
  <section class="flex flex-col gap-4">
    <div class="flex items-center justify-between">
      <h1 class="text-xl font-semibold">Catalogue</h1>
      <Button as-child>
        <RouterLink to="/studio/catalogue/_nouveau">Nouvel exercice</RouterLink>
      </Button>
    </div>

    <div class="flex flex-wrap gap-3">
      <input
        v-model="query"
        type="search"
        aria-label="Rechercher"
        placeholder="Rechercher (nom, slug, zone)"
        class="min-w-64 flex-1 rounded-md border border-border bg-background px-2 py-1"
      />
      <select
        v-model="type"
        aria-label="Type"
        class="rounded-md border border-border bg-background px-2 py-1"
      >
        <option value="">Tous les types</option>
        <option v-for="t in EXERCISE_TYPES" :key="t" :value="t">{{ TYPE_LABELS[t] }}</option>
      </select>
      <select
        v-model="zone"
        aria-label="Zone"
        class="rounded-md border border-border bg-background px-2 py-1"
      >
        <option value="">Toutes les zones</option>
        <option v-for="z in zones" :key="z" :value="z">{{ z }}</option>
      </select>
      <select
        v-model="scope"
        aria-label="Visibilité"
        class="rounded-md border border-border bg-background px-2 py-1"
      >
        <option value="">Public et privé</option>
        <option value="public">Public</option>
        <option value="private">Privé</option>
      </select>
    </div>

    <p v-if="!store.state" class="text-sm text-muted-foreground">Chargement…</p>
    <p v-else-if="shown.length === 0" class="text-sm text-muted-foreground">Aucun exercice.</p>
    <ul class="flex flex-col divide-y divide-border" data-testid="exercises">
      <li v-for="e in shown" :key="e.slug">
        <RouterLink :to="`/studio/catalogue/${e.slug}`" class="flex items-center gap-3 py-2">
          <img
            :src="store.imageUrl(e, e.postures[0].image)"
            :alt="e.postures[0].label"
            class="size-12 shrink-0 rounded-md bg-surface object-contain"
          />
          <span class="flex-1">
            <span class="font-medium">{{ e.name }}</span>
            <span class="block text-sm text-muted-foreground">
              {{ TYPE_LABELS[e.type]
              }}<template v-if="e.zones.length"> · {{ e.zones.join(", ") }}</template>
            </span>
          </span>
          <span class="text-sm text-muted-foreground">{{ e.private ? "privé" : "public" }}</span>
          <span
            v-if="errorCount(exercisePath(e.slug, e.private))"
            class="rounded-md border border-destructive px-2 text-sm text-destructive"
          >
            {{ errorCount(exercisePath(e.slug, e.private)) }} erreur(s)
          </span>
        </RouterLink>
      </li>
    </ul>

    <template v-if="invalid.length && store.state">
      <h2 class="font-semibold">Notes invalides</h2>
      <InvalidNote v-for="n in invalid" :key="n.path" :note="n" :root="store.state.root" />
    </template>
  </section>
</template>
