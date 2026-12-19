<script setup lang="ts">
import { computed } from "vue";
import { cueParts } from "../../domain/cue";

const props = defineProps<{ cue: string }>();
const parts = computed(() => cueParts(props.cue));
</script>

<template>
  <span
    ><template v-if="parts.word"
      ><strong class="font-semibold">{{ parts.word }}</strong> : </template
    >{{ parts.text }}</span
  >
</template>
