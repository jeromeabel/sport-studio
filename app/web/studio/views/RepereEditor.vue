<script setup lang="ts">
import StudioPage from "../components/StudioPage.vue";

defineProps<{ slug: string | null }>();
</script>

<template>
  <!-- Coquille : les champs arrivent à la tâche 19g-T4. -->
  <StudioPage title="Test" summary="L'éditeur arrive.">
    <p class="text-sm text-muted-foreground">{{ slug ?? "Nouveau test" }}</p>
  </StudioPage>
</template>
