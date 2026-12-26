<script setup lang="ts">
import { computed } from "vue";
import { avisBlocks } from "../../../../domain/avis-text";

/** Un document recopié : ses mots tels quels, les phrases montrées ailleurs en surligné. */
const props = defineProps<{ text: string; quotes?: string[] }>();
const blocks = computed(() => avisBlocks(props.text, props.quotes));
</script>

<template>
  <div class="document">
    <template v-for="(b, i) in blocks" :key="i">
      <div v-if="b.kind === 'table'" class="scroll">
        <table>
          <tbody>
            <tr v-for="(r, j) in b.rows" :key="j">
              <td v-for="(c, k) in r" :key="k">{{ c }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <component :is="b.kind === 'title' ? 'h4' : 'p'" v-else
        ><component :is="p.mark ? 'mark' : 'span'" v-for="(p, j) in b.parts" :key="j">{{
          p.text
        }}</component></component
      >
    </template>
  </div>
</template>

<style scoped>
p {
  margin-block: 0.55rem;
  overflow-wrap: anywhere;
}
h4 {
  margin: 1.4rem 0 0.3rem;
  font-weight: 700;
}
mark {
  border-radius: 0.1rem;
  background: var(--surface-2);
  color: var(--foreground);
  font-weight: 700;
  box-shadow: 0 0 0 0.2rem var(--surface-2);
}
.scroll {
  overflow: auto;
}
table {
  border-collapse: collapse;
  font-size: 0.8rem;
}
td {
  border: 1px solid var(--border);
  padding: 0.35rem 0.5rem;
  vertical-align: top;
}
</style>
