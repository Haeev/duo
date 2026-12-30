// P02: le vérificateur des décors ne dit « 0 erreur » que s'il a lu des modèles, et une culture ne cite
// que ceux de sa chaîne. On lance le vrai script, sans les volumes (moins d'une seconde), sur une copie du manifeste.
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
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
const SOURCES = path.join(PAQUET, 'assets-src');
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

  it('un modèle au-dessus de son budget de triangles est refusé, sur le compte de sa géométrie', () => {
    const lourd = (m: Manifeste): void => {
      Object.assign(modele(m, 'barrel'), { budget: 500 });
    };
    refuse(lourd, /ERREUR barrel: 524 triangles pour un budget de 500/);
    refuse((m) => {
      Object.assign(modele(m, 'barrel'), { triangles: 12 });
    }, /ERREUR barrel: 524 triangles dans le GLB, 12 au manifeste/);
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

  // Toutes les constructions du dépôt, lues sur le disque: une chaîne neuve est éprouvée sans y penser.
  const constructions = readdirSync(SOURCES, { recursive: true, encoding: 'utf8' })
    .filter((f) => /(^|[/\\])construire[^/\\]*\.sh$/.test(f) && f !== 'construire-ou-arreter.sh')
    .sort();

  /** Une copie des scripts, avec des sorties factices et un `duo-python` qui abîme les siennes (les
   *  dossiers qu'on lui nomme), puis échoue. */
  function atelierQuiEchoue(panne: string): { paquet: string; env: NodeJS.ProcessEnv } {
    const racine = mkdtempSync(path.join(tmpdir(), 'essai chaîne '));
    dossiers.push(racine);
    const paquet = path.join(racine, 'jeux', 'paquet');
    for (const f of ['construire-ou-arreter.sh', ...constructions]) {
      mkdirSync(path.dirname(path.join(paquet, 'assets-src', f)), { recursive: true });
      copyFileSync(path.join(SOURCES, f), path.join(paquet, 'assets-src', f));
    }
    for (const d of [
      'assets/commun/decors',
      'assets/commun/objets',
      'assets/commun/personnages',
      'assets/commun/textures',
      'assets/lieux/aubrune/batiments/pieces',
      'donnees/commun/personnages',
    ]) {
      mkdirSync(path.join(paquet, d), { recursive: true });
      writeFileSync(path.join(paquet, d, 'ancien modèle.glb'), 'ancien');
    }
    const bin = path.join(racine, 'bin');
    mkdirSync(bin);
    writeFileSync(
      path.join(bin, 'duo-python'),
      `#!/bin/bash
for sortie in "$@"; do
  [ -d "$sortie" ] || continue
  find "$sortie" -type f | while IFS= read -r f; do
    echo abîmé > "$f"; echo neuf > "$(dirname "$f")/neuf.glb"
  done
done
${panne}
`,
      { mode: 0o755 },
    );
    return { paquet, env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}` } };
  }
  const fichiers = (dossier: string): string[] =>
    ['assets', 'donnees'].flatMap((d) =>
      readdirSync(path.join(dossier, d), { recursive: true, encoding: 'utf8' })
        .map((f) => path.join(dossier, d, f))
        .filter((f) => statSync(f).isFile())
        .map((f) => `${path.relative(dossier, f)}: ${readFileSync(f, 'utf8')}`),
    );
  const lance = (
    script: string,
    { paquet, env }: { paquet: string; env: NodeJS.ProcessEnv },
  ): { status: number | null; stdout: string; stderr: string } =>
    spawnSync('bash', [path.join(paquet, 'assets-src', script)], {
      encoding: 'utf8',
      timeout: 20_000,
      env,
    });

  it('PQ01: les scripts de construction se trouvent sur le disque', () => {
    expect(constructions.length).toBeGreaterThanOrEqual(11);
    expect(constructions).toContain(path.join('objets', 'construire_en_main.sh'));
  });

  it.each(constructions)(
    'PQ01, VJ03: %s, un échec sort en erreur, se montre et remet les fichiers d’avant',
    (script) => {
      // Comme une sorte mal écrite: un texte libre, puis le code 1 (`SystemExit`).
      const essai = atelierQuiEchoue('echo "x: sorte de repère inconnue « y »" >&2; exit 1');
      const avant = fichiers(essai.paquet);
      const { status, stdout, stderr } = lance(script, essai);
      expect(status).not.toBe(0);
      expect(stderr).toContain('sorte de repère inconnue « y »');
      expect(stderr).toMatch(/CONSTRUCTION .*: échec, rien n'est contrôlé/);
      // Rien n'est contrôlé derrière: la sortie ordinaire est vide.
      expect(stdout).toBe('');
      expect(fichiers(essai.paquet)).toEqual(avant);
    },
  );

  it('VJ03: une construction interrompue remet aussi les fichiers, et ne laisse pas de journal', () => {
    const essai = atelierQuiEchoue('kill -TERM $PPID; sleep 0.2');
    const temporaire = path.join(path.dirname(essai.paquet), 'tmp');
    mkdirSync(temporaire);
    const avant = fichiers(essai.paquet);
    const { status } = lance('decors/reperes-communs/construire.sh', {
      ...essai,
      env: { ...essai.env, TMPDIR: temporaire },
    });
    expect(status).toBe(130);
    expect(fichiers(essai.paquet)).toEqual(avant);
    expect(readdirSync(temporaire)).toEqual([]);
  });
});
