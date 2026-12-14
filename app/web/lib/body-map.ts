import { MUSCLE_LABELS } from "../../domain/body";
import type { MuscleRole } from "../../domain/coverage";
import type { Muscle } from "../../domain/schema";

/**
 * Silhouette face / dos : dessin original, une moitié de 100 de large (x de 100 à 180), l'autre en
 * miroir autour de x = 100. Repérage des muscles de la liste, pas une planche d'anatomie.
 */
export type MuscleRoles = Partial<Record<Muscle, MuscleRole>>;

/** Zone d'un muscle ; `anchor` : départ du trait vers son nom (un muscle n'est nommé qu'une fois). */
export type BodyPart = { muscle: Muscle; d: string; anchor?: readonly [number, number] };

export const BODY_HALF =
  "M100 10C111 10 117 19 117 31C117 41 113 48 109 52L109.5 62C118 70 130 71 139 75C149 79 154 88 154 100C155 118 159 132 162 150C167 168 170 185 172 200C176 208 178 218 174 226C170 231 164 228 163 220C162 212 160 207 159 201C154 186 149 170 146 153C143 138 139 124 137 110C136 128 130 146 128 164C130 180 137 192 138 210C140 240 134 270 130 298C133 318 131 345 122 372C120 382 120 390 121 396C126 402 129 408 126 411L108 411C106 404 108 394 108 386C105 360 104 335 107 312C108 300 106 285 104 265C103 250 102 235 100 222";
const DELTOID = "M129 74C143 75 152 84 153 101C148 104 142 104 138 101C137 90 134 82 129 74Z";
const ARM =
  "M139 105C144 107 150 106 154 104C156 120 159 134 161 148C156 152 150 152 147 150C144 134 140 120 139 105Z";

export const FRONT: readonly BodyPart[] = [
  { muscle: "epaules", d: DELTOID, anchor: [147, 88] },
  { muscle: "bras", d: ARM, anchor: [151, 128] },
  {
    muscle: "poitrine",
    d: "M101.500 80C112 74 124 75 130 80C135 88 137 98 135 106C127 115 112 115 101.500 108Z",
    anchor: [120, 92],
  },
  {
    muscle: "ventre",
    d: "M101.500 114C109 117 113 118 117 118C118 140 117 165 114 185C110 196 105 204 101.500 208Z",
    anchor: [108, 150],
  },
  {
    muscle: "flancs",
    d: "M120 118C126 116 131 113 134 111C133 130 127 146 125 164C126 173 129 180 131 186C127 187 121 186 117 184C120 165 121 140 120 118Z",
    anchor: [126, 135],
  },
  {
    muscle: "flechisseurs-hanche",
    d: "M117 189C123 190 130 191 134 192C133 200 126 210 116 218C111 219 107 216 104 211C109 205 114 198 117 189Z",
    anchor: [122, 200],
  },
  {
    muscle: "adducteurs",
    d: "M103 219C107 222 112 223 116 222C116 240 113 262 109 280C106 262 103 240 103 219Z",
    anchor: [109, 240],
  },
  {
    muscle: "avant-cuisses",
    d: "M120 220C128 213 134 205 136 200C139 230 134 265 128 292C123 297 116 296 112 291C117 268 120 245 120 220Z",
    anchor: [127, 250],
  },
];

export const BACK: readonly BodyPart[] = [
  { muscle: "epaules", d: DELTOID },
  { muscle: "bras", d: ARM },
  { muscle: "nuque", d: "M101 46L107 52L108 63C107 67 104 71 101 73Z", anchor: [105, 60] },
  {
    muscle: "haut-du-dos",
    d: "M101 76C106 74 110 69 113 67C118 71 124 73 127 76C133 84 135 95 136 106C134 122 129 135 126 146C116 140 107 134 101 127Z",
    anchor: [120, 100],
  },
  {
    muscle: "bas-du-dos",
    d: "M101 132C108 138 117 144 125 150C125 165 127 176 130 184C120 182 108 184 101 191Z",
    anchor: [112, 160],
  },
  {
    muscle: "fessiers",
    d: "M101 196C110 188 124 187 133 189C139 205 138 222 133 232C122 240 108 238 101 228Z",
    anchor: [120, 210],
  },
  {
    muscle: "ischios",
    d: "M104 240C114 243 126 241 135 236C136 258 132 280 128 296C122 299 113 299 109 296C108 278 105 258 104 240Z",
    anchor: [120, 265],
  },
  {
    muscle: "mollets",
    d: "M108 306C115 303 124 303 130 306C132 325 128 346 121 364C117 367 112 366 110 362C106 344 105 325 108 306Z",
    anchor: [119, 332],
  },
];

/** Noms trop longs pour la marge du dessin. */
const SHORT: Partial<Record<Muscle, string>> = {
  "avant-cuisses": "avant cuisses",
  "flechisseurs-hanche": "fléch. hanche",
};

export type MapLabel = {
  muscle: Muscle;
  text: string;
  role: MuscleRole;
  x: number;
  y: number;
  /** Hauteur du nom : celle du muscle, descendue s'il toucherait le nom du dessus. */
  textY: number;
};

/** Noms des muscles travaillés d'une face, de haut en bas, espacés d'au moins `gap`. */
export function mapLabels(
  parts: readonly BodyPart[],
  roles: MuscleRoles,
  side: "left" | "right",
  gap: number,
): MapLabel[] {
  return parts
    .flatMap(({ muscle, anchor }) => {
      const role = roles[muscle];
      if (!role || !anchor) return [];
      const [x, y] = anchor;
      const text = SHORT[muscle] ?? MUSCLE_LABELS[muscle];
      return [{ muscle, text, role, x: side === "left" ? 200 - x : x, y, textY: y }];
    })
    .sort((a, b) => a.y - b.y)
    .reduce<MapLabel[]>((placed, l) => {
      const above = placed.at(-1);
      return [...placed, { ...l, textY: above ? Math.max(l.y, above.textY + gap) : l.y }];
    }, []);
}
