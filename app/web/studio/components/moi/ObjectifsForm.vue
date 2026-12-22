<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { ArrowDown, ArrowUp, Plus, X } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { OBJECTIFS_PATH } from "../../../../domain/profil";
import { newRow, useMoi, type ObjectifRow } from "../../moi";
import MoiHead from "./MoiHead.vue";
import Unreadable from "./Unreadable.vue";

const moi = useMoi();
const note = computed(() => moi.objectifsNote);
const rows = computed(() => moi.objectifs?.rows ?? []);
/** Objectif dont on demande s'il faut vraiment le retirer. */
const asking = ref<number | null>(null);
const list = ref<HTMLElement | null>(null);

const blocked = computed(() =>
  rows.value.length === 0
    ? "Garde au moins un objectif."
    : rows.value.some((r) => !r.texte.trim())
      ? "Un objectif est vide."
      : null,
);
const focusRow = (key: number) =>
  void nextTick(() =>
    list.value?.querySelector<HTMLElement>(`[data-row="${key}"] textarea`)?.focus(),
  );
function add(): void {
  if (!moi.objectifs) return;
  const row = newRow();
  moi.objectifs.rows.push(row);
  moi.touched = row.key;
  focusRow(row.key);
}
function move(i: number, by: -1 | 1): void {
  const r = moi.objectifs!.rows;
  [r[i], r[i + by]] = [r[i + by]!, r[i]!];
}
function remove(row: ObjectifRow, sure = false): void {
  moi.touched = row.key;
  if (!sure && moi.followers(row.id).length > 0) {
    asking.value = row.key;
    return;
  }
  asking.value = null;
  moi.objectifs!.rows = moi.objectifs!.rows.filter((r) => r.key !== row.key);
  moi.touched = null;
}
const names = (row: ObjectifRow) =>
  moi
    .followers(row.id)
    .map((r) => `« ${r.label} »`)
    .join(", ");
const save = () => !blocked.value && moi.save("objectifs", "Objectifs enregistrés.");
const icon = "hover-tint grid size-9 place-items-center rounded-lg disabled:opacity-40";
</script>

<template>
  <div class="flex h-full flex-col">
    <MoiHead
      name="objectifs"
      summary="Ce que tu vises, avec tes mots. Le coach part de là."
      :saves="!note?.error"
      :blocked
      @save="save"
    />
    <Unreadable v-if="note?.error" :path="OBJECTIFS_PATH" />
    <div
      v-else-if="moi.objectifs && note"
      ref="list"
      class="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-24"
      data-testid="objectifs-form"
    >
      <ol class="flex max-w-2xl flex-col gap-3">
        <li
          v-for="(r, i) in rows"
          :key="r.key"
          class="rounded-2xl border p-4"
          :class="moi.touched === r.key ? 'border-accent' : 'border-border'"
          :data-row="r.key"
          @focusin="moi.touched = r.key"
        >
          <div class="flex items-start gap-2">
            <label class="min-w-0 flex-1 text-sm text-muted-foreground">
              Objectif {{ i + 1 }}
              <textarea
                v-model="r.texte"
                rows="2"
                class="mt-1 block w-full rounded-xl border border-border-strong bg-background px-3 py-2 text-base font-semibold text-foreground"
                data-field="texte"
              />
            </label>
            <div class="flex shrink-0">
              <button
                type="button"
                :class="icon"
                :disabled="i === 0"
                :aria-label="`Monter l'objectif ${i + 1}`"
                @click="move(i, -1)"
              >
                <ArrowUp class="size-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                :class="icon"
                :disabled="i === rows.length - 1"
                :aria-label="`Descendre l'objectif ${i + 1}`"
                @click="move(i, 1)"
              >
                <ArrowDown class="size-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                :class="icon"
                :disabled="rows.length === 1"
                :title="rows.length === 1 ? 'Garde au moins un objectif' : undefined"
                :aria-label="`Retirer l'objectif ${i + 1}`"
                data-testid="remove"
                @click="remove(r)"
              >
                <X class="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>
          <label class="mt-3 block text-sm text-muted-foreground">
            Comment je le verrai
            <input
              v-model="r.indicateur"
              class="mt-1 block h-11 w-full rounded-xl border border-border-strong bg-background px-3 text-base text-foreground"
              data-field="indicateur"
            />
          </label>
          <label class="mt-2 inline-flex min-h-9 cursor-pointer items-center gap-2.5">
            <input v-model="r.prioritaire" type="checkbox" class="size-5 accent-primary" />
            Prioritaire
          </label>
          <div
            v-if="asking === r.key"
            role="alert"
            class="mt-3 rounded-xl bg-surface-2 p-3"
            data-testid="ask-remove"
          >
            <p>
              Suivi par {{ names(r) }}. Le retirer d'ici et de
              {{ moi.followers(r.id).length > 1 ? "ces tests" : "ce test" }} ?
            </p>
            <div class="mt-2 flex gap-2">
              <Button variant="outline" data-testid="sure" @click="remove(r, true)">Retirer</Button>
              <Button variant="ghost" @click="asking = null">Garder</Button>
            </div>
          </div>
        </li>
      </ol>
      <button
        type="button"
        class="hover-tint mt-3 flex h-11 w-full max-w-2xl items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong text-sm font-semibold"
        data-testid="add-objectif"
        @click="add"
      >
        <Plus class="size-4" aria-hidden="true" /> Ajouter un objectif
      </button>
      <label class="mt-8 block max-w-2xl">
        <span class="font-semibold">Remarques</span>
        <textarea
          v-model="moi.objectifs.body"
          rows="6"
          class="mt-2 w-full rounded-xl border border-border-strong bg-background p-3"
          data-testid="body"
        />
      </label>
    </div>
  </div>
</template>
