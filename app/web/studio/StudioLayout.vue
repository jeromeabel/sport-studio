<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink, RouterView } from "vue-router";
import { openCount } from "./propositions";
import { useStudioStore } from "./store";

const store = useStudioStore();
store.reloadOnFocus();
onMounted(() => void store.load());

const open = computed(() => openCount(store.state?.propositions ?? []));
const links = computed(() => [
  { to: "/studio", label: "Accueil" },
  { to: "/studio/catalogue", label: "Catalogue" },
  { to: "/studio/seances", label: "Séances" },
  { to: "/studio/programmes", label: "Programmes" },
  { to: "/studio/conseils", label: "Conseils" },
  {
    to: "/studio/propositions",
    label: open.value > 0 ? `Propositions (${open.value})` : "Propositions",
  },
]);
</script>

<template>
  <div class="mx-auto max-w-6xl p-6">
    <nav aria-label="Studio" class="mb-6 flex gap-4 border-b border-border pb-3">
      <RouterLink
        v-for="l in links"
        :key="l.to"
        :to="l.to"
        exact-active-class="font-semibold underline underline-offset-4"
        class="text-sm"
      >
        {{ l.label }}
      </RouterLink>
    </nav>
    <p v-if="store.error" role="alert" class="mb-4 border border-border p-3">
      {{ store.error }}
    </p>
    <!-- Une vue par note : changer de note (ou créer puis ouvrir) remonte le formulaire ; la
         query aussi (`?suite=`, `?exercice=` pré-remplissent la création). -->
    <RouterView :key="$route.fullPath" />
  </div>
</template>
