<script setup lang="ts">
import { computed } from "vue";
import { TriangleAlert } from "@lucide/vue";
import { formatKit } from "../../domain/kit";
import type { PlanStep } from "../../domain/player";
import { Button } from "@/components/ui/button";
import DoseText from "./DoseText.vue";
import { usePostureUrl } from "../composables/usePostureUrl";
import { appDeps } from "../stores/app";

/** `postureUrl` : URL déjà résolue (aperçu du studio) ; sans elle, la posture est lue en IndexedDB.
 * `reserveImage` : garde la place de la vignette quand l'exercice n'a pas d'image (rangées alignées). */
const props = defineProps<{
  item: PlanStep;
  adjustable?: boolean;
  postureUrl?: string;
  reserveImage?: boolean;
}>();
const emit = defineEmits<{ adjust: [] }>();

const posture = computed(() => props.item.exo?.postures[0]);
const stored = usePostureUrl(appDeps.db, () =>
  props.postureUrl === undefined ? posture.value?.image : undefined,
);
const url = computed(() => props.postureUrl ?? stored.value);
const kit = computed(() =>
  props.item.exo ? formatKit(props.item.exo.equipment, props.item.exo.place) : "",
);
</script>

<template>
  <li class="flex min-h-16 items-start gap-3 py-3" data-testid="step">
    <img
      v-if="url"
      :src="url"
      :alt="posture?.label ?? ''"
      class="size-16 shrink-0 rounded-md bg-surface object-contain"
    />
    <div v-else-if="reserveImage" class="size-16 shrink-0" data-testid="posture-slot" />
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <p class="text-lg font-medium">{{ item.step.label }}</p>
      <p class="text-muted-foreground">
        <DoseText
          :detail="item.step.detail"
          :dose="item.dose"
          :base="item.step.dose"
          :adjusted="item.adjusted"
        />
      </p>
      <p v-if="kit" class="text-sm text-muted-foreground" data-testid="step-kit">{{ kit }}</p>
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
      class="h-12 min-h-12 shrink-0 px-4 text-base"
      :aria-label="`Ajuster : ${item.step.label}`"
      data-testid="adjust"
      @click="emit('adjust')"
    >
      Ajuster
    </Button>
  </li>
</template>
