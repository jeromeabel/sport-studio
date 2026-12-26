<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from "vue";
import { Trash2, X } from "@lucide/vue";

/** Volet de droite du profil : ce qu'on modifie, puis « Enregistrer », « Annuler » et « Supprimer ». */
const props = defineProps<{
  /** Change quand le volet montre autre chose. */
  id: string;
  title: string;
  /** Faux quand on ne fait que lire. */
  writes: boolean;
  /** Ce qui empêche d'enregistrer ou de fermer. */
  notice: string | null;
  /** Ce que « Supprimer » enlève ; absent : rien à supprimer ici. */
  removes?: string;
}>();
const emit = defineEmits<{ close: []; save: []; cancel: []; remove: [] }>();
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
      <p v-if="notice" role="alert" data-testid="pane-notice">{{ notice }}</p>
      <template v-if="writes">
        <button type="button" class="pill full" data-testid="pane-save" @click="emit('save')">
          Enregistrer
        </button>
        <button type="button" class="pill" data-testid="pane-cancel" @click="emit('cancel')">
          Annuler
        </button>
      </template>
      <button
        v-if="removes"
        type="button"
        class="pill plain remove"
        :aria-label="`Supprimer ${removes}`"
        data-testid="pane-remove"
        @click="emit('remove')"
      >
        <Trash2 aria-hidden="true" />Supprimer
      </button>
    </div>
  </aside>
</template>
