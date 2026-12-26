<script setup lang="ts">
import { computed } from "vue";
import type { AlertGroup, Fix } from "../../../../domain/plan-alerts";
import { fixText } from "../../plan-page";
import { capital } from "../../programme";
import { weeksText } from "../../usage";

/** Un point à regarder : d'où vient la règle, ce qu'elle dit, et de quoi répondre sur place. */
const props = defineProps<{
  alert: AlertGroup;
  fixes: Fix[];
  rising?: boolean;
  /** Montré hors de sa case : dire de quelles semaines il parle. */
  dated?: boolean;
}>();
const emit = defineEmits<{ fix: [fix: Fix]; meant: [keys: string[]] }>();
const many = computed(() => props.dated && new Set(props.alert.weeks).size > 1);
</script>

<template>
  <section class="alert" data-alert>
    <p class="text-sm font-semibold text-status-warning">{{ alert.origin }}</p>
    <h4 class="font-semibold">{{ alert.title }}</h4>
    <p v-if="dated">{{ capital(weeksText(alert.weeks)) }}</p>
    <p>{{ alert.why }}</p>
    <p v-if="rising">
      <b>Seulement après deux fois réussies, sans douleur.</b> Sinon, refaire comme avant.
    </p>
    <div class="mt-3 flex flex-wrap gap-2">
      <button
        v-for="(fix, i) in fixes"
        :key="i"
        type="button"
        class="action"
        @click="emit('fix', fix)"
      >
        {{ many ? fixText(fix) : fix.label }}
      </button>
      <button type="button" class="action" @click="emit('meant', alert.keys)">C'est voulu</button>
    </div>
  </section>
</template>

<style scoped>
.alert {
  margin-top: 1rem;
  border-left: 4px solid var(--status-warning);
  border-radius: 1rem;
  background: var(--surface-2);
  padding: 0.9rem 1rem 1rem;
}
.action {
  min-height: 2.5rem;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  padding-inline: 1rem;
  font-weight: 600;
}
</style>
