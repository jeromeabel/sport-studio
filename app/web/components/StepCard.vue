<script setup lang="ts">
import { computed } from "vue";
import { TriangleAlert } from "@lucide/vue";
import { formatKit } from "../../domain/kit";
import { repereImage, stepName, type PlanStep } from "../../domain/player";
import { Button } from "@/components/ui/button";
import DoseText from "./DoseText.vue";
import ExoThumb from "./ExoThumb.vue";

/** `postureUrl` : URL déjà résolue (aperçu du studio) ; sans elle, la posture est lue en IndexedDB.
 * `reserveImage` : quand l'exercice n'a pas d'image, un carré avec l'icône du type tient la place
 * de la vignette (rangées alignées, jamais de retrait vide). */
const props = defineProps<{
  item: PlanStep;
  adjustable?: boolean;
  postureUrl?: string;
  reserveImage?: boolean;
}>();
const emit = defineEmits<{ adjust: [] }>();

const posture = computed(() => props.item.exo?.postures[0]);
const testImage = computed(() => repereImage(props.item.repere));
const kit = computed(() =>
  props.item.exo ? formatKit(props.item.exo.equipment, props.item.exo.place) : "",
);
</script>

<template>
  <li class="flex min-h-16 items-start gap-3 py-3" data-testid="step">
    <ExoThumb
      v-if="posture || testImage || postureUrl || reserveImage"
      :image="posture?.image ?? testImage"
      :url="postureUrl"
      :alt="posture?.label"
      :type="item.exo?.type"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <p class="text-lg font-medium">
        <RouterLink
          v-if="item.repere"
          :to="{ name: 'test', params: { slug: item.repere.slug } }"
          class="underline-offset-4 hover:underline"
          data-testid="step-test"
        >
          {{ stepName(item) }}
        </RouterLink>
        <template v-else>{{ stepName(item) }}</template>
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
    <Button
      v-if="adjustable && !item.caution && item.dose"
      variant="outline"
      class="h-12 min-h-12 shrink-0 px-4 text-base font-semibold"
      :aria-label="`Ajuster : ${item.step.label}`"
      data-testid="adjust"
      @click="emit('adjust')"
    >
      Ajuster
    </Button>
  </li>
</template>
