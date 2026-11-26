<script setup lang="ts">
import { computed } from "vue";
import { formatDose } from "../../domain/dose-view";
import type { Dose } from "../../domain/schema";

const props = defineProps<{ detail?: string; dose?: Dose; adjusted?: boolean }>();

/** Ajustée : le texte de la note ne dit plus la dose réelle. */
const text = computed(() => {
  if (props.adjusted) return props.dose ? formatDose(props.dose) : "";
  return props.detail ?? (props.dose ? formatDose(props.dose) : "");
});
</script>

<template>
  <span v-if="text">{{ text }}<template v-if="adjusted"> · ajusté</template></span>
</template>
