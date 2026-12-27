<script setup lang="ts">
import { computed, toRaw } from "vue";
import { materielDiff, type Item } from "../../../../domain/materiel";
import { draftMateriel, ITEMS, useMoi } from "../../moi";
import { useStudioStore } from "../../store";

/** Volet « Matériel » : ce qu'il y a chez soi et dehors, et ce que le changement entraîne. */
const moi = useMoi();
const store = useStudioStore();
const PLACES = [
  { key: "interieur", label: "Chez moi" },
  { key: "exterieur", label: "Dehors" },
] as const;
function toggle(place: "interieur" | "exterieur", item: Item): void {
  const d = moi.materiel;
  if (!d) return;
  d[place] = d[place].includes(item) ? d[place].filter((i) => i !== item) : [...d[place], item];
}
const diff = computed(() => {
  const n = moi.materielNote;
  if (!n || !moi.materiel || !store.state || !moi.isDirty("materiel")) return null;
  return materielDiff(
    n.data,
    draftMateriel(moi.materiel, n.data?.dehors ?? []),
    toRaw(store.state).studio,
  );
});
const LISTS = [
  { key: "lost", title: "Exercices perdus" },
  { key: "gained", title: "Exercices gagnés" },
] as const;
</script>

<template>
  <div v-if="moi.materiel" class="form" data-testid="materiel-form">
    <p v-if="!moi.materielNote?.present">
      Rien n'est encore décrit : tous les exercices sont montrés.
    </p>
    <table class="w-full">
      <thead>
        <tr class="text-sm text-muted-foreground">
          <th class="text-left font-normal">Objet</th>
          <th v-for="p in PLACES" :key="p.key" class="w-24 font-normal">{{ p.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="i in ITEMS" :key="i.id" class="border-b border-border">
          <th scope="row" class="text-left font-semibold">{{ i.label }}</th>
          <td v-for="p in PLACES" :key="p.key">
            <label class="hover-tint grid h-10 cursor-pointer place-items-center rounded-lg">
              <input
                type="checkbox"
                class="size-5 accent-primary"
                :checked="moi.materiel[p.key].includes(i.id)"
                :aria-label="`${i.label}, ${p.label.toLowerCase()}`"
                :data-item="`${p.key}:${i.id}`"
                @change="toggle(p.key, i.id)"
              />
            </label>
          </td>
        </tr>
      </tbody>
    </table>
    <label class="field">
      <span class="field-name">Remarques, pour toi et le coach</span>
      <textarea v-model="moi.materiel.body" rows="4" data-testid="body" />
    </label>
    <div v-if="diff" class="grid gap-4" data-testid="materiel-diff">
      <section v-for="l in LISTS" v-show="diff[l.key].length" :key="l.key" :data-testid="l.key">
        <h3 class="font-semibold">{{ l.title }} · {{ diff[l.key].length }}</h3>
        <p>{{ diff[l.key].join(", ") }}</p>
      </section>
      <section v-show="diff.seances.length" data-testid="to-fix">
        <h3 class="font-semibold">Séances à corriger · {{ diff.seances.length }}</h3>
        <ul>
          <li v-for="s in diff.seances" :key="s.slug">
            {{ s.title }}
            <span v-for="m in s.missing" :key="m.step" class="block text-muted-foreground"
              >{{ m.name }} : {{ m.missing.join(", ") }}</span
            >
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
