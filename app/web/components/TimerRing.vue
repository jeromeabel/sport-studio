<script setup lang="ts">
/**
 * Anneau du minuteur : l'arc restant se vide de midi dans le sens horaire. `fraction` vient de
 * `ringFraction` (domaine) ; figé (`frozen`, tenue en pause), il ne s'anime plus. Le contenu
 * (libellé, chiffres) se place au centre. Plein, le cercle est tracé sans tirets : pas de jointure
 * visible à midi.
 */
defineProps<{ fraction: number; frozen?: boolean }>();
</script>

<template>
  <div class="player-ring relative" :data-paused="frozen ? 'true' : 'false'" data-testid="ring">
    <svg viewBox="0 0 100 100" class="absolute inset-0 size-full -rotate-90" aria-hidden="true">
      <circle
        cx="50"
        cy="50"
        r="47.5"
        fill="none"
        stroke-width="4"
        class="stroke-timer-ring-track"
      />
      <circle
        cx="50"
        cy="50"
        r="47.5"
        fill="none"
        stroke-width="4"
        pathLength="1"
        :stroke-dasharray="fraction >= 1 ? undefined : 1"
        :stroke-dashoffset="fraction >= 1 ? undefined : 1 - fraction"
        class="stroke-timer-ring"
        :class="
          frozen
            ? ''
            : 'transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none'
        "
        data-testid="ring-arc"
      />
    </svg>
    <div class="relative flex size-full flex-col items-center justify-center">
      <slot />
    </div>
  </div>
</template>
