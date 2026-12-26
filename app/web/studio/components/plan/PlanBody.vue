<script setup lang="ts">
import { computed } from "vue";
import { MUSCLE_LABELS } from "../../../../domain/body";
import type { PlanContext } from "../../../../domain/plan-grid";
import type { Day } from "../../../../domain/schema";
import BodyMap from "../../../components/BodyMap.vue";
import { strengthDays } from "../../plan-page";

/** Ce que le plan fait travailler en force, presque chaque semaine. */
const props = defineProps<{ context: PlanContext }>();
const groups = computed(() => strengthDays(props.context));
const worked = computed(() => groups.value.filter((g) => g.count > 0));
const none = computed(() => groups.value.find((g) => g.count === 0)?.muscles ?? []);
const roles = computed(() =>
  Object.fromEntries(
    worked.value.flatMap((g) => g.muscles.map((m) => [m.muscle, "principal" as const])),
  ),
);
/** La teinte suit le nombre de jours ; trois jours et plus : pleine. */
const TINTS = [0, 0.35, 0.65, 1];
const tints = computed(() =>
  Object.fromEntries(
    worked.value.flatMap((g) => g.muscles.map((m) => [m.muscle, TINTS[Math.min(3, g.count)]!])),
  ),
);
const daysText = (days: Day[]) => days.map((d) => `${d}.`).join(", ");
</script>

<template>
  <section class="mt-14">
    <h2 class="text-2xl font-bold">Les parties du corps</h2>
    <p class="mt-1 text-muted-foreground">Celles qui font de la force, presque chaque semaine.</p>
    <div class="mt-5 grid grid-cols-[minmax(0,30rem)_minmax(0,1fr)] items-start gap-14">
      <BodyMap :roles="roles" :tints="tints" wide />
      <div class="days">
        <div v-for="g in worked" :key="g.count">
          <h3 class="font-semibold">{{ g.count }} jour{{ g.count > 1 ? "s" : "" }} par semaine</h3>
          <ul class="mt-1">
            <li v-for="m in g.muscles" :key="m.muscle" class="py-0.5">
              {{ MUSCLE_LABELS[m.muscle] }}
              <span class="text-sm text-muted-foreground">{{ daysText(m.days) }}</span>
            </li>
          </ul>
        </div>
        <div v-if="none.length">
          <h3 class="font-semibold">Pas de force dans ce plan</h3>
          <p class="mt-1 text-muted-foreground">
            {{ none.map((m) => MUSCLE_LABELS[m.muscle]).join(", ") }}
          </p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.days {
  display: grid;
  gap: 1.5rem;
}
@media (min-width: 2000px) {
  .days {
    grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
    gap: 2.5rem;
  }
}
</style>
