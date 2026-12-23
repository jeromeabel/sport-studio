<script setup lang="ts">
import { Plus } from "@lucide/vue";
import { Button } from "@/components/ui/button";

/** Une séance ou une activité en plus : dans le repli à l'accueil, au bas de la page d'un jour. */
</script>

<template>
  <Button type="button" variant="outline" size="xl" data-testid="add-extra" class="self-start">
    <Plus class="size-5" aria-hidden="true" />
    Ajouter
  </Button>
</template>
