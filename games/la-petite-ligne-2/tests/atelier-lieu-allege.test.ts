// L'Atelier devant un lieu à lots (ADR 0029): il lit les textes entiers par-dessus les fichiers
// livrés, refuse un lieu dont la copie est périmée, et une page ouverte relit ce qui a changé.
import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rouvrir } from '../outils/atelier/memoire';
import { avecEmpreinte, empreinteDesSources, toucheLesEntiers } from '../outils/lieu/entiers';
import { placeLots, STUDIO_MODULE } from '../outils/lots-lieux';
import {
  applyOperations,
  openableContent,
  openSpace,
  replayOperations,
} from '../src/atelier/donnees';
import { keepSaved, readSaved, reasonQuestion } from '../src/atelier/enregistre';
import type { WitnessOptions } from '../src/atelier/types';
import { dataFiles, gameContent } from './aides';

afterEach(() => {
  vi.doUnmock('virtual:lots/entiers');
  vi.doUnmock('../src/donnees/lots');
  vi.resetModules();
});

describe('lieu à lots dans l’Atelier', () => {
  it('EV07: `fichiers-outils` rend le texte entier, jamais le livré qu’il recouvre', async () => {
    vi.resetModules();
    vi.doMock('virtual:lots/entiers', () => ({
      default: {
        fichiers: { 'lieux/ville/plan.json': 'entier' },
        manques: { bourg: 'lance « pnpm lieu bourg »' },
      },
    }));
    vi.doMock('../src/donnees/lots', async (original) => ({
      ...(await original<object>()),
      lotPlaces: new Set(['ville']),
      placeFiles: () =>
        Promise.resolve({ 'lieux/ville/plan.json': 'livré', 'lieux/ville/foule.json': 'livrée' }),
    }));
    const { ALL_DATA_FILES, INCOMPLETE_PLACES } = await import('../src/donnees/fichiers-outils');
    expect(ALL_DATA_FILES['lieux/ville/plan.json']).toBe('entier');
    expect(ALL_DATA_FILES['lieux/ville/foule.json']).toBe('livrée');
    expect(ALL_DATA_FILES['lieux/aubrune/carte.json']).toBeDefined();
    expect(INCOMPLETE_PLACES).toEqual({ bourg: 'lance « pnpm lieu bourg »' });
  });

  it('EV03: un lieu incomplet ne s’ouvre pas, dehors ni dedans; les autres si', () => {
    const content = gameContent();
    const manques = { aubrune: 'copie périmée; lance « pnpm lieu aubrune »' };
    const piece = content.places.aubrune?.interiors[0]?.id ?? '';
    expect(() => openSpace(content, 'aubrune', manques)).toThrow(/lance « pnpm lieu aubrune »/);
    expect(() => openSpace(content, piece, manques)).toThrow(/lance « pnpm lieu aubrune »/);
    expect(openSpace(content, 'essai-gare', manques).place).toBe('essai-gare');
    expect(openSpace(content, piece, {}).interior).toBe(piece);
  });

  it('EY02: un lieu périmé s’ouvre pour être corrigé, avec son avis; sans copie, il reste fermé', async () => {
    vi.resetModules();
    vi.doMock('virtual:lots/entiers', () => ({
      default: {
        fichiers: {},
        manques: { ville: 'copie périmée', bourg: 'copie absente' },
        anciens: { ville: { 'lieux/ville/plan.json': 'ancien' } },
      },
    }));
    vi.doMock('../src/donnees/lots', async (original) => ({
      ...(await original<object>()),
      lotPlaces: new Set(['ville']),
      placeFiles: () => Promise.resolve({ 'lieux/ville/plan.json': 'livré' }),
    }));
    const outils = await import('../src/donnees/fichiers-outils');
    expect(outils.ALL_DATA_FILES['lieux/ville/plan.json']).toBe('ancien');
    expect(outils.INCOMPLETE_PLACES).toEqual({ bourg: 'copie absente' });
    expect(outils.STALE_PLACES).toEqual({ ville: 'copie périmée' });
  });

  it('FB03: un lieu périmé aux données fausses n’empêche plus d’ouvrir les autres', () => {
    const files = dataFiles();
    const perimes = { 'essai-gare': 'copie périmée' };
    const sain = openableContent(files, perimes);
    expect(sain.refus).toEqual({});
    expect(sain.avis).toEqual({});
    expect(sain.files).toBe(files);

    // Sa foule seule est fausse: il s'ouvre sans elle, et le dit.
    const foule = openableContent({ ...files, 'lieux/essai-gare/foule.json': {} }, perimes);
    expect(foule.content.places['essai-gare']).toBeDefined();
    expect(foule.files['lieux/essai-gare/foule.json']).toBeUndefined();
    expect(foule.avis['essai-gare']).toMatch(/sans sa foule.*foule\.json/s);

    // Sa carte ne se lit plus: lui seul reste fermé, avec la faute.
    const carte = openableContent({ ...files, 'lieux/essai-gare/carte.json': {} }, perimes);
    expect(carte.content.places.aubrune).toBeDefined();
    expect(carte.content.places['essai-gare']).toBeUndefined();
    expect(() => openSpace(carte.content, 'essai-gare', carte.refus)).toThrow(
      /copie périmée.*carte\.json/s,
    );
    // Une pose ailleurs passe, le lieu mis de côté ne revient pas la bloquer.
    const space = openSpace(carte.content, 'aubrune', carte.refus);
    const banc = carte.content.places.aubrune?.map.objects.find((o) => o.id === 'siege-banc-place');
    const id =
      banc?.id ?? carte.content.places.aubrune?.map.objects.find((o) => o.type === 'banc')?.id;
    const tourne = applyOperations(carte.files, carte.files, carte.content, space, [
      { op: 'tourner', id: id ?? '', quarts: 0 },
    ]);
    expect(
      replayOperations(carte.files, tourne.applied, carte.content).content.awaited,
    ).toHaveProperty('essai-gare');

    // La faute est ailleurs que dans un lieu périmé: elle se dit telle quelle.
    expect(() => openableContent({ ...files, 'lieux/aubrune/carte.json': {} }, perimes)).toThrow(
      /aubrune\/carte\.json/,
    );
  });

  it('FD05: la page garde l’avis d’un enregistrement, et le montre une fois rechargée', () => {
    const tiroir = new Map<string, string>();
    const garde = {
      getItem: (key: string) => tiroir.get(key) ?? null,
      setItem: (key: string, value: string) => void tiroir.set(key, value),
      removeItem: (key: string) => void tiroir.delete(key),
    };
    keepSaved(garde, { operations: { page: 2 }, avis: ['« banc »: ta place la remplace'] });
    expect(readSaved(garde)).toBe('Enregistré: 2 opération(s). « banc »: ta place la remplace');
    expect(readSaved(garde), 'une seule fois').toBe('');
    keepSaved(garde, { operations: { page: 1 } });
    expect(readSaved(garde)).toBe('Enregistré: 1 opération(s).');
  });

  it('FE02: la demande de raison dit aussi la place que l’enregistrement remplacerait', () => {
    const controle = [
      { niveau: 'erreur', message: 'le banc barre la porte' },
      { niveau: 'alerte', message: 'un peu juste' },
    ];
    const question = reasonQuestion({ controle, avis: ['« banc »: ta place la remplace'] });
    expect(question).toMatch(/1 erreur.*barre la porte.*« banc »: ta place la remplace.*raison:$/s);
    expect(question).not.toContain('un peu juste');
    expect(reasonQuestion({ controle })).not.toContain('À savoir');
    // Le branchement: la page demande avec tout ce que l'enregistrement a répondu.
    const page = readFileSync(new URL('../src/atelier/main.ts', import.meta.url), 'utf8');
    expect(page.match(/window\.prompt\([^;]*;/g)).toEqual([
      'window.prompt(reasonQuestion(result));',
    ]);
  });

  it('EY08: la page est prévenue pour tout ce que couvre l’empreinte, et pour rien d’autre', () => {
    for (const chemin of [
      'donnees/commun/meubles/banc.json',
      'donnees/lieux/ville/batiments/gare.json',
      'donnees-src/ensembles/table.json',
      'assets/commun/decors/decors.json',
      'outils/lieu/composer.ts',
      'outils/plan-vers-lieu.ts',
      'src/donnees/schemas/immeubles.ts',
      'donnees-src/lieux/ville/plan/dehors/mobilier.json',
      'donnees-src/lieux/ville/lot.json',
      '.atelier/lieux/ville/empreinte.json',
    ])
      expect(toucheLesEntiers(path.normalize(chemin)), chemin).toBe(true);
    for (const chemin of [
      'src/main.ts',
      'donnees/lieux/ville/carte.json',
      'donnees/commun/objets.json',
      'donnees-src/lieux/ville/dialogues/bonjour.json',
      '.atelier/lieux/ville/carte.json',
      'outils/atelier/pilote.ts',
    ])
      expect(toucheLesEntiers(path.normalize(chemin)), chemin).toBe(false);
  });

  it('EW04: un espace refusé au rechargement ne lève pas, et ses témoins attendent', async () => {
    const temoins: WitnessOptions[] = [
      { temoin: 0, pose: 'range' },
      { temoin: 1, pose: 'range' },
    ];
    const faits: unknown[] = [];
    let perime = true;
    const page = {
      ouvrir: (id: string) =>
        perime ? Promise.reject(new Error('lance pnpm lieu')) : Promise.resolve(faits.push(id)),
      temoin: (options: object) => Promise.resolve(faits.push(options)),
    };
    expect(await rouvrir(page, 'hautefonte', temoins)).toBe('lance pnpm lieu');
    expect(faits).toEqual([]);
    perime = false;
    expect(await rouvrir(page, 'hautefonte', temoins)).toBeNull();
    expect(faits).toEqual(['hautefonte', ...temoins]);
    expect(await rouvrir(page, null, temoins)).toBeNull();
  });

  it('EW02: sous `pnpm dev`, la copie qui change est relue et la page se recharge', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'duo-dev-'));
    const put = (file: string, text: string): void => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    };
    try {
      put('donnees-src/lieux/ville/lot.json', '{}');
      put('donnees/lieux/ville/carte.json', '{}');
      put('donnees/lieux/ville/plan.json', '{}');
      const plugin = placeLots() as unknown as {
        configResolved(config: object): void;
        configureServer(server: object): void;
        load(id: string): string;
      };
      plugin.configResolved({ root });
      expect(plugin.load(STUDIO_MODULE)).toContain('absente; lance « pnpm lieu ville »');

      const watcher = new EventEmitter();
      const relus: unknown[] = [];
      const envois: unknown[] = [];
      const client = {
        moduleGraph: {
          getModuleById: (id: string) => (id === STUDIO_MODULE ? { id } : undefined),
          invalidateModule: (module: unknown) => relus.push(module),
        },
        hot: { send: (message: unknown) => envois.push(message) },
      };
      plugin.configureServer({
        watcher,
        environments: { client },
        config: { server: { hmr: undefined } },
      });
      const textes = new Map([['plan.json', '{"entier":true}']]);
      for (const [nom, texte] of avecEmpreinte(empreinteDesSources('ville', root), textes)) {
        put(`.atelier/lieux/ville/${nom}`, texte);
        watcher.emit('all', 'add', path.join(root, '.atelier/lieux/ville', nom));
      }
      expect(relus, 'une fois, à l’empreinte').toHaveLength(1);
      expect(envois).toEqual([{ type: 'full-reload' }]);
      expect(plugin.load(STUDIO_MODULE)).toContain('"entier":true');
      watcher.emit('all', 'change', path.join(root, 'src/main.ts'));
      expect(relus).toHaveLength(1);
      watcher.emit('all', 'change', path.join(root, 'donnees-src/lieux/ville/plan/lieu.json'));
      watcher.emit('all', 'unlink', path.join(root, '.atelier/lieux/ville/empreinte.json'));
      expect(relus).toHaveLength(3);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
