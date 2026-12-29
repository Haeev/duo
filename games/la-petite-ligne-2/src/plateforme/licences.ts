/**
 * Textes de licence livrés avec le jeu (`CREDITS.md`): polices (OFL) et banque de sons. Les nommer
 * ici suffit à les mettre dans le paquet construit. Personne ne les lit en jeu.
 */
export const LICENCES: Readonly<Record<string, string>> = import.meta.glob<string>(
  ['../interface/polices/OFL-*.txt', '../../assets/commun/son/LICENCE-*.txt'],
  { query: '?url', import: 'default', eager: true },
);
