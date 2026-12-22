<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink } from "vue-router";
import { useMoi } from "../../moi";

/** Rappel des objectifs prioritaires de « Moi », sous celui du programme : lus, jamais recopiés. */
const moi = useMoi();
onMounted(() => void moi.load("objectifs"));
const rows = computed(() => (moi.objectifs?.rows ?? []).filter((r) => r.texte.trim()));
const first = computed(() => {
  const top = rows.value.filter((r) => r.prioritaire);
  return top.length ? top : rows.value;
});
const line = computed(() => {
  if (!moi.objectifs) return "";
  if (!first.value.length) return "Aucun objectif noté dans Moi.";
  return `Ce que tu vises : ${first.value.map((r) => r.texte.trim()).join(" · ")}`;
});
</script>

<template>
  <div class="flex items-start gap-3 text-sm" data-testid="goals-line">
    <p
      class="line-clamp-2 min-h-12 min-w-0 flex-1 pt-2 text-muted-foreground"
      :title="line || undefined"
    >
      {{ line }}
    </p>
    <RouterLink
      to="/studio/moi/objectifs"
      class="inline-flex min-h-9 shrink-0 items-center underline underline-offset-4"
      >Mes objectifs</RouterLink
    >
  </div>
</template>
