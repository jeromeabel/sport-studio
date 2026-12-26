<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { X } from "@lucide/vue";
import { capital, DAY_NAME } from "../../programme";
import type { Pane } from "../../plan-page";
import InfoBubble from "./InfoBubble.vue";

/** Volet de droite, sans voile : la grille reste lisible et touchable à côté. */
const props = defineProps<{ pane: NonNullable<Pane> }>();
const emit = defineEmits<{ close: [] }>();

const title = computed(() => {
  const p = props.pane;
  if (p.kind === "regles") return "À regarder";
  if (p.kind === "reglages") return "Régler le plan";
  return `${capital(DAY_NAME[p.day])}, semaine ${p.week}`;
});

const root = ref<HTMLElement | null>(null);
const focus = () => root.value?.focus({ preventScroll: true });
onMounted(focus);
watch(title, () => void nextTick(focus));
</script>

<template>
  <aside
    ref="root"
    tabindex="-1"
    aria-labelledby="plan-pane-title"
    data-testid="plan-pane"
    class="pane"
  >
    <div class="flex items-start gap-3">
      <h2
        id="plan-pane-title"
        class="min-w-0 flex-1"
        :class="
          pane.kind === 'jour' ? 'pt-2.5 font-semibold' : 'pt-1 text-2xl leading-tight font-bold'
        "
      >
        {{ title }}
      </h2>
      <button
        type="button"
        class="sticky top-0 grid size-11 shrink-0 place-items-center rounded-full bg-surface-2"
        aria-label="Fermer"
        data-testid="pane-close"
        @click="emit('close')"
      >
        <X class="size-5" aria-hidden="true" />
      </button>
    </div>
    <p v-if="pane.kind === 'jour'" class="flex items-center gap-1 text-sm text-muted-foreground">
      Chiffres de la semaine {{ pane.week }}
      <InfoBubble label="Pourquoi cette semaine"
        >Les chiffres sont ceux de la semaine que tu as touchée dans la grille. Touche une autre
        semaine pour voir les siens.</InfoBubble
      >
    </p>
    <slot />
  </aside>
</template>

<style scoped>
.pane {
  position: fixed;
  top: 3.5rem;
  right: 0;
  bottom: 0;
  z-index: 20;
  width: min(31rem, 92vw);
  overflow-y: auto;
  overscroll-behavior: contain;
  border-left: 1px solid var(--border);
  background: var(--surface);
  padding: 1.5rem 1.75rem 6rem;
  outline: none;
  animation: slide 0.2s ease-out;
}
@keyframes slide {
  from {
    transform: translateX(2rem);
    opacity: 0;
  }
}
@media (max-width: 1999px) {
  .pane {
    width: min(26rem, 92vw);
    padding-inline: 1.25rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pane {
    animation: none;
  }
}
</style>
