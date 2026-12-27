<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { ArrowDown, ArrowUp, Plus, X } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { OBJECTIFS_PATH } from "../../../../domain/profil";
import { groupRows, moveInGroup, newRow, useMoi, type ObjectifRow } from "../../moi";
import MoiHead from "./MoiHead.vue";
import Unreadable from "./Unreadable.vue";

const moi = useMoi();
const note = computed(() => moi.objectifsNote);
const rows = computed(() => moi.objectifs?.rows ?? []);
/** Objectif dont on demande s'il faut vraiment le retirer. */
const asking = ref<number | null>(null);
const list = ref<HTMLElement | null>(null);
/** La ligne ouverte en champ ; les autres se lisent. */
const opened = ref<number | null>(null);

/** Numéro tel qu'on le lit : prioritaires d'abord. `first` / `last` : bornes de son groupe. */
const items = computed(() => {
  let n = 0;
  return groupRows(rows.value).flatMap((g) => [
    { key: g.title, title: g.title, row: null },
    ...g.rows.map((row, i) => ({
      key: row.key,
      row,
      n: ++n,
      first: i === 0,
      last: i === g.rows.length - 1,
    })),
  ]);
});

const blocked = computed(() =>
  rows.value.length === 0
    ? "Garde au moins un objectif."
    : rows.value.some((r) => !r.texte.trim())
      ? "Un objectif est vide."
      : null,
);
const within = (key: number, selector: string) =>
  void nextTick(() =>
    list.value?.querySelector<HTMLElement>(`[data-row="${key}"] ${selector}`)?.focus(),
  );
function open(key: number): void {
  opened.value = key;
  asking.value = null;
  moi.touched = key;
  within(key, "textarea");
}
function close(key: number): void {
  opened.value = null;
  asking.value = null;
  within(key, "[data-testid=open-row]");
}
function add(): void {
  if (!moi.objectifs) return;
  const row = newRow();
  moi.objectifs.rows.push(row);
  open(row.key);
}
function move(key: number, by: -1 | 1): void {
  moi.objectifs!.rows = moveInGroup(moi.objectifs!.rows, key, by);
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
      label="Objectifs"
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
      <ul class="flex max-w-3xl flex-col">
        <li
          v-for="item in items"
          :key="item.key"
          :data-row="item.row?.key"
          @focusin="item.row && (moi.touched = item.row.key)"
        >
          <h2 v-if="!item.row" class="mt-6 mb-1 text-lg font-bold in-first:mt-0">
            {{ item.title }}
          </h2>
          <button
            v-else-if="opened !== item.row.key"
            type="button"
            class="hover-tint grid min-h-14 w-full grid-cols-[2rem_minmax(0,1fr)] items-baseline rounded-xl border border-transparent py-2.5 text-left"
            data-testid="open-row"
            @click="open(item.row.key)"
          >
            <span class="pl-2 font-bold tabular-nums text-muted-foreground" aria-hidden="true">{{
              item.n
            }}</span>
            <span class="min-w-0">
              <span v-if="item.row.texte.trim()" class="block font-semibold">{{
                item.row.texte
              }}</span>
              <span v-else class="block font-semibold text-state-caution">Objectif vide</span>
              <span v-if="item.row.indicateur" class="block text-sm text-muted-foreground"
                >Je le verrai : {{ item.row.indicateur }}</span
              >
            </span>
          </button>
          <div
            v-else
            class="my-1 grid grid-cols-[2rem_minmax(0,1fr)] rounded-2xl border border-accent py-3 pr-3"
            @keydown.esc="close(item.row.key)"
          >
            <span class="pt-2.5 pl-2 leading-6 font-bold tabular-nums" aria-hidden="true">{{
              item.n
            }}</span>
            <div class="flex items-start gap-2">
              <label class="min-w-0 flex-1">
                <span class="sr-only">Objectif {{ item.n }}</span>
                <textarea
                  v-model="item.row.texte"
                  rows="1"
                  class="field-sizing-content block min-h-11 w-full resize-none rounded-xl border border-border-strong bg-background px-3 py-2 text-base font-semibold text-foreground"
                  data-field="texte"
                />
              </label>
              <div class="flex shrink-0">
                <button
                  type="button"
                  :class="icon"
                  :disabled="item.first"
                  :aria-label="`Monter l'objectif ${item.n}`"
                  @click="move(item.row.key, -1)"
                >
                  <ArrowUp class="size-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  :class="icon"
                  :disabled="item.last"
                  :aria-label="`Descendre l'objectif ${item.n}`"
                  @click="move(item.row.key, 1)"
                >
                  <ArrowDown class="size-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  :class="icon"
                  :disabled="rows.length === 1"
                  :title="rows.length === 1 ? 'Garde au moins un objectif' : undefined"
                  :aria-label="`Retirer l'objectif ${item.n}`"
                  data-testid="remove"
                  @click="remove(item.row)"
                >
                  <X class="size-5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <label class="col-start-2 mt-3 block text-sm text-muted-foreground">
              Comment je le verrai
              <textarea
                v-model="item.row.indicateur"
                rows="1"
                class="field-sizing-content mt-1 block min-h-11 w-full resize-none rounded-xl border border-border-strong bg-background px-3 py-2 text-base text-foreground"
                data-field="indicateur"
                @keydown.enter.prevent
              />
            </label>
            <div class="col-start-2 mt-2 flex items-center justify-between gap-3">
              <label class="inline-flex min-h-9 cursor-pointer items-center gap-2.5">
                <input
                  v-model="item.row.prioritaire"
                  type="checkbox"
                  class="size-5 accent-primary"
                  @change="within(item.row.key, 'input[type=checkbox]')"
                />
                Prioritaire
              </label>
              <Button variant="ghost" data-testid="close-row" @click="close(item.row.key)">
                Fermer
              </Button>
            </div>
            <div
              v-if="asking === item.row.key"
              role="alert"
              class="col-start-2 mt-3 rounded-xl bg-surface-2 p-3"
              data-testid="ask-remove"
            >
              <p>
                Suivi par {{ names(item.row) }}. Le retirer d'ici et de
                {{ moi.followers(item.row.id).length > 1 ? "ces tests" : "ce test" }} ?
              </p>
              <div class="mt-2 flex gap-2">
                <Button variant="outline" data-testid="sure" @click="remove(item.row, true)"
                  >Retirer</Button
                >
                <Button variant="ghost" @click="asking = null">Garder</Button>
              </div>
            </div>
          </div>
        </li>
      </ul>
      <button
        type="button"
        class="hover-tint mt-3 flex h-11 w-full max-w-3xl items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong text-sm font-semibold"
        data-testid="add-objectif"
        @click="add"
      >
        <Plus class="size-4" aria-hidden="true" /> Ajouter un objectif
      </button>
      <label class="mt-8 block max-w-3xl">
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
