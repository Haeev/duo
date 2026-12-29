/**
 * Textes de licence livrés avec le jeu (`CREDITS.md`): polices (OFL) et banque de sons (MIT). Les
 * nommer ici suffit à les mettre dans le paquet construit. Personne ne les lit en jeu.
 */
export const LICENCES: Readonly<Record<string, string>> = import.meta.glob<string>(
  './licences/*.txt',
  { query: '?url', import: 'default', eager: true },
);
