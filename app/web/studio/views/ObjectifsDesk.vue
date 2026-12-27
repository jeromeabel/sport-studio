<script setup lang="ts">
import { computed, onMounted } from "vue";
import { useEventListener } from "@vueuse/core";
import ObjectifsForm from "../components/moi/ObjectifsForm.vue";
import { useMoi } from "../moi";

/** Les objectifs à modifier, relus à l'ouverture et au retour sur l'onglet. */
const moi = useMoi();
onMounted(() => void moi.load("objectifs"));
useEventListener(window, "focus", () => void moi.load("objectifs"));
const loaded = computed(() => !!moi.notes.objectifs);
</script>

<template>
  <p v-if="!loaded" class="p-6" :role="moi.errors.objectifs ? 'alert' : undefined">
    {{ moi.errors.objectifs?.text ?? "Chargement…" }}
  </p>
  <ObjectifsForm v-else />
</template>
