/**
 * L'outil qui publie les sons sur le tableau de bord du client, en contrôle seul (`--verifier`):
 * rien n'est encodé ni écrit. Un son ajouté au jeu sans son nom ni sa phrase se voit ici.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const DOSSIER = fileURLToPath(new URL('../tableau-de-bord/', import.meta.url));
const SONS = path.join(DOSSIER, 'sons');

interface Son {
  readonly id: string;
  readonly nom: string;
  readonly ou: string;
}

const etat = (): readonly string[] =>
  readdirSync(SONS)
    .sort()
    .map((nom) => `${nom} ${String(statSync(path.join(SONS, nom)).mtimeMs)}`);

describe('publier-sons --verifier', () => {
  it('chaque son du jeu a son nom et sa phrase, et rien n’est écrit', () => {
    const avant = etat();
    const run = spawnSync(
      process.execPath,
      [path.join(DOSSIER, 'outils', 'publier-sons.mjs'), '--verifier'],
      { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
    );
    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
    expect(etat()).toEqual(avant);

    const sons = new Map((JSON.parse(run.stdout) as readonly Son[]).map((son) => [son.id, son]));
    expect(sons.size).toBeGreaterThan(150);
    // Le public d'une règle sans `audience` (le défaut du jeu: les deux joueurs) reste dit (EJ03).
    expect(sons.get('effet-geste-hache')?.ou).toMatch(/Les deux joueurs l'entendent/);
    // Un son privé ne dit pas la même chose.
    expect(sons.get('effet-refus')?.ou).not.toMatch(/Les deux joueurs l'entendent/);
  }, 30_000);
});
