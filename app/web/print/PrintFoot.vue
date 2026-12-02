<script setup lang="ts">
import { PRINT_SAFETY } from "../../domain/print";
</script>

<template>
  <footer class="print-foot">
    <p v-for="t in PRINT_SAFETY" :key="t">{{ t }}</p>
  </footer>
</template>
