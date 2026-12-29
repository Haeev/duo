/**
 * Lecture sous Node: les fichiers de `donnees/` (chargés par le chargeur et les schémas du jeu,
 * sans second schéma) et les réglages de l'analyse (`donnees-src/analyse/regles.json`).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContent, type Content } from '../../src/donnees/charger.ts';
// Les outils lisent tous les lieux d'un coup: leurs systèmes sont là d'office (ADR 0031).
import '../../src/simulation/noyau/systemes-de-lieu-tous.ts';
import { lireReglages, type Reglages } from './regles.ts';

/** Dossier du jeu (`games/la-petite-ligne-2`). */
export const PAQUET = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function lister(dossier: string, out: string[]): string[] {
  for (const nom of readdirSync(dossier)) {
    const chemin = path.join(dossier, nom);
    if (statSync(chemin).isDirectory()) lister(chemin, out);
    else if (nom.endsWith('.json')) out.push(chemin);
  }
  return out;
}

/** Les fichiers de `donnees/`, par chemin relatif (barres obliques, comme `DATA_FILES`). */
export function lireFichiers(paquet: string = PAQUET): Record<string, unknown> {
  const racine = path.join(paquet, 'donnees');
  const files: Record<string, unknown> = {};
  for (const chemin of lister(racine, []))
    files[path.relative(racine, chemin).split(path.sep).join('/')] = JSON.parse(
      readFileSync(chemin, 'utf8'),
    ) as unknown;
  return files;
}

export function chargerContenu(paquet: string = PAQUET): Content {
  return loadContent(lireFichiers(paquet));
}

export const CHEMIN_REGLAGES = path.join('donnees-src', 'analyse', 'regles.json');

export function chargerReglages(paquet: string = PAQUET): Reglages {
  const chemin = path.join(paquet, CHEMIN_REGLAGES);
  return lireReglages(JSON.parse(readFileSync(chemin, 'utf8')) as unknown, CHEMIN_REGLAGES);
}
