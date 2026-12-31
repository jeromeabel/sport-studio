<script setup lang="ts">
import ExerciseGuide from "@/components/ExerciseGuide.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { computed } from "vue";
import { useRoute } from "vue-router";
import { useBack } from "../composables/useBack";
import { useAppStore } from "../stores/app";

/** Un exercice du catalogue importé, en lecture seule : la même fiche que dans une séance. */
const route = useRoute();
const store = useAppStore();
const { go } = useBack({ name: "seances" });

const exo = computed(() => store.bundle?.exos.find((e) => e.slug === route.params.slug));
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <ViewHeader
      v-if="!exo"
      title="Exercice introuvable."
      sub="Il n'est pas dans le catalogue importé."
      :fallback="{ name: 'seances' }"
    />
    <ExerciseGuide
      v-else
      :open="true"
      :name="exo.name"
      :cues="exo.cues"
      :variants="exo.variants ?? []"
      :postures="exo.postures"
      :conseils="[]"
      :exo="exo"
      alone
      @update:open="go"
    />
  </section>
</template>
