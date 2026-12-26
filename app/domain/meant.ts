/**
 * Clés « C'est voulu » d'un plan : elles finissent par leur semaine (`…:s3`) et la suivent, pour ne
 * jamais taire un avis que l'utilisateur n'a pas vu.
 */
const weekOf = (key: string): number | null => {
  const m = /:s(\d+)$/.exec(key);
  return m ? Number(m[1]) : null;
};

/** Les semaines après `week` sont remplacées : leurs clés partent. */
export const meantUntil = (keys: string[], week: number): string[] =>
  keys.filter((k) => (weekOf(k) ?? 0) <= week);

/**
 * Durée changée d'une semaine, comme `addWeek` et `removeWeek` : la dernière semaine reste la
 * dernière ; la semaine ajoutée n'a rien de voulu, celle qui part emporte ses clés.
 */
export const meantAfterResize = (keys: string[], from: number, to: number): string[] =>
  from === to
    ? keys
    : keys.flatMap((k) => {
        const week = weekOf(k);
        if (week === from) return [k.replace(/:s\d+$/, `:s${to}`)];
        return week === null || week < Math.min(from, to) ? [k] : [];
      });
