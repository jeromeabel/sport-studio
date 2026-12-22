<script setup lang="ts">
/** − valeur + : 44 px de haut, largeur fixe ; sans valeur, la place reste vide. */
defineProps<{
  value: string | null;
  unit: string;
  /** Ce que règlent les boutons (« Séries de Pompes »). */
  label: string;
  wide?: boolean;
  atMin?: boolean;
  /** Dans une rangée : le cadre et les signes ne ressortent qu'au survol ou au clavier. */
  quiet?: boolean;
}>();
defineEmits<{ bump: [dir: 1 | -1] }>();
const button = "hover-tint grid place-items-center text-xl leading-none disabled:opacity-30";
</script>

<template>
  <div
    class="grid h-11 shrink-0 grid-cols-[36px_1fr_36px] overflow-hidden rounded-xl border"
    :class="[
      wide ? 'w-[136px]' : 'w-[120px]',
      value === null
        ? 'border-transparent'
        : quiet
          ? 'border-transparent group-focus-within/row:border-border group-hover/row:border-border [&>button]:text-muted-foreground'
          : 'border-border',
    ]"
    :role="value === null ? undefined : 'group'"
    :aria-label="value === null ? undefined : label"
  >
    <template v-if="value !== null">
      <button
        type="button"
        :class="button"
        :aria-label="`Moins : ${label}`"
        :disabled="atMin"
        data-bump="-1"
        @click="$emit('bump', -1)"
      >
        −
      </button>
      <span class="flex min-w-0 flex-col items-center justify-center leading-none">
        <span class="text-base leading-tight font-bold whitespace-nowrap tabular-nums">{{
          value
        }}</span>
        <span class="text-[11px] whitespace-nowrap text-muted-foreground">{{ unit }}</span>
      </span>
      <button
        type="button"
        :class="button"
        :aria-label="`Plus : ${label}`"
        data-bump="1"
        @click="$emit('bump', 1)"
      >
        +
      </button>
    </template>
  </div>
</template>
