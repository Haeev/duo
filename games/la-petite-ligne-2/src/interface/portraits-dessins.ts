/**
 * Les portraits dessinés du démarrage (SVG en texte), dans un lot à part chargé par
 * `loadStartPortraits()` de `portrait.ts`: ils ne pèsent plus sur l'analyse du lot principal au
 * démarrage, et se chargent pendant celui des modèles. Ceux qu'on ne rencontre que dans un lieu à
 * lots n'y sont pas (`outils/lots-lieux.ts`).
 */
import drawings from 'virtual:lots/portraits';

/** Texte de chaque portrait, par chemin de fichier. */
export const DRAWN_PORTRAITS: Readonly<Record<string, string>> = drawings;
