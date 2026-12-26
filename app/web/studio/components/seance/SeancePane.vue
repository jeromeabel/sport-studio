<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from "vue";
import { X } from "@lucide/vue";

/** Volet de droite, sans voile : il recouvre la fin de la liste, sans rien déplacer. */
const props = defineProps<{ title: string; over?: string | undefined }>();
const emit = defineEmits<{ close: [] }>();
const root = ref<HTMLElement | null>(null);
const focus = () => root.value?.focus({ preventScroll: true });
onMounted(focus);
watch(
  () => props.title,
  () =>
    void nextTick(() => {
      root.value?.scrollTo?.({ top: 0 });
      focus();
    }),
);
</script>

<template>
  <aside
    ref="root"
    tabindex="-1"
    aria-labelledby="seance-pane-title"
    data-testid="seance-pane"
    class="pane"
  >
    <div class="flex items-start gap-3">
      <div class="min-w-0 flex-1 pt-1">
        <p v-if="over" class="text-muted-foreground">{{ over }}</p>
        <h2 id="seance-pane-title" class="text-2xl leading-tight font-bold">{{ title }}</h2>
      </div>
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
@media (prefers-reduced-motion: reduce) {
  .pane {
    animation: none;
  }
}
</style>
