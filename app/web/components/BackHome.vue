<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronLeft } from "@lucide/vue";

/** « ‹ Accueil » par défaut ; `to` : un autre jour vu, « ‹ Retour » vers sa page. */
defineProps<{ to?: RouteLocationRaw }>();
</script>

<template>
  <RouterLink
    :to="to ?? { name: 'home' }"
    class="flex min-h-12 items-center gap-1 self-start underline underline-offset-4"
  >
    <ChevronLeft class="size-5" aria-hidden="true" />
    {{ to ? "Retour" : "Accueil" }}
  </RouterLink>
</template>
