<script setup lang="ts">
import { computed } from "vue";
import type { Exercise } from "../../../../domain/schema";
import { postureUrl } from "../../preview";
import { useStudioStore } from "../../store";

/** Un exercice à prendre : son image, son nom, ce qu'il travaille. */
const props = defineProps<{ exercise: Exercise }>();
const emit = defineEmits<{ pick: [] }>();
const store = useStudioStore();
const image = computed(() => postureUrl(store.state?.errors ?? [], props.exercise));
const zones = computed(() => {
  const text = props.exercise.zones.slice(0, 3).join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
});
</script>

<template>
  <button type="button" class="option" data-testid="exercise-option" @click="emit('pick')">
    <span class="image" :class="image ? 'plate' : 'bg-surface-2'"
      ><img v-if="image" :src="image" alt=""
    /></span>
    <span class="min-w-0 flex-1">
      <span class="block font-bold">{{ exercise.name }}</span>
      <span v-if="zones" class="block text-sm text-muted-foreground">{{ zones }}</span>
    </span>
  </button>
</template>

<style scoped>
.option {
  display: flex;
  width: 100%;
  min-height: 5.75rem;
  align-items: center;
  gap: 0.9rem;
  border: 1px solid var(--border-strong);
  border-radius: 1rem;
  padding: 0.6rem 1rem 0.6rem 0.6rem;
  text-align: left;
}
.image {
  display: grid;
  grid-template: 100% / 100%;
  width: 5.5rem;
  height: 4.5rem;
  flex: none;
  overflow: hidden;
  border-radius: 0.6rem;
}
.image img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>
