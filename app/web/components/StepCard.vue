<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronRight, TriangleAlert } from "@lucide/vue";
import { formatKit } from "../../domain/kit";
import { repereImage, stepName, type PlanStep } from "../../domain/player";
import { Button } from "@/components/ui/button";
import DoseText from "./DoseText.vue";
import ExoThumb from "./ExoThumb.vue";

/** `postureUrl` : URL déjà résolue (aperçu du studio) ; sans elle, la posture est lue en IndexedDB.
 * `reserveImage` : quand l'exercice n'a pas d'image, un carré avec l'icône du type tient la place
 * de la vignette (rangées alignées, jamais de retrait vide).
 * `to` : fiche de l'exercice ; toute la rangée y mène, « Ajuster » garde son propre toucher. */
const props = defineProps<{
  item: PlanStep;
  adjustable?: boolean;
  postureUrl?: string;
  reserveImage?: boolean;
  to?: RouteLocationRaw;
}>();
const emit = defineEmits<{ adjust: [] }>();

const posture = computed(() => props.item.exo?.postures[0]);
const testImage = computed(() => repereImage(props.item.repere));
const link = computed<RouteLocationRaw | undefined>(() =>
  props.item.repere ? { name: "test", params: { slug: props.item.repere.slug } } : props.to,
);
const kit = computed(() =>
  props.item.exo ? formatKit(props.item.exo.equipment, props.item.exo.place) : "",
);
</script>

<template>
  <li class="relative flex min-h-16 items-start gap-3 py-3" data-testid="step">
    <!-- Carte plus haute que l'image : l'image garde sa taille et se centre à la verticale (B9). -->
    <div
      v-if="posture || testImage || postureUrl || reserveImage"
      class="shrink-0 self-center"
      data-testid="step-thumb"
    >
      <ExoThumb
        :image="posture?.image ?? testImage"
        :url="postureUrl"
        :alt="posture?.label"
        :type="item.exo?.type"
      />
    </div>
    <!-- Le lien (fiche du test ou de l'exercice) couvre toute la rangée, image comprise. -->
    <component
      :is="link ? RouterLink : 'div'"
      :to="link"
      class="flex min-w-0 flex-1 items-center gap-2"
      :class="{ '-my-3 min-h-12 self-stretch py-3 after:absolute after:inset-0': link }"
      :data-testid="item.repere ? 'step-test' : link ? 'step-open' : undefined"
    >
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <p class="text-lg font-medium" :class="{ 'underline-offset-4': item.repere }">
          {{ stepName(item) }}
        </p>
        <p v-if="item.repere" class="text-muted-foreground">Test</p>
        <p v-else class="text-muted-foreground first-letter:uppercase">
          <DoseText
            :detail="item.step.detail"
            :dose="item.dose"
            :base="item.step.dose"
            :adjusted="item.adjusted"
          />
        </p>
        <p
          v-if="kit"
          class="text-sm text-muted-foreground first-letter:uppercase"
          data-testid="step-kit"
        >
          {{ kit }}
        </p>
        <p
          v-if="item.caution"
          class="flex items-center gap-2 text-sm font-medium text-state-caution"
          data-testid="caution"
        >
          <TriangleAlert class="size-4 shrink-0" aria-hidden="true" />
          <span>Passer à la moindre douleur</span>
        </p>
      </div>
      <ChevronRight v-if="link" class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </component>
    <Button
      v-if="adjustable && !item.caution && item.dose"
      variant="outline"
      class="relative z-10 h-12 min-h-12 shrink-0 px-4 text-base font-semibold"
      :aria-label="`Ajuster : ${item.step.label}`"
      data-testid="adjust"
      @click="emit('adjust')"
    >
      Ajuster
    </Button>
  </li>
</template>
