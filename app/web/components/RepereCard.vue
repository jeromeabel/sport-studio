<script setup lang="ts">
import { computed } from "vue";
import { Check } from "@lucide/vue";
import { palierText, type RepereView } from "../../domain/reperes";
import { Button } from "@/components/ui/button";

/**
 * Un repère (lot 15) : son chemin de paliers (plein = atteint, le prochain en contour franc), le
 * dernier relevé, ce qui vient ; le jour du relevé, ce que le test décide. Jamais de retard ni de baisse signalée.
 */
const props = defineProps<{ view: RepereView; lastDate?: string; today: boolean }>();
const emit = defineEmits<{ note: [] }>();

const steps = computed(() =>
  props.view.repere.paliers.map((_, i) => ({
    label: palierText(props.view.repere, i),
    state:
      i < props.view.reached
        ? ("done" as const)
        : i === props.view.reached
          ? ("next" as const)
          : ("later" as const),
  })),
);
const pathText = computed(
  () =>
    `${props.view.reached} ${props.view.reached > 1 ? "paliers atteints" : "palier atteint"} sur ${steps.value.length}`,
);
</script>

<template>
  <article
    :data-testid="`repere-${view.repere.slug}`"
    class="flex flex-col gap-3 rounded-2xl bg-surface p-4"
  >
    <div class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <h3 class="text-lg leading-tight font-semibold">{{ view.repere.label }}</h3>
        <p v-if="view.last" data-testid="repere-last" class="text-sm text-muted-foreground">
          {{ view.last.text }} · {{ lastDate }}
        </p>
        <p v-else-if="!view.paused" class="text-sm text-muted-foreground">Pas encore essayé</p>
      </div>
      <Button
        v-if="!view.paused"
        type="button"
        variant="outline"
        size="xl"
        class="shrink-0"
        :aria-label="`${today ? 'Corriger' : 'Noter'} : ${view.repere.label}`"
        @click="emit('note')"
        >{{ today ? "Corriger" : "Noter" }}</Button
      >
    </div>

    <p v-if="view.paused" data-testid="repere-paused" class="text-base">
      {{ view.repere.statusNote ?? "En pause." }}
    </p>
    <template v-else>
      <div role="img" :aria-label="pathText" class="flex items-center">
        <template v-for="(s, i) in steps" :key="i">
          <span
            v-if="i > 0"
            class="h-0.5 min-w-1 flex-1"
            :class="s.state === 'done' ? 'bg-foreground' : 'bg-border'"
          />
          <span
            class="flex size-6 shrink-0 items-center justify-center rounded-full border-2"
            :class="{
              'border-foreground bg-foreground text-background': s.state === 'done',
              'border-foreground': s.state === 'next',
              'border-border': s.state === 'later',
            }"
          >
            <Check v-if="s.state === 'done'" class="size-4" />
          </span>
        </template>
      </div>
      <p data-testid="repere-next" class="text-base">
        <template v-if="view.next">Prochain palier : {{ view.next }}</template>
        <template v-else>Tout le chemin est fait.</template>
      </p>
      <p
        v-if="today && view.repere.decides"
        data-testid="repere-decides"
        class="text-base text-muted-foreground"
      >
        Ce que ça change : {{ view.repere.decides }}
      </p>
    </template>
  </article>
</template>
