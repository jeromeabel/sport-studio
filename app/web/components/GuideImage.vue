<script setup lang="ts">
import { usePostureUrl } from "../composables/usePostureUrl";
import { appDeps } from "../stores/app";

const props = defineProps<{ image: string; label: string }>();
const url = usePostureUrl(appDeps.db, () => props.image);
</script>

<template>
  <img v-if="url" :src="url" :alt="label" class="size-full object-contain" />
</template>
