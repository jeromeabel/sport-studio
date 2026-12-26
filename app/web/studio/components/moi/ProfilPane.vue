<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from "vue";
import { Trash2, X } from "@lucide/vue";

/** Volet de droite du profil : ce qu'on modifie, puis « Annuler les modifications » et « Supprimer ». */
const props = defineProps<{
  /** Change quand le volet montre autre chose. */
  id: string;
  title: string;
  changed: boolean;
  /** Ce que « Supprimer » enlève ; absent : rien à supprimer ici. */
  removes?: string;
}>();
const emit = defineEmits<{ close: []; cancel: []; remove: [] }>();
const root = ref<HTMLElement | null>(null);
/** Un ajout commence par écrire ; le reste commence par lire. */
function focus(): void {
  const el = root.value;
  if (!el) return;
  el.scrollTop = 0;
  (el.querySelector<HTMLElement>("[data-first] :is(input, textarea)") ?? el).focus({
    preventScroll: true,
  });
}
onMounted(focus);
watch(
  () => props.id,
  () => void nextTick(focus),
);
</script>

<template>
  <aside ref="root" tabindex="-1" :aria-label="title" class="pane" data-testid="profil-pane">
    <div class="pane-bar">
      <slot name="bar"
        ><h2>{{ title }}</h2></slot
      >
      <button
        type="button"
        class="round"
        aria-label="Fermer"
        data-testid="pane-close"
        @click="emit('close')"
      >
        <X aria-hidden="true" />
      </button>
    </div>
    <slot />
    <div class="pane-foot">
      <button
        type="button"
        class="pill"
        :disabled="!changed"
        data-testid="pane-cancel"
        @click="emit('cancel')"
      >
        Annuler les modifications
      </button>
      <button
        v-if="removes"
        type="button"
        class="pill plain"
        :aria-label="`Supprimer ${removes}`"
        data-testid="pane-remove"
        @click="emit('remove')"
      >
        <Trash2 aria-hidden="true" />Supprimer
      </button>
    </div>
  </aside>
</template>
