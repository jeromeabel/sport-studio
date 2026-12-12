<script setup lang="ts">
import ViewHeader from "@/components/ViewHeader.vue";
import ListLink from "@/components/ListLink.vue";
import { RouterLink } from "vue-router";

const appBuild = __APP_BUILD__;
const dev = import.meta.env.DEV;
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <ViewHeader title="Paramètres" root />
    <div class="flex flex-col gap-2">
      <ListLink
        :to="{ name: 'data' }"
        title="Données"
        sub="Importer les séances, exporter le journal"
      />
      <ListLink
        :to="{ name: 'settings-prefs' }"
        title="Réglages"
        sub="Affichage, son, vibration, conseils"
      />
      <ListLink :to="{ name: 'settings-print' }" title="Impression" sub="Fiches et calendrier" />
    </div>
    <div class="flex flex-col gap-1">
      <p class="text-sm text-muted-foreground" data-testid="version">Version {{ appBuild }}</p>
      <RouterLink
        v-if="dev"
        to="/studio"
        class="flex min-h-12 min-w-12 items-center self-start underline underline-offset-4"
        >Studio</RouterLink
      >
    </div>
  </section>
</template>
