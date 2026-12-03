<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { Button } from "@/components/ui/button";
import InvalidNote from "../components/InvalidNote.vue";
import StudioPage from "../components/StudioPage.vue";
import {
  activeCount,
  anchorSlug,
  conseilPath,
  groupConseils,
  maxShown,
  maxShownWord,
} from "../conseils";
import { useStudioStore } from "../store";
import { errorsFor } from "../text";

const store = useStudioStore();

const groups = computed(() =>
  store.state ? groupConseils(store.state.studio.conseils, store.state.studio) : [],
);
const invalid = computed(() =>
  (store.state?.invalid ?? []).filter((i) => i.path.startsWith("data/conseils/")),
);
const errors = (slug: string) => errorsFor(store.state?.errors ?? [], conseilPath(slug));
const newQuery = (g: (typeof groups.value)[number]) =>
  "exercice" in g.anchor ? { exercice: anchorSlug(g.anchor) } : { seance: anchorSlug(g.anchor) };
</script>

<template>
  <StudioPage title="Conseils" summary="Une ligne, posée sur un exercice ou une séance.">
    <template #head>
      <Button as-child>
        <RouterLink to="/studio/conseils/_nouveau">Nouveau conseil</RouterLink>
      </Button>
    </template>

    <div
      v-if="store.state?.warnings.length"
      role="alert"
      class="border border-destructive p-3"
      data-testid="warnings"
    >
      <ul class="list-disc pl-5 text-sm">
        <li v-for="w in store.state.warnings" :key="w">{{ w }}</li>
      </ul>
    </div>

    <p v-if="!store.state" class="text-sm text-muted-foreground">Chargement…</p>
    <p v-else-if="groups.length === 0" class="text-sm text-muted-foreground">Aucun conseil.</p>

    <section
      v-for="g in groups"
      :key="JSON.stringify(g.anchor)"
      class="flex flex-col gap-1"
      data-testid="group"
    >
      <div class="flex items-baseline gap-2">
        <h2 class="font-semibold">{{ g.label }}</h2>
        <span class="text-sm text-muted-foreground">
          {{ "exercice" in g.anchor ? "exercice" : "séance" }}
        </span>
        <RouterLink
          :to="{ name: 'studio-conseil-new', query: newQuery(g) }"
          class="text-sm underline underline-offset-4"
        >
          Ajouter
        </RouterLink>
      </div>
      <p
        v-if="activeCount(g) > maxShown(g.anchor)"
        class="text-sm text-destructive"
        data-testid="overflow"
      >
        plus de {{ maxShownWord(g.anchor) }} conseils : seuls
        {{ maxShownWord(g.anchor) }} s'affichent au téléphone
      </p>
      <ul class="flex flex-col divide-y divide-border">
        <li v-for="c in g.items" :key="c.slug">
          <RouterLink :to="`/studio/conseils/${c.slug}`" class="flex items-center gap-3 py-2">
            <span class="flex-1" :class="{ 'text-muted-foreground line-through': !c.active }">
              {{ c.text }}
              <span class="block text-sm text-muted-foreground">
                {{ c.source }} · {{ c.date }}{{ c.active ? "" : " · inactif" }}
              </span>
            </span>
            <span
              v-if="errors(c.slug).length"
              class="rounded-md border border-destructive px-2 text-sm text-destructive"
            >
              {{ errors(c.slug).length }} erreur(s)
            </span>
          </RouterLink>
        </li>
      </ul>
    </section>

    <template v-if="invalid.length && store.state">
      <h2 class="font-semibold">Notes invalides</h2>
      <InvalidNote v-for="n in invalid" :key="n.path" :note="n" :root="store.state.root" />
    </template>
  </StudioPage>
</template>
