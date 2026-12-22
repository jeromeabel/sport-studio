<script setup lang="ts">
import { computed, onMounted } from "vue";
import { useEventListener } from "@vueuse/core";
import type { ProfilName } from "../api";
import MaterielForm from "../components/moi/MaterielForm.vue";
import ObjectifsForm from "../components/moi/ObjectifsForm.vue";
import TextNote from "../components/moi/TextNote.vue";
import { useMoi, type TextName } from "../moi";

/** Une note du profil au centre du bureau, relue à l'ouverture et au retour sur l'onglet. */
const props = defineProps<{ note: ProfilName }>();
const moi = useMoi();
onMounted(() => void moi.load(props.note));
useEventListener(window, "focus", () => void moi.load(props.note));

const SUMMARY: Record<TextName, string> = {
  "points-faibles": "Ce qui coince, à travailler en douceur.",
  contexte: "Ton quotidien, tes horaires, tes habitudes.",
  "historique-medical": "Ce qui s'est passé, daté.",
  "avis-soignants": "Ce que des soignants ont dit, mot pour mot.",
};
const text = computed(() =>
  props.note === "materiel" || props.note === "objectifs" ? null : props.note,
);
const loaded = computed(() => !!moi.notes[props.note]);
</script>

<template>
  <p v-if="!loaded" class="p-6" :role="moi.errors[note] ? 'alert' : undefined">
    {{ moi.errors[note]?.text ?? "Chargement…" }}
  </p>
  <MaterielForm v-else-if="note === 'materiel'" />
  <ObjectifsForm v-else-if="note === 'objectifs'" />
  <TextNote
    v-else-if="text"
    :name="text"
    :summary="SUMMARY[text]"
    :avis="text === 'avis-soignants'"
  />
</template>
