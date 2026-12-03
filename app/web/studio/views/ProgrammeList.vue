<script setup lang="ts">
import { computed, toRaw } from "vue";
import { RouterLink } from "vue-router";
import { Button } from "@/components/ui/button";
import { pickActiveProgramme } from "../../../domain/programme";
import CarryDialog from "../components/CarryDialog.vue";
import InvalidNote from "../components/InvalidNote.vue";
import StudioPage from "../components/StudioPage.vue";
import { programmePath, studioClock } from "../programme";
import { useStudioStore } from "../store";
import { ddmmyyyy, errorsFor } from "../text";

const store = useStudioStore();
const today = studioClock.today();

const programmes = computed(() => {
  const all = store.state ? toRaw(store.state).studio.programmes : [];
  const active = pickActiveProgramme(all, today)?.slug;
  return [...all]
    .sort((a, b) => b.start.localeCompare(a.start))
    .map((p) => ({
      ...p,
      active: p.slug === active,
      errors: errorsFor(store.state!.errors, programmePath(p.slug)).length,
    }));
});

const invalid = computed(() =>
  (store.state?.invalid ?? []).filter((i) => i.path.startsWith("data/programmes/")),
);
</script>

<template>
  <StudioPage title="Programmes" summary="Le plus récent en tête ; le programme actif est marqué.">
    <template #head>
      <Button as-child>
        <RouterLink to="/studio/programmes/_nouveau">Nouveau programme</RouterLink>
      </Button>
    </template>

    <p v-if="!store.state" class="text-sm text-muted-foreground">Chargement…</p>
    <p v-else-if="programmes.length === 0" class="text-sm text-muted-foreground">
      Aucun programme.
    </p>
    <ul class="flex flex-col divide-y divide-border" data-testid="programmes">
      <li v-for="p in programmes" :key="p.slug" class="flex flex-col gap-2 py-3">
        <div class="flex items-center gap-3">
          <RouterLink :to="`/studio/programmes/${p.slug}`" class="flex-1">
            <span class="font-medium">{{ p.name }}</span>
            <span
              v-if="p.active"
              class="ml-2 rounded-md border border-primary px-2 text-sm"
              data-testid="active"
            >
              actif
            </span>
            <span class="block text-sm text-muted-foreground">
              début {{ ddmmyyyy(p.start) }} · {{ p.weeks }} semaine(s) · {{ p.blocks.length }}
              bloc(s)
            </span>
          </RouterLink>
          <span
            v-if="p.errors"
            class="rounded-md border border-destructive px-2 text-sm text-destructive"
          >
            {{ p.errors }} erreur(s)
          </span>
          <Button as-child variant="outline">
            <RouterLink :to="`/studio/programmes/_nouveau?suite=${p.slug}`">
              Nouveau à la suite
            </RouterLink>
          </Button>
        </div>
        <CarryDialog :slug="p.slug" />
      </li>
    </ul>

    <template v-if="invalid.length && store.state">
      <h2 class="font-semibold">Notes invalides</h2>
      <InvalidNote v-for="n in invalid" :key="n.path" :note="n" :root="store.state.root" />
    </template>
  </StudioPage>
</template>
