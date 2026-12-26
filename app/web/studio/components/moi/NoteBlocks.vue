<script setup lang="ts">
import type { Block } from "../../../../domain/note-parts";
import NoteInlines from "./NoteInlines.vue";

defineProps<{ blocks: Block[] }>();
const INDENT = ["", "ml-5", "ml-10", "ml-15"];
</script>

<template>
  <div class="flex max-w-[75ch] flex-col gap-3 leading-relaxed">
    <template v-for="(b, n) in blocks" :key="n">
      <h3 v-if="b.type === 'heading'" class="font-semibold">
        <NoteInlines :inlines="b.inlines" />
      </h3>
      <p v-else-if="b.type === 'paragraph'" class="whitespace-pre-line">
        <NoteInlines :inlines="b.inlines" />
      </p>
      <blockquote v-else-if="b.type === 'quote'" class="border-l-2 border-border-strong pl-4">
        <NoteInlines :inlines="b.inlines" />
      </blockquote>
      <component
        :is="b.ordered ? 'ol' : 'ul'"
        v-else-if="b.type === 'list'"
        class="flex flex-col gap-1 pl-5"
        :class="b.ordered ? 'list-decimal' : 'list-disc'"
      >
        <li v-for="(i, k) in b.items" :key="k" :class="INDENT[Math.min(i.depth, 3)]">
          <NoteInlines :inlines="i.inlines" />
        </li>
      </component>
      <pre
        v-else-if="b.type === 'code'"
        class="bg-surface p-3 text-sm break-words whitespace-pre-wrap"
        >{{ b.text }}</pre>
      <div v-else-if="b.type === 'table'" class="overflow-x-auto">
        <table class="text-sm">
          <thead>
            <tr>
              <th
                v-for="(c, k) in b.head"
                :key="k"
                class="border-b border-border-strong px-2 py-1.5 text-left"
              >
                <NoteInlines :inlines="c" />
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, k) in b.rows" :key="k">
              <td v-for="(c, j) in r" :key="j" class="border-b border-border px-2 py-1.5 align-top">
                <NoteInlines :inlines="c" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <hr v-else class="border-border" />
    </template>
  </div>
</template>
