<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { Button } from "@/components/ui/button";
import InvalidNote from "../components/InvalidNote.vue";
import { LIBRARY_GROUPS, libraryGroup, programmesUsing, seancePath, stepCount } from "../seance";
import { useStudioStore } from "../store";
import { errorsFor } from "../text";

const store = useStudioStore();

const seances = computed(() =>
  [...(store.state?.studio.seances ?? [])]
    .sort((a, b) => a.title.localeCompare(b.title, "fr"))
    .map((s) => {
      const usedIn = programmesUsing(store.state!.studio, s.slug);
      return {
        ...s,
        steps: stepCount(s),
        usedIn,
        group: libraryGroup(s, usedIn),
        errors: errorsFor(store.state!.errors, seancePath(s.slug)).length,
      };
    }),
);

/** Bibliothèque : légères, dans un programme, hors programme ; un groupe vide n'apparaît pas. */
const groups = computed(() =>
  LIBRARY_GROUPS.map((g) => ({
    ...g,
    items: seances.value.filter((s) => s.group === g.key),
  })).filter((g) => g.items.length > 0),
);

const invalid = computed(() =>
  (store.state?.invalid ?? []).filter((i) => i.path.startsWith("data/seances/")),
);
</script>

<template>
  <section class="flex flex-col gap-4">
    <div class="flex items-center justify-between">
      <h1 class="text-xl font-semibold">Séances</h1>
      <Button as-child>
        <RouterLink to="/studio/seances/_nouvelle">Nouvelle séance</RouterLink>
      </Button>
    </div>

    <p v-if="!store.state" class="text-sm text-muted-foreground">Chargement…</p>
    <p v-else-if="seances.length === 0" class="text-sm text-muted-foreground">Aucune séance.</p>
    <section
      v-for="g in groups"
      :key="g.key"
      class="flex flex-col gap-1"
      :data-group="g.key"
      :aria-labelledby="`sl-${g.key}`"
    >
      <h2 :id="`sl-${g.key}`" class="font-semibold">
        {{ g.title }} <span class="text-sm font-normal text-muted-foreground">· {{ g.hint }}</span>
      </h2>
      <ul class="flex flex-col divide-y divide-border" data-testid="seances">
        <li v-for="s in g.items" :key="s.slug">
          <RouterLink :to="`/studio/seances/${s.slug}`" class="flex items-center gap-3 py-2">
            <span class="flex-1">
              <span class="font-medium">{{ s.title }}</span>
              <span v-if="s.quick" class="ml-2 text-sm text-muted-foreground">accès rapide</span>
              <span v-if="s.light && s.usedIn.length" class="ml-2 text-sm text-muted-foreground">
                aussi dans un programme
              </span>
              <span class="block text-sm text-muted-foreground">
                {{ s.steps }} étape(s) ·
                {{ s.usedIn.length ? `programmes : ${s.usedIn.join(", ")}` : "aucun programme" }}
              </span>
            </span>
            <span
              v-if="s.errors"
              class="rounded-md border border-destructive px-2 text-sm text-destructive"
            >
              {{ s.errors }} erreur(s)
            </span>
          </RouterLink>
        </li>
      </ul>
    </section>

    <template v-if="invalid.length && store.state">
      <h2 class="font-semibold">Notes invalides</h2>
      <InvalidNote v-for="n in invalid" :key="n.path" :note="n" :root="store.state.root" />
    </template>
  </section>
</template>
