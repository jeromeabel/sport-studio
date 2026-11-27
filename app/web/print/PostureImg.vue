<script setup lang="ts">
import { usePostureUrl } from "../composables/usePostureUrl";
import { appDeps } from "../stores/app";

const props = defineProps<{ path: string }>();
const url = usePostureUrl(appDeps.db, () => props.path);
</script>

<template>
  <img v-if="url" :src="url" alt="" data-posture class="print-posture" />
</template>
