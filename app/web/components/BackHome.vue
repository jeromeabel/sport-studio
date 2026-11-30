<script setup lang="ts">
import { RouterLink } from "vue-router";
import { ChevronLeft } from "@lucide/vue";
</script>

<template>
  <RouterLink
    :to="{ name: 'home' }"
    class="flex min-h-12 items-center gap-1 self-start underline underline-offset-4"
  >
    <ChevronLeft class="size-5" aria-hidden="true" />
    Accueil
  </RouterLink>
</template>
