<script setup lang="ts">
import { computed } from "vue";
import { doseText } from "../../domain/dose-view";
import type { Dose } from "../../domain/schema";

/** `base` : dose de base de l'étape (note de séance) ; `dose` : dose effective de la semaine. */
const props = defineProps<{ detail?: string; dose?: Dose; base?: Dose; adjusted?: boolean }>();

const text = computed(() =>
  doseText({
    detail: props.detail,
    dose: props.dose,
    base: props.base,
    adjusted: props.adjusted ?? false,
  }),
);
</script>

<template>
  <span v-if="text">{{ text }}<template v-if="adjusted"> · ajusté</template></span>
</template>
