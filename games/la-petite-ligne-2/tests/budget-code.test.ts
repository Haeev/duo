// Le garde-fou du démarrage (`outils/budget-code.ts`), sur une vraie petite fabrication: il pèse ce
// qui est écrit sur le disque, pas ce que Vite avait avant de compléter les lots.
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { codeBudget, type CodeBudgets } from '../outils/budget-code';

describe('budget du démarrage', () => {
  let racine = '';
  /** Poids du lot principal avant que Vite le complète. */
  let avant = 0;
  const dits: string[] = [];

  /** Fabrique, et rend le poids sur le disque du lot principal et de ce qu'il importe d'office. */
  async function fabriquer(budgets: Partial<CodeBudgets> = {}): Promise<number> {
    await build({
      root: racine,
      configFile: false,
      logLevel: 'info',
      customLogger: {
        info: (mot) => {
          dits.push(mot);
        },
        warn: () => undefined,
        warnOnce: () => undefined,
        error: () => undefined,
        clearScreen: () => undefined,
        hasErrorLogged: () => false,
        hasWarned: false,
      },
      build: { emptyOutDir: true },
      plugins: [
        {
          name: 'avant',
          generateBundle(_options, bundle) {
            avant = Object.values(bundle)
              .filter((o) => o.type === 'chunk' && !o.isDynamicEntry)
              .reduce((n, o) => n + Buffer.byteLength(o.type === 'chunk' ? o.code : ''), 0);
          },
        },
        codeBudget({ chunks: {}, other: 1e6, startup: 1e6, ...budgets }),
      ],
    });
    const assets = path.join(racine, 'dist', 'assets');
    return readdirSync(assets)
      .filter((nom) => nom.endsWith('.js') && !nom.startsWith('tardif'))
      .reduce((n, nom) => n + statSync(path.join(assets, nom)).size, 0);
  }

  beforeAll(() => {
    racine = mkdtempSync(path.join(tmpdir(), 'duo-budget-'));
    const ecrire = (nom: string, texte: string): void => {
      mkdirSync(path.dirname(path.join(racine, nom)), { recursive: true });
      writeFileSync(path.join(racine, nom), texte);
    };
    ecrire('index.html', '<script type="module" src="./entree.js"></script>');
    // Des accents: le plafond est en octets, pas en signes.
    ecrire(
      'entree.js',
      "document.title = 'été'; void import('./tardif.js').then((m) => m.dire());",
    );
    // Son style s'ajoute à la liste que Vite écrit dans le lot principal après coup.
    ecrire('tardif.js', "import './tardif.css'; export const dire = () => console.warn('tardif');");
    ecrire('tardif.css', 'body { color: red; }');
  });
  afterAll(() => {
    rmSync(racine, { recursive: true, force: true });
  });

  it('passe juste au plafond, refuse un octet de plus, et lit le poids écrit', async () => {
    const ecrit = await fabriquer();
    expect(ecrit, 'Vite a complété le lot après coup: les deux mesures diffèrent').not.toBe(avant);
    expect(dits.join('\n')).toContain(`démarrage: ${String(ecrit)} octets écrits`);

    dits.length = 0;
    await fabriquer({ startup: ecrit });
    expect(dits.join('\n')).toContain(`marge 0 sur ${String(ecrit)}`);
    await expect(fabriquer({ startup: ecrit - 1 })).rejects.toThrow(
      `Démarrage: ${String(ecrit)} octets`,
    );
    await expect(fabriquer({ other: 100 })).rejects.toThrow(/Lot « .* »: \d+ octets, budget 100/);
  });

  it('GW04: un dist/ refusé perd sa page d’entrée, Duo ne l’emballe pas; la fabrication suivante la remet', async () => {
    const dist = path.join(racine, 'dist');
    const pages = (): string[] => readdirSync(dist).filter((nom) => nom.endsWith('.html'));
    copyFileSync(new URL('../duo-game.json', import.meta.url), path.join(racine, 'duo-game.json'));
    const cle = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' });
    const emballer = (): { status: number | null; stderr: string } =>
      spawnSync(
        process.execPath,
        [
          fileURLToPath(new URL('../../../outils/paquet-jeu.mjs', import.meta.url)),
          ...[racine, '--sortie', path.join(racine, 'paquets')],
        ],
        { encoding: 'utf8', env: { ...process.env, DUO_CLE_PAQUETS: cle.toString() } },
      );
    for (const trop of [{ startup: 10 }, { other: 10 }]) {
      await expect(fabriquer(trop)).rejects.toThrow(/ne se publie pas/);
      expect(pages()).toEqual(['index.refuse.html']);
      const refus = emballer();
      expect(refus.status).toBe(1);
      expect(refus.stderr).toMatch(/page d'entrée index\.html absente/);
    }
    await fabriquer();
    expect(pages()).toEqual(['index.html']);
    expect(emballer(), 'le même dossier, accepté').toMatchObject({ status: 0 });
  }, 30_000);

  it('GW05, GW06: dit ce qui se lit avant la première image et le poids des styles, sans rien refuser', async () => {
    const poids = (motif: RegExp): number =>
      readdirSync(path.join(racine, 'dist', 'assets'))
        .filter((nom) => motif.test(nom))
        .reduce((n, nom) => n + statSync(path.join(racine, 'dist', 'assets', nom)).size, 0);
    dits.length = 0;
    const demarrage = await fabriquer();
    const style = poids(/\.css$/);
    expect(style).toBeGreaterThan(0);
    expect(dits.join('\n')).toContain(`avant la première image: ${String(demarrage)} octets`);
    expect(dits.join('\n')).toContain(`0 octets avant la première image, ${String(style)} en tout`);
    // Le lot tardif, si le jeu l'attend: son code et son style comptent, le plafond ne bouge pas.
    dits.length = 0;
    await fabriquer({ awaited: ['tardif'], startup: demarrage });
    expect(dits.join('\n')).toContain(`avant la première image: ${String(poids(/\.js$/))} octets`);
    expect(dits.join('\n')).toContain(
      `${String(style)} octets avant la première image, ${String(style)} en tout`,
    );
    dits.length = 0;
    await fabriquer({ awaited: ['renomme'] });
    expect(dits.join('\n')).toMatch(/INCOMPLET, lot attendu introuvable: renomme/);
  });

  it('le jeu le branche, avec le plafond décidé', () => {
    const config = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8');
    expect(config).toMatch(/^const STARTUP_BUDGET = 2_700_000;$/m);
    expect(config).toMatch(/codeBudget\(\{ .*startup: STARTUP_BUDGET \}\)/);
  });
});
