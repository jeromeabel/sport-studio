<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { Button } from "@/components/ui/button";
import type { ProfilName } from "../../api";
import { noteLabel, useMoi } from "../../moi";

/** En-tête d'une note : la ligne du bas, toujours réservée, porte conflit et erreur. */
const props = defineProps<{
  name: ProfilName;
  summary: string;
  /** Bouton « Enregistrer » ; une note de texte enregistre dans la partie ouverte. */
  saves?: boolean;
  /** Ce qui empêche d'enregistrer, en mots. */
  blocked?: string | null;
}>();
const emit = defineEmits<{ save: [] }>();
const moi = useMoi();
const dirty = computed(() => moi.isDirty(props.name));
const error = computed(() => moi.errors[props.name]);
const link = "min-h-9 shrink-0 font-semibold whitespace-nowrap underline underline-offset-4";
</script>

<template>
  <header
    class="flex h-[116px] shrink-0 items-center gap-4 border-b border-border px-6"
    data-testid="moi-head"
  >
    <div class="min-w-0 flex-1">
      <h1 class="truncate text-2xl font-bold">{{ noteLabel(name) }}</h1>
      <p class="truncate text-muted-foreground" :title="summary">{{ summary }}</p>
      <div class="flex h-9 min-w-0 items-center gap-3 text-sm" data-testid="moi-line">
        <template v-if="moi.conflicts[name]">
          <span role="alert" class="min-w-0 truncate text-state-caution"
            >La note a changé ailleurs.</span
          >
          <button type="button" :class="link" data-testid="reload" @click="moi.load(name, true)">
            Recharger (perd ce que tu viens d'écrire)
          </button>
        </template>
        <template v-else-if="error">
          <span role="alert" class="min-w-0 truncate text-destructive" :title="error.text">{{
            error.text
          }}</span>
          <RouterLink
            v-for="slug in error.propositions ?? []"
            :key="slug"
            :to="{ name: 'studio-proposition', params: { slug } }"
            class="inline-flex items-center"
            :class="link"
            >Voir l'idée</RouterLink
          >
        </template>
        <template v-else-if="saves && dirty && !moi.saving">
          <span v-if="blocked" class="min-w-0 truncate text-state-caution">{{ blocked }}</span>
          <button type="button" :class="link" data-testid="cancel" @click="moi.cancel(name)">
            Annuler les changements
          </button>
        </template>
      </div>
    </div>
    <Button
      v-if="saves"
      :variant="dirty ? 'default' : 'outline'"
      class="h-11 w-32 shrink-0 rounded-full"
      :aria-disabled="!dirty || !!blocked || moi.saving || !!moi.conflicts[name]"
      data-testid="save"
      @click="emit('save')"
    >
      {{ moi.saving ? "Enregistre…" : dirty ? "Enregistrer" : "Enregistré" }}
    </Button>
  </header>
</template>
