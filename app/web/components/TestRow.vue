<script setup lang="ts">
import { computed } from "vue";
import { ChevronRight } from "@lucide/vue";
import { dayMonth } from "../../domain/home";
import type { Level } from "../../domain/depart";
import type { SeanceType } from "../../domain/schema";
import {
  imageOf,
  isOldMeasure,
  reperePart,
  type ReperePart,
  type RepereView,
} from "../../domain/reperes";
import ExoThumb from "./ExoThumb.vue";

/**
 * Une carte de Mes tests (lot 20) : image, nom, dernier résultat, barre des niveaux ; toucher ouvre
 * la fiche. La barre ne montre que les niveaux atteints : un déclaré ne l'est pas.
 */
const props = defineProps<{ view: RepereView; level?: Level }>();

/** « Niveau » seulement s'il dit autre chose que la ligne du dernier résultat. */
const showLevel = computed(() => !!props.level && props.level.text !== props.view.last?.text);

/** Sans image, la place est gardée avec l'icône de la partie : les textes restent alignés. */
const PART_TYPE: Partial<Record<ReperePart, SeanceType>> = {
  force: "renfo",
  geste: "mobilite",
  souplesse: "souplesse",
};
const type = computed(() => PART_TYPE[reperePart(props.view.repere)]);

/** Image du dernier résultat, sinon la première du test ; rien si le test n'en a pas. */
const image = computed(() => {
  const { repere, last } = props.view;
  const own = last && !isOldMeasure(repere, last) ? imageOf(repere, last.value) : null;
  return own ?? repere.images?.find((i) => i) ?? undefined;
});

const levelCount = computed(() =>
  props.view.repere.kind === "palier" ? props.view.repere.paliers.length : 0,
);
</script>

<template>
  <RouterLink
    :to="{ name: 'test', params: { slug: view.repere.slug } }"
    :data-testid="`test-${view.repere.slug}`"
    class="hover-tint flex min-h-20 items-center gap-3 rounded-2xl bg-surface p-3"
  >
    <ExoThumb :image="image" :type="type" />
    <div class="min-w-0 flex-1">
      <p class="text-lg leading-tight font-semibold">{{ view.repere.label }}</p>
      <p data-testid="test-last" class="text-sm text-muted-foreground">
        <template v-if="view.last"
          >{{ view.last.text }} · {{ dayMonth(view.last.date)
          }}<template v-if="isOldMeasure(view.repere, view.last)"> (ancienne mesure)</template
          ><template v-if="level?.declared && !showLevel">
            · <span data-testid="test-declared">déclaré</span></template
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
      <div
        v-if="levelCount"
        role="img"
        :aria-label="`Niveau ${view.reached} sur ${levelCount}`"
        data-testid="test-levels"
        class="mt-2 flex gap-1"
      >
        <span
          v-for="i in levelCount"
          :key="i"
          :data-reached="i <= view.reached"
          class="h-1.5 flex-1 rounded-full"
          :class="i <= view.reached ? 'bg-foreground' : 'bg-foreground/20'"
        />
      </div>
    </div>
    <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
  </RouterLink>
</template>
