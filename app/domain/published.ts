import { z } from "zod";

/**
 * Date des dernières données envoyées au téléphone, publiée dans une branche à part du dépôt public :
 * l'appli la lit pour savoir s'il faut importer. Une date et une heure, jamais rien d'autre.
 */
export const PUBLISHED_BRANCH = "version";
export const PUBLISHED_FILE = "version.json";
export const PUBLISHED_URL = `https://raw.githubusercontent.com/jeromeabel/sport-studio/${PUBLISHED_BRANCH}/${PUBLISHED_FILE}`;

export const Published = z.strictObject({ compiledAt: z.iso.datetime() });

export const publishedText = (compiledAt: string): string =>
  `${JSON.stringify(Published.parse({ compiledAt }))}\n`;
