<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { Button } from "@/components/ui/button";
import InvalidNote from "../components/InvalidNote.vue";
import StudioPage from "../components/StudioPage.vue";
import { referencePath, repereGroups, repereMeta } from "../repere";
import { useStudioStore } from "../store";
import { errorsFor } from "../text";

const store = useStudioStore();

const groups = computed(() => repereGroups(store.state?.studio.reperes ?? []));
const invalid = computed(() =>
  (store.state?.invalid ?? []).filter((i) => i.path.startsWith("data/reperes/")),
);
const errors = (slug: string) => errorsFor(store.state?.errors ?? [], referencePath(slug));
</script>

<template>
  <StudioPage title="Tests" summary="De petits tests, chacun avec ses paliers.">
    <template #head>
      <Button as-child size="lg" variant="outline">
        <RouterLink to="/studio/tests/_nouveau">Nouveau test</RouterLink>
      </Button>
    </template>

    <p v-if="!store.state" class="text-sm text-muted-foreground">Chargement…</p>
    <p v-else-if="groups.length === 0" class="text-sm text-muted-foreground">Aucun test.</p>

    <section v-for="g in groups" :key="g.title" class="flex flex-col gap-1" data-testid="group">
      <h2 class="font-semibold">{{ g.title }}</h2>
      <ul class="flex flex-col divide-y divide-border">
        <li v-for="r in g.items" :key="r.slug">
          <RouterLink :to="`/studio/tests/${r.slug}`" class="flex items-center gap-3 py-2">
            <span class="flex-1">
              {{ r.question ?? r.label }}
              <span class="block text-sm text-muted-foreground">
                {{ repereMeta(r).join(" · ") }}
              </span>
            </span>
            <span
              v-if="errors(r.slug).length"
              class="rounded-md border border-destructive px-2 text-sm text-destructive"
            >
              {{ errors(r.slug).length }} erreur(s)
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
