<script setup lang="ts">
import ViewHeader from "@/components/ViewHeader.vue";
import ListLink from "@/components/ListLink.vue";
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <ViewHeader title="Impression" />
    <div class="flex flex-col gap-2" data-testid="print-links">
      <ListLink :to="{ name: 'print-seances' }" title="Séances" />
      <ListLink :to="{ name: 'print-month' }" title="Mois" />
      <ListLink :to="{ name: 'print-day' }" title="Jours" />
    </div>
  </section>
</template>
