import type { DayItem, Exercise, Seance } from "../../domain/schema";
import { activityCover, seanceCover } from "../lib/covers";
import { postureUrl } from "./preview";

/** L'image d'un élément du plan : celle choisie dans la note de séance d'abord, sinon la couverture. */
export function itemImage(
  item: DayItem,
  lists: { seances: readonly Seance[]; exercises: readonly Exercise[] },
  errors: readonly string[] = [],
): string | null {
  if (!("seance" in item)) return activityCover(item.activity);
  const seance = lists.seances.find((s) => s.slug === item.seance);
  if (!seance) return null;
  const own = lists.exercises.find((e) => e.slug === seance.plan?.image);
  return (own && postureUrl(errors, own)) ?? seanceCover(seance);
}
