<script setup lang="ts">
import { injectDialogRootContext } from "reka-ui";

/**
 * Poignée d'une feuille du bas : la tirer vers le bas la ferme (lot 20), comme un tap sur le voile,
 * le retour du téléphone ou Échap. Décorative pour un lecteur d'écran.
 */
const PULL = 40;
const dialog = injectDialogRootContext(null);
let from: number | null = null;

function down(e: PointerEvent): void {
  from = e.clientY;
  // Sans capture (pointeur déjà parti, geste simulé), le tirage reste lu tant qu'il finit sur la poignée.
  try {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  } catch {
    /* rien à capturer */
  }
}
function up(e: PointerEvent): void {
  const pulled = from !== null && e.clientY - from > PULL;
  from = null;
  if (pulled) dialog?.onOpenChange(false);
}
</script>

<template>
  <span
    data-testid="sheet-handle"
    class="relative mx-auto h-1 w-10 cursor-grab touch-none rounded-full bg-border-strong after:absolute after:-inset-x-16 after:-inset-y-4"
    aria-hidden="true"
    @pointerdown="down"
    @pointerup="up"
    @pointercancel="from = null"
  />
</template>
