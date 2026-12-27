<script setup lang="ts">
import { computed, toRaw } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { useMoi } from "../../moi";
import { studioImageUrl, useStudioStore } from "../../store";

/** Colonne de droite des objectifs, tests et consignes : tests d'un objectif, exercice visé, aperçu. */
const store = useStudioStore();
const moi = useMoi();
const route = useRoute();

const inGoals = computed(() => route.name === "studio-objectifs-edit");
const studio = computed(() => (store.state ? toRaw(store.state).studio : null));

const touched = computed(() => moi.objectifs?.rows.find((r) => r.key === moi.touched) ?? null);
const following = computed(() => moi.followers(touched.value?.id ?? null));

const target = computed(() => {
  if (route.name !== "studio-conseil") return null;
  const c = studio.value?.conseils.find((x) => x.slug === route.params.slug);
  if (!c || !("exercice" in c.anchor)) return null;
  const slug = c.anchor.exercice;
  return studio.value?.exercises.find((e) => e.slug === slug) ?? null;
});

const why = computed(() => {
  if (route.name === "studio-tests") return "Choisis un test pour le modifier.";
  if (route.name === "studio-conseils")
    return "Une consigne s'affiche au téléphone, sous l'exercice ou la séance qu'elle vise.";
  return null;
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <h2 class="flex h-12 shrink-0 items-center px-4 pr-9 font-semibold">
      {{ inGoals ? "Tests qui le suivent" : target ? "Exercice visé" : "Aperçu" }}
    </h2>
    <div
      class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-10 [scrollbar-gutter:stable]"
      data-testid="moi-aside"
    >
      <p v-if="why" class="text-sm text-muted-foreground">{{ why }}</p>

      <template v-if="inGoals">
        <p v-if="!touched" class="text-sm text-muted-foreground">
          Touche un objectif pour voir les tests qui le suivent.
        </p>
        <p v-else-if="following.length === 0" class="text-sm text-muted-foreground">
          Aucun test ne suit cet objectif.
        </p>
        <ul v-else data-testid="followers">
          <li v-for="r in following" :key="r.slug">
            <RouterLink
              :to="{ name: 'studio-test', params: { slug: r.slug } }"
              class="inline-flex min-h-9 items-center underline underline-offset-4"
              >{{ r.label }}</RouterLink
            >
          </li>
        </ul>
      </template>

      <RouterLink
        v-if="target"
        :to="{ name: 'studio-exercise', params: { slug: target.slug } }"
        class="hover-tint flex items-center gap-3 rounded-xl border border-border p-2 font-semibold"
        data-testid="target"
      >
        <span class="size-16 shrink-0 rounded-lg bg-plate-paper p-1">
          <img
            v-if="target.postures[0]"
            :src="studioImageUrl(target, target.postures[0].image)"
            alt=""
            class="size-full object-contain"
          />
        </span>
        {{ target.name }}
      </RouterLink>
      <!-- Aperçu d'un test ou d'une consigne, posé par l'éditeur du centre. -->
      <div id="studio-aside" class="-mx-4" />
    </div>
  </div>
</template>
