<script setup lang="ts">
import { computed } from "vue";
import { ChevronRight } from "@lucide/vue";
import { dayMonth } from "../../domain/home";
import type { Level } from "../../domain/depart";
import { imageOf, isOldMeasure, type RepereView } from "../../domain/reperes";
import ExoThumb from "./ExoThumb.vue";

/** Une ligne de Mes tests : vignette, nom, dernier résultat et sa date ; toucher ouvre la fiche. */
const props = defineProps<{ view: RepereView; level?: Level }>();

/** Image du dernier résultat, sinon la première du test ; rien si le test n'en a pas. */
/** « Niveau » seulement s'il dit autre chose que la ligne du dernier résultat. */
const showLevel = computed(
  () => !!props.level && (props.level.declared || props.level.text !== props.view.last?.text),
);

const image = computed(() => {
  const { repere, last } = props.view;
  const own = last && !isOldMeasure(repere, last) ? imageOf(repere, last.value) : null;
  return own ?? repere.images?.find((i) => i) ?? undefined;
});
</script>

<template>
  <RouterLink
    :to="{ name: 'test', params: { slug: view.repere.slug } }"
    :data-testid="`test-${view.repere.slug}`"
    class="hover-tint flex min-h-14 items-center gap-3 rounded-2xl py-2"
  >
    <ExoThumb v-if="image" :image="image" small />
    <div class="min-w-0 flex-1">
      <p class="text-lg leading-tight font-semibold">{{ view.repere.label }}</p>
      <p data-testid="test-last" class="text-sm text-muted-foreground">
        <template v-if="view.last"
          >{{ view.last.text }} · {{ dayMonth(view.last.date)
          }}<template v-if="isOldMeasure(view.repere, view.last)">
            (ancienne mesure)</template
          ></template
        >
        <template v-else>Pas encore fait</template>
      </p>
      <p v-if="level && showLevel" data-testid="test-level" class="text-sm">
        Niveau : {{ level.text
        }}<template v-if="level.declared">
          ·
          <span data-testid="test-declared" class="text-muted-foreground">déclaré</span></template
        >
      </p>
    </div>
    <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
  </RouterLink>
</template>
