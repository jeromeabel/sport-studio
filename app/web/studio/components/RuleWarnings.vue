<script setup lang="ts">
import { computed } from "vue";
import type { Warning } from "../../../domain/rules";

/** Vérifications de règles d'un élément (`path`) : une ligne chacune, jamais bloquantes. */
const props = defineProps<{ warnings: Warning[]; path: string }>();
const own = computed(() => props.warnings.filter((w) => w.path === props.path));
</script>

<template>
  <p
    v-for="w in own"
    :key="w.text"
    role="note"
    data-testid="rule-warning"
    class="text-sm text-muted-foreground"
  >
    {{ w.text }}
  </p>
</template>
