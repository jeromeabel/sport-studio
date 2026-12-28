<script setup lang="ts">
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "@lucide/vue";

/** Statut de système en une ligne (lot 26) : mêmes tons et icônes que `StatusCard`, dans une rangée. */
defineProps<{ kind: "error" | "warning" | "success" | "info" }>();

const ICONS = { error: CircleAlert, warning: TriangleAlert, success: CircleCheck, info: Info };
const TONE = {
  error: "bg-status-error/12 text-status-error",
  warning: "bg-status-warning/12 text-status-warning",
  success: "bg-status-success/12 text-status-success",
  info: "bg-status-info/12 text-status-info",
};
</script>

<template>
  <span
    :data-kind="kind"
    class="inline-flex h-7 items-center gap-1 rounded-full pr-2.5 pl-1.5 text-sm font-semibold whitespace-nowrap"
    :class="TONE[kind]"
  >
    <component :is="ICONS[kind]" class="size-4 shrink-0" aria-hidden="true" />
    <slot />
  </span>
</template>
