// `pnpm analyser quetes` sur un lieu qui a ses systèmes (foule, tramway; ADR 0031): l'outil lit le
// contenu comme le jeu. Lancé dans un vrai Node, car les essais chargent déjà tous les systèmes
// (`aides.ts`) et cacheraient l'oubli. Hautefonte entière, montée dans un paquet à part.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fabriquer, livrer } from '../outils/lieu/chaine';
import { chargerContexte, dossierPlan, lirePlan, PAQUET } from '../outils/lieu/source';
import { missingSheets, staleSheets } from '../outils/lots-lieux';

const VILLE = 'hautefonte';

describe('outils d’analyse et lieu à systèmes', () => {
  let paquet: string;

  beforeAll(async () => {
    paquet = mkdtempSync(path.join(tmpdir(), 'duo-analyse-'));
    for (const dossier of ['donnees', 'donnees-src'])
      cpSync(path.join(PAQUET, dossier), path.join(paquet, dossier), { recursive: true });
    const { fichiers } = await fabriquer(lirePlan(dossierPlan(VILLE)), chargerContexte(VILLE));
    livrer(VILLE, paquet, fichiers, true);
    const source = path.join(paquet, 'donnees-src', 'lieux', VILLE);
    const lieu = path.join(paquet, 'donnees', 'lieux', VILLE);
    cpSync(source, lieu, {
      recursive: true,
      filter: (file) => !/[\\/](plan|foule\.json|lot\.json|README\.md)$/.test(file),
    });
    cpSync(path.join(source, 'lieu-du-jeu.json'), path.join(lieu, 'lieu.json'));
    rmSync(path.join(lieu, 'lieu-du-jeu.json'));
  }, 60_000);
  afterAll(() => {
    rmSync(paquet, { recursive: true, force: true });
  });

  /** Lance ce module dans Node, comme les commandes `pnpm`. */
  function lancer(script: string): { readonly code: number | null; readonly dit: string } {
    const file = path.join(paquet, 'essai.mjs');
    const outil = (nom: string): string =>
      JSON.stringify(pathToFileURL(path.join(PAQUET, 'outils', 'analyse', nom)).href);
    writeFileSync(
      file,
      `const { installerCrochets } = await import(${outil('crochets.ts')});
installerCrochets();
const { chargerContenu, chargerReglages } = await import(${outil('donnees.ts')});
const { analyserQuetes } = await import(${outil('index.ts')});
const paquet = ${JSON.stringify(paquet)};
${script}`,
    );
    const { status, stdout, stderr } = spawnSync(process.execPath, [file], { encoding: 'utf8' });
    return { code: status, dit: stdout + stderr };
  }

  it('Hautefonte montée en entier se lit et s’analyse, toutes ses suites comprises', () => {
    expect(missingSheets(paquet, VILLE)).toEqual([]);
    expect(staleSheets(paquet, VILLE)).toEqual([]);
    const { code, dit } = lancer(`
const contenu = chargerContenu(paquet);
const releve = analyserQuetes(contenu, '${VILLE}', null, chargerReglages(paquet));
process.stdout.write(JSON.stringify({ suites: Object.keys(contenu.places['${VILLE}'].quests), constats: releve.constats.length }));`);
    expect(dit).not.toContain('données invalides');
    expect(code, dit).toBe(0);
    const { suites } = JSON.parse(dit) as { suites: string[] };
    expect(suites).toContain('le-bureau-512');
  }, 60_000);
});
