<script setup lang="ts">
import { computed, toRaw } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { materielDiff } from "../../../../domain/materiel";
import { splitParts } from "../../../../domain/note-parts";
import { draftMateriel, isProfilName, useMoi, type TextName } from "../../moi";
import { studioImageUrl, useStudioStore } from "../../store";

/** Colonne de droite de « Moi » : à quoi sert la note, ce que le changement entraîne. */
const store = useStudioStore();
const moi = useMoi();
const route = useRoute();

const note = computed(() => {
  const n = String(route.params.note ?? "");
  return route.name === "studio-moi-note" && isProfilName(n) ? n : null;
});
const studio = computed(() => (store.state ? toRaw(store.state).studio : null));

const diff = computed(() => {
  const n = moi.materielNote;
  if (note.value !== "materiel" || !n || n.error || !moi.materiel || !studio.value) return null;
  // Rien d'enregistré et rien de coché : le filtre n'est pas encore en marche.
  if (!n.present && !moi.isDirty("materiel")) return null;
  return materielDiff(n.data, draftMateriel(moi.materiel, n.data?.dehors ?? []), studio.value);
});
const unchanged = computed(
  () =>
    !!diff.value &&
    !(diff.value.lost.length + diff.value.gained.length + diff.value.seances.length),
);
const LISTS = [
  { key: "lost", title: "Exercices perdus" },
  { key: "gained", title: "Exercices gagnés" },
] as const;

const touched = computed(() => moi.objectifs?.rows.find((r) => r.key === moi.touched) ?? null);
const following = computed(() => moi.followers(touched.value?.id ?? null));

const parts = computed(() => {
  const n = note.value;
  if (!n || n === "materiel" || n === "objectifs") return [];
  const all = splitParts(moi.textNote(n as TextName)?.text ?? "").map((p, index) => ({
    index,
    title: p.title,
    level: p.level,
  }));
  const titled = all.filter((p) => p.title && p.level > 1);
  // Les avis se lisent du plus récent au plus ancien ; sans date en tête, à la fin.
  return n === "avis-soignants"
    ? titled
        .filter((p) => p.level === 2)
        .sort((a, b) => dateOf(b.title).localeCompare(dateOf(a.title)))
    : titled;
});
const dateOf = (title: string): string => /^\d{4}-\d{2}-\d{2}/.exec(title)?.[0] ?? "";
const go = (index: number) =>
  document.getElementById(`part-${index}`)?.scrollIntoView({ block: "start" });

const target = computed(() => {
  if (route.name !== "studio-conseil") return null;
  const c = studio.value?.conseils.find((x) => x.slug === route.params.slug);
  if (!c || !("exercice" in c.anchor)) return null;
  const slug = c.anchor.exercice;
  return studio.value?.exercises.find((e) => e.slug === slug) ?? null;
});

const WHY: Record<string, string> = {
  "points-faibles": "Le coach lit cette note avant de proposer.",
  contexte: "Ton quotidien : le coach en tient compte pour choisir les jours et les durées.",
  "historique-medical":
    "Pour toi et le coach. L'appli n'en tire rien et ne l'envoie pas au téléphone.",
  "avis-soignants":
    "Les mots du soignant, recopiés. Ils passent avant tout autre conseil ; l'appli n'en tire rien.",
};
const why = computed(() => {
  if (note.value) return WHY[note.value] ?? null;
  if (route.name === "studio-moi-notes")
    return "Le coach lit ces notes avant de proposer un programme ou une séance. Elles restent sur cet ordinateur : le téléphone ne les reçoit pas.";
  if (route.name === "studio-tests") return "Choisis un test à gauche pour le modifier.";
  if (route.name === "studio-conseils")
    return "Une consigne s'affiche au téléphone, sous l'exercice ou la séance qu'elle vise.";
  return null;
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <h2 class="flex h-12 shrink-0 items-center px-4 pr-9 font-semibold">
      {{
        note === "materiel"
          ? "Ce que ça change"
          : note === "objectifs"
            ? "Tests qui le suivent"
            : note === "avis-soignants"
              ? "Avis par date"
              : note
                ? "Dans cette note"
                : target
                  ? "Exercice visé"
                  : route.name === "studio-moi-notes"
                    ? "À quoi ça sert"
                    : "Aperçu"
      }}
    </h2>
    <div
      class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-10 [scrollbar-gutter:stable]"
      data-testid="moi-aside"
    >
      <p v-if="why" class="text-sm text-muted-foreground">{{ why }}</p>

      <template v-if="note === 'materiel'">
        <p v-if="!diff" class="text-sm text-muted-foreground">
          Tant que rien n'est enregistré, tous les exercices sont montrés.
        </p>
        <template v-else>
          <p v-if="unchanged" class="text-sm text-muted-foreground" data-testid="unchanged">
            Coche ou décoche du matériel : les exercices gagnés ou perdus s'affichent ici.
          </p>
          <section v-for="l in LISTS" v-show="diff[l.key].length" :key="l.key" :data-testid="l.key">
            <h3 class="font-semibold">{{ l.title }} · {{ diff[l.key].length }}</h3>
            <ul class="mt-1 text-sm">
              <li v-for="n in diff[l.key]" :key="n" class="py-0.5">{{ n }}</li>
            </ul>
          </section>
          <section v-show="diff.seances.length" data-testid="to-fix">
            <h3 class="font-semibold">Séances à corriger · {{ diff.seances.length }}</h3>
            <ul class="mt-1 flex flex-col gap-2 text-sm">
              <li v-for="s in diff.seances" :key="s.slug">
                <RouterLink
                  :to="{ name: 'studio-seance', params: { slug: s.slug } }"
                  class="inline-flex min-h-9 items-center font-semibold underline underline-offset-4"
                  >{{ s.title }}</RouterLink
                >
                <span v-for="m in s.missing" :key="m.step" class="block text-muted-foreground"
                  >{{ m.name }} : {{ m.missing.join(", ") }}</span
                >
              </li>
            </ul>
          </section>
        </template>
      </template>

      <template v-else-if="note === 'objectifs'">
        <p v-if="!touched" class="text-sm text-muted-foreground">
          Touche un objectif pour voir les tests qui le suivent.
        </p>
        <p v-else-if="following.length === 0" class="text-sm text-muted-foreground">
          Aucun test ne suit cet objectif.
        </p>
        <ul v-else data-testid="followers">
          <li v-for="r in following" :key="r.slug">
            <RouterLink
              :to="{ name: 'studio-test', params: { slug: r.slug } }"
              class="inline-flex min-h-9 items-center underline underline-offset-4"
              >{{ r.label }}</RouterLink
            >
          </li>
        </ul>
      </template>

      <ul v-else-if="parts.length" aria-label="Parties de la note" data-testid="toc">
        <li v-for="p in parts" :key="p.index">
          <button
            type="button"
            class="hover-tint min-h-9 w-full rounded-lg px-2 py-1 text-left text-sm"
            :class="p.level > 2 && 'pl-6 text-muted-foreground'"
            @click="go(p.index)"
          >
            {{ p.title }}
          </button>
        </li>
      </ul>

      <RouterLink
        v-if="target"
        :to="{ name: 'studio-exercise', params: { slug: target.slug } }"
        class="hover-tint flex items-center gap-3 rounded-xl border border-border p-2 font-semibold"
        data-testid="target"
      >
        <span class="size-16 shrink-0 rounded-lg bg-plate-paper p-1">
          <img
            v-if="target.postures[0]"
            :src="studioImageUrl(target, target.postures[0].image)"
            alt=""
            class="size-full object-contain"
          />
        </span>
        {{ target.name }}
      </RouterLink>
      <!-- Aperçu d'un test ou d'une consigne, posé par l'éditeur du centre. -->
      <div id="studio-aside" class="-mx-4" />
    </div>
  </div>
</template>
