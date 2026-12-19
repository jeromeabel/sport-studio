<script setup lang="ts">
import atlas from "../assets/celebrate/taches.json";

/**
 * Carte faite (lot 20) : quelques taches d'aquarelle posées sur les bords haut et droit, loin du
 * texte. Immobiles, les mêmes toute la journée ; décoratives.
 */
const atlasUrl = new URL("../assets/celebrate/taches.webp", import.meta.url).href;
/** Rang dans l'atlas, distance du bord droit et du haut (px, centre), échelle, rotation. */
const PIECES = [
  [4, 172, 4, 0.3, 20],
  [12, 150, 14, 0.3, -35],
  [17, 122, 6, 0.3, 60],
  [9, 96, 15, 0.28, 10],
  [20, 62, 5, 0.3, -20],
  [2, 26, 8, 0.3, 45],
  [7, 26, 118, 0.32, -50],
  [14, 12, 142, 0.34, 15],
  [10, 40, 160, 0.3, 30],
  [1, 10, 178, 0.32, -10],
  [19, 34, 194, 0.3, 70],
] as const;
const stains = atlas.stains as unknown as (readonly [number, number, number, number, number])[];
const pieces = PIECES.map(([stain, right, top, k, turn]) => {
  const [x, y, w, h] = stains[stain]!;
  return {
    right: `${right - (w * k) / 2}px`,
    top: `${top - (h * k) / 2}px`,
    width: `${w * k}px`,
    height: `${h * k}px`,
    backgroundImage: `url("${atlasUrl}")`,
    backgroundSize: `${atlas.width * k}px ${atlas.height * k}px`,
    backgroundPosition: `${-x * k}px ${-y * k}px`,
    rotate: `${turn}deg`,
  };
});
</script>

<template>
  <div
    data-testid="card-confetti"
    class="pointer-events-none absolute inset-0 -z-10"
    aria-hidden="true"
  >
    <span v-for="(p, i) in pieces" :key="i" class="absolute bg-no-repeat" :style="p" />
  </div>
</template>
