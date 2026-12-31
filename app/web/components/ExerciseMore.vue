<script setup lang="ts">
import { computed } from "vue";
import { ChevronDown } from "@lucide/vue";
import type { BundleExercise } from "../../domain/bundle";
import { JOINT_LABELS } from "../../domain/body";
import { formatKit } from "../../domain/kit";
import type { MuscleRoles } from "../lib/body-map";
import BodyMap from "./BodyMap.vue";
import RefLinks from "./RefLinks.vue";

/** Bas de la fiche d'exercice, replié : muscles, articulations, matériel, références. */
const props = defineProps<{ exo: BundleExercise }>();

const roles = computed((): MuscleRoles => {
  const m = props.exo.muscles;
  return Object.fromEntries([
    ...(m?.aide ?? []).map((x) => [x, "aide"]),
    ...(m?.principal ?? []).map((x) => [x, "principal"]),
  ]);
});
const hasMuscles = computed(() => Object.keys(roles.value).length > 0);
const joints = computed(() => (props.exo.joints ?? []).map((j) => JOINT_LABELS[j]));
const kit = computed(() => formatKit(props.exo.equipment, props.exo.place));
/** Le titre du repli ne promet que ce qu'il contient. */
const title = computed(() => {
  const body = hasMuscles.value ? "Muscles" : joints.value.length ? "Articulations" : "";
  if (body && kit.value) return `${body} et matériel`;
  return body || (kit.value ? "Matériel" : "Références");
});
const filled = computed(
  () => hasMuscles.value || joints.value.length > 0 || !!kit.value || !!props.exo.refs?.length,
);
</script>

<template>
  <details
    v-if="filled"
    class="more group rounded-2xl border border-border-strong"
    data-testid="guide-more"
  >
    <summary
      class="flex min-h-13 cursor-pointer list-none items-center gap-3 px-3.5 text-base font-bold [&::-webkit-details-marker]:hidden"
    >
      <span class="min-w-0 flex-1">{{ title }}</span>
      <ChevronDown
        class="size-5 shrink-0 transition-transform group-open:rotate-180"
        aria-hidden="true"
      />
    </summary>
    <div class="flex flex-col gap-4 px-3.5 pb-3.5">
      <section v-if="hasMuscles" data-testid="exo-muscles" class="flex flex-col gap-1">
        <h2 class="text-sm font-bold">Muscles</h2>
        <BodyMap :roles="roles" />
      </section>
      <section v-if="joints.length" data-testid="exo-joints" class="flex flex-col gap-1">
        <h2 class="text-sm font-bold">Articulations</h2>
        <p class="text-base first-letter:uppercase">{{ joints.join(", ") }}</p>
      </section>
      <section v-if="kit" data-testid="exo-kit" class="flex flex-col gap-1">
        <h2 class="text-sm font-bold">Matériel</h2>
        <p class="text-base first-letter:uppercase">{{ kit }}</p>
      </section>
      <RefLinks :refs="exo.refs" />
    </div>
  </details>
</template>

<style scoped>
/* Sur le papier : ces trois jetons ne sont pas redéfinis par `.plate`. */
.more {
  --background: var(--plate);
  --border: color-mix(in oklab, var(--plate-foreground) 25%, var(--plate));
  --surface: oklch(0.9 0.02 85);
}
/* « Références » a le même titre que ses voisins. */
.more :deep(.section-label) {
  font-size: var(--text-sm);
  font-weight: 700;
  letter-spacing: normal;
  text-transform: none;
  color: inherit;
}
</style>
