// P02: le vérificateur des décors ne dit « 0 erreur » que s'il a lu des modèles, et une culture ne cite
// que ceux de sa chaîne. On lance le vrai script, sans les volumes (moins d'une seconde), sur une copie du manifeste.
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const PAQUET = path.join(import.meta.dirname, '..');
const DECORS = path.join(PAQUET, 'assets/commun/decors');
const SCRIPT = path.join(PAQUET, 'assets-src/decors/recoltables-aubrune/verifier.py');
// `tomllib` arrive avec Python 3.11: sans lui, rien à lancer.
const DONNEES = path.join(PAQUET, 'donnees/commun');
const python = spawnSync('python3', ['-c', 'import tomllib']).status === 0;
const dossiers: string[] = [];
afterAll(() => {
  for (const d of dossiers) rmSync(d, { recursive: true, force: true });
});

interface Manifeste {
  crops: Record<string, { stages: string[] }>;
  models: Record<
    string,
    { source: string; family: string; file: string; size: { w: number; h: number; d: number } }
  >;
}
/** Les décors livrés, avec un manifeste retouché. */
function copie(retouche: (m: Manifeste) => void): string {
  const dossier = mkdtempSync(path.join(tmpdir(), 'decors-'));
  dossiers.push(dossier);
  for (const nom of readdirSync(DECORS))
    if (nom.endsWith('.glb')) symlinkSync(path.join(DECORS, nom), path.join(dossier, nom));
  const manifeste = JSON.parse(readFileSync(path.join(DECORS, 'decors.json'), 'utf8')) as Manifeste;
  retouche(manifeste);
  writeFileSync(path.join(dossier, 'decors.json'), JSON.stringify(manifeste));
  return dossier;
}
function verifie(dossier: string, ...options: string[]): { code: number | null; dit: string } {
  const { status, stdout } = spawnSync(
    'python3',
    [SCRIPT, dossier, path.join(PAQUET, 'donnees/commun'), '--sans-volumes', ...options],
    { encoding: 'utf8', timeout: 20_000 },
  );
  return { code: status, dit: stdout };
}

/** Comme `verifie`, avec d'autres fiches. */
function verifieAvec(
  donnees: string,
  dossier: string,
  ...options: string[]
): { code: number | null; dit: string } {
  const { status, stdout } = spawnSync(
    'python3',
    [SCRIPT, dossier, donnees, '--sans-volumes', ...options],
    { encoding: 'utf8', timeout: 20_000 },
  );
  return { code: status, dit: stdout };
}

describe.runIf(python)('le vérificateur des décors', () => {
  it.each(['recoltables-aubrune', 'reperes-communs'])('%s, tel que livré: 0 erreur', (chaine) => {
    const { code, dit } = verifie(DECORS, '--source', chaine);
    expect(dit).toMatch(/ 0 erreur\(s\)/);
    expect(code).toBe(0);
  });

  it('une chaîne inconnue est une erreur, pas une réussite sur zéro modèle', () => {
    const { code, dit } = verifie(DECORS, '--source', 'reperes-comuns');
    expect(dit).toContain('aucun modèle de la chaîne « reperes-comuns »');
    expect(code).toBe(1);
  });

  it('une culture qui cite un modèle livré par une autre chaîne est refusée', () => {
    const dossier = copie((m) => {
      const [culture] = Object.values(m.crops);
      if (culture === undefined) throw new Error('aucune culture');
      culture.stages[0] = 'dig-spot';
    });
    const { code, dit } = verifie(dossier);
    expect(dit).toMatch(/ERREUR culture .*modèle « dig-spot » absent/);
    expect(code).toBe(1);
    // La chaîne des repères ne juge pas les cultures des autres.
    expect(verifie(dossier, '--source', 'reperes-communs').code).toBe(0);
  });

  const modele = (m: Manifeste, id: string): Manifeste['models'][string] => {
    const trouve = m.models[id];
    if (trouve === undefined) throw new Error(`${id} absent`);
    return trouve;
  };
  const refuse = (
    retouche: (m: Manifeste) => void,
    message: RegExp,
    options: string[] = [],
    donnees = DONNEES,
  ): void => {
    const { code, dit } = verifieAvec(donnees, copie(retouche), ...options);
    expect(dit).toMatch(message);
    expect(code).toBe(1);
  };
  const rien = (): void => undefined;

  it('PQ02: une chaîne mal écrite sur un modèle, une option ou un identifiant faux sont des erreurs', () => {
    refuse((m) => {
      modele(m, 'barrel').source = 'recoltables-aubrunne';
    }, /ERREUR barrel: chaîne « recoltables-aubrunne » inconnue/);
    refuse(rien, /ERREUR .*« --source=reperes-communs »/, ['--source=reperes-communs']);
    refuse(rien, /ERREUR --seuls: « barel »/, ['--seuls', 'barrel,barel']);
    // Un modèle d'une autre chaîne n'est pas contrôlé non plus: le nommer est la même faute.
    refuse(rien, /ERREUR --seuls: « dig-spot »/, ['--seuls', 'dig-spot']);
    refuse(rien, /ERREUR .*--source/, ['--source']);
    expect(verifie(DECORS, '--seuls', 'barrel,coin-box', '--source', 'reperes-communs').code).toBe(
      1,
    );
    expect(verifie(DECORS, '--seuls', 'barrel').code).toBe(0);
  });

  it('PQ03: une culture ne cite que ses propres stades', () => {
    for (const autre of ['boulder', 'crop-carotte-1', 'crop-bleuet-1'])
      refuse(
        (m) => {
          const bleuet = m.crops['crop-bleuet'];
          if (bleuet === undefined) throw new Error('bleuet absent');
          bleuet.stages[0] = autre;
        },
        new RegExp(`ERREUR culture bleuet: .*« ${autre} »`),
      );
  });

  it('PQ04: les repères ne jugent pas une culture sans modèle, mais refusent un modèle perdu', () => {
    const sans = copie((m) => {
      Reflect.deleteProperty(m.crops, 'crop-bleuet');
    });
    expect(verifie(sans).code).toBe(1);
    expect(verifie(sans, '--source', 'reperes-communs').code).toBe(0);
    refuse(
      (m) => {
        Reflect.deleteProperty(m.models, 'crop-bleuet-0');
      },
      /ERREUR culture bleuet: modèle « crop-bleuet-0 » absent/,
      ['--source', 'reperes-communs'],
    );
  });

  it('QJ02: un modèle décrit dans les gabarits ne disparaît pas du manifeste, un modèle retiré n’y reste pas', () => {
    for (const perdu of [
      'wardrobe',
      'apple-tree-b',
      'hedge-corner',
      'oak-tree-b-winter',
      'coin-box',
    ]) {
      const chaine = perdu === 'coin-box' ? 'reperes-communs' : 'recoltables-aubrune';
      refuse(
        (m) => {
          modele(m, perdu);
          Reflect.deleteProperty(m.models, perdu);
        },
        new RegExp(`ERREUR ${perdu}: décrit dans .*, absent du manifeste`),
        ['--source', chaine],
      );
    }
    refuse((m) => {
      m.models['vieux-coffre'] = modele(m, 'barrel');
    }, /ERREUR vieux-coffre: au manifeste, mais plus dans recoltables.toml/);
  });

  it('PQ08: la raison d’être d’un repère passe jusqu’au manifeste', () => {
    const { models } = JSON.parse(readFileSync(path.join(DECORS, 'decors.json'), 'utf8')) as {
      models: Record<string, { pourquoi?: string }>;
    };
    expect(models['coin-box']?.pourquoi).toMatch(/^tronc à fente/);
  });

  /** Les fiches communes, avec un meuble retouché (ou neuf). */
  function donneesAvec(meuble: string, retouche: Record<string, unknown>): string {
    const dossier = mkdtempSync(path.join(tmpdir(), 'commun-'));
    dossiers.push(dossier);
    for (const nom of readdirSync(DONNEES))
      if (nom !== 'meubles') symlinkSync(path.join(DONNEES, nom), path.join(dossier, nom));
    const meubles = path.join(dossier, 'meubles');
    mkdirSync(meubles);
    for (const nom of readdirSync(path.join(DONNEES, 'meubles')))
      if (nom !== `${meuble}.json`)
        symlinkSync(path.join(DONNEES, 'meubles', nom), path.join(meubles, nom));
    const fiche = JSON.parse(
      readFileSync(path.join(DONNEES, 'meubles', `${meuble}.json`), 'utf8'),
    ) as Record<string, unknown>;
    writeFileSync(path.join(meubles, `${meuble}.json`), JSON.stringify({ ...fiche, ...retouche }));
    return dossier;
  }

  it('PQ05: l’emprise d’un repère commun se contrôle comme celle d’un meuble', () => {
    const petit = donneesAvec('tronc-a-fente', { size: { w: 0.1, h: 0.1 } });
    refuse(
      rien,
      /ERREUR meuble tronc-a-fente: .*sort de ses/,
      ['--source', 'reperes-communs'],
      petit,
    );
  });

  it('PQ06: un meuble dont le modèle n’existe pas est refusé, sauf ceux nommés avec leur raison', () => {
    const faux = donneesAvec('chaise', { model: 'chair-farmm' });
    refuse(rien, /ERREUR meuble chaise: modèle « chair-farmm » absent/, [], faux);
    // Une exception qui n'a plus lieu d'être se retire.
    const pourvu = donneesAvec('porte', { model: 'barrel' });
    refuse(rien, /ERREUR meuble porte: .*sans_modele/, [], pourvu);
  });

  it.each([
    'decors/reperes-communs',
    'decors/recoltables-aubrune',
    'decors/mobilier-ville',
    'decors/batiments-aubrune',
    'personnages',
    'objets',
  ])(
    'PQ01: %s, une construction qui échoue sort en erreur, sans contrôler les anciens fichiers',
    (chaine) => {
      // Un faux `duo-python` qui échoue comme une sorte mal écrite (`SystemExit`).
      const bin = mkdtempSync(path.join(tmpdir(), 'bin-'));
      dossiers.push(bin);
      writeFileSync(
        path.join(bin, 'duo-python'),
        '#!/bin/sh\necho "x: sorte de repère inconnue « y »" >&2\nexit 1\n',
        { mode: 0o755 },
      );
      const { status, stdout, stderr } = spawnSync(
        'bash',
        [path.join(PAQUET, 'assets-src', chaine, 'construire.sh')],
        {
          encoding: 'utf8',
          timeout: 20_000,
          env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}` },
        },
      );
      expect(status).not.toBe(0);
      expect(stdout + stderr).toContain('sorte de repère inconnue « y »');
      expect(stderr).toMatch(/CONSTRUCTION .*: échec, rien n'est contrôlé/);
      // Rien n'est contrôlé derrière: la sortie ordinaire est vide.
      expect(stdout).toBe('');
    },
  );
});
