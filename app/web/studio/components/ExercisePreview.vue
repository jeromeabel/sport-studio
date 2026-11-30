<script setup lang="ts">
import { computed } from "vue";
import DoseText from "@/components/DoseText.vue";
import { formatKit } from "../../../domain/kit";
import type { Dose, Equipment, Place } from "../../../domain/schema";

/** Aperçu de l'exercice tel qu'au téléphone : première posture, nom, dose, matériel, consignes. */
const props = defineProps<{
  name: string;
  dose: Dose | undefined;
  doseNote: string;
  equipment: Equipment[];
  place: Place | "";
  cues: string[];
  posture?: { url: string; label: string };
}>();
const kit = computed(() => formatKit(props.equipment, props.place || undefined));
</script>

<template>
  <aside class="flex flex-col gap-2">
    <p class="text-sm text-muted-foreground">Aperçu (téléphone)</p>
    <div class="flex items-start gap-3 rounded-md border border-border p-3">
      <img
        v-if="posture"
        :src="posture.url"
        :alt="posture.label"
        class="size-16 shrink-0 rounded-md bg-surface object-contain"
      />
      <div class="flex min-w-0 flex-col gap-0.5">
        <p class="text-lg font-medium">{{ name || "Sans nom" }}</p>
        <p class="text-muted-foreground">
          <DoseText :dose="dose" :base="dose" />
        </p>
        <p v-if="doseNote" class="text-sm text-muted-foreground">{{ doseNote }}</p>
        <p v-if="kit" class="text-sm text-muted-foreground">{{ kit }}</p>
      </div>
    </div>
    <ul v-if="cues.length" class="list-disc pl-5 text-sm">
      <li v-for="(c, i) in cues" :key="i">{{ c }}</li>
    </ul>
  </aside>
</template>
