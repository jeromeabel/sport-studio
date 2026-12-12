<script setup lang="ts">
/**
 * Barre du minuteur (lot 14c) : fine, sous les chiffres, elle se vide vers la gauche. `fraction`
 * vient de `ringFraction` (domaine), comme pour `TimerRing` ; figée (`frozen`, pause), elle ne
 * s'anime plus.
 */
defineProps<{ fraction: number; frozen?: boolean }>();
</script>

<template>
  <div
    class="h-1.5 w-full max-w-64 overflow-hidden rounded-full bg-timer-ring-track"
    :data-paused="frozen ? 'true' : 'false'"
    data-testid="timer-bar"
    aria-hidden="true"
  >
    <div
      class="h-full rounded-full bg-timer-ring"
      :class="
        frozen ? '' : 'transition-[width] duration-1000 ease-linear motion-reduce:transition-none'
      "
      :style="{ width: `${Math.round(fraction * 1000) / 10}%` }"
      data-testid="timer-bar-fill"
    />
  </div>
</template>
