<script setup lang="ts">
import { ref } from "vue";
import { Button } from "@/components/ui/button";
import { compile } from "../api";
import { useStudioStore } from "../store";

const store = useStudioStore();
const compiling = ref(false);
const result = ref<{ ok: boolean; lines: string[] } | null>(null);

const size = (bytes: number) =>
  bytes < 1024 ? `${bytes} o` : `${(bytes / 1024).toFixed(1).replace(".", ",")} Ko`;

async function run(): Promise<void> {
  compiling.value = true;
  const res = await compile();
  compiling.value = false;
  result.value = res.ok
    ? { ok: true, lines: [`bundle écrit : ${res.data.path} (${size(res.data.bytes)})`] }
    : { ok: false, lines: res.errors?.length ? res.errors : [res.error] };
}
</script>

<template>
  <section class="flex flex-col gap-6">
    <div
      v-if="store.state && (store.state.errors.length > 0 || store.state.invalid.length > 0)"
      role="alert"
      class="border border-border p-3"
    >
      <p class="font-semibold">Erreurs dans les notes</p>
      <ul class="list-disc pl-5 text-sm">
        <li v-for="e in store.state.errors" :key="e">{{ e }}</li>
        <li v-for="i in store.state.invalid" :key="i.path">
          {{ i.path }} : {{ i.errors.join(" ; ") }}
        </li>
      </ul>
    </div>
    <p v-else-if="store.state" class="text-sm text-muted-foreground">
      Aucune erreur dans les notes.
    </p>

    <div class="flex flex-col items-start gap-3">
      <Button :disabled="compiling" @click="run">Compiler</Button>
      <div v-if="result" :role="result.ok ? 'status' : 'alert'" class="text-sm">
        <p v-for="l in result.lines" :key="l">{{ l }}</p>
      </div>
    </div>
  </section>
</template>
