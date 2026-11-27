<script setup lang="ts">
import { computed, ref } from "vue";
import { Button } from "@/components/ui/button";
import { useStudioStore } from "../store";

/**
 * Note ouverte dans un formulaire et changée sur disque (ou 409 reçu : `conflict`).
 * « Garder ma version » masque le bandeau ; le prochain enregistrement reste refusé (409)
 * tant que le formulaire n'est pas rechargé.
 */
const props = defineProps<{ path: string; base: string | null; conflict?: boolean }>();
const emit = defineEmits<{ reload: []; keep: [] }>();

const store = useStudioStore();
const kept = ref<string | null | undefined>(undefined);
const current = computed(() => store.version(props.path));
const visible = computed(
  () => props.conflict || (current.value !== props.base && kept.value !== current.value),
);

function keep(): void {
  kept.value = current.value;
  emit("keep");
}
</script>

<template>
  <div
    v-if="visible"
    role="alert"
    data-testid="modified-banner"
    class="flex flex-wrap items-center gap-3 border border-state-caution p-3"
  >
    <p class="flex-1">
      Note modifiée ailleurs ({{ path }}). Recharger perd les changements du formulaire ; garder
      votre version ne l'enregistre pas tant que la note n'est pas rechargée.
    </p>
    <Button type="button" @click="emit('reload')">Recharger</Button>
    <Button type="button" variant="outline" @click="keep">Garder ma version</Button>
  </div>
</template>
