// Ce que la fabrication laisse au studio (ADR 0029): les notes des manifestes n'y sont plus et le jeu
// lit pourtant les mêmes manifestes; aucun son n'est recopié dans le code, et chacun des petits
// fichiers servis à la place se décode et sonne, sans Internet, depuis une vraie fabrication.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import * as v from 'valibot';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NOTES, stripNotes } from '../outils/notes-de-production';
import { BuildingManifestSchema } from '../src/donnees/schemas/batiment';
import { loadContent } from '../src/donnees/charger';
import { plansOf } from '../src/interface/carnet/plan';
import { burnsEmbers } from '../src/rendu/encre/lumieres';
import { DecorManifestSchema, type DecorManifest } from '../src/rendu/lieu/decors-manifeste';
import { hautefonteFiles } from './aides-hautefonte';

const PKG = path.join(import.meta.dirname, '..');
const DECORS = path.join(PKG, 'assets', 'commun', 'decors', 'decors.json');
const PLACES = path.join(PKG, 'assets', 'lieux');
const SOUNDS = path.join(PKG, 'assets', 'commun', 'son', 'effets');
/** Seuil sous lequel Vite recopiait un fichier dans le code. */
const SMALL = 4096;

const preinstalled = '/opt/pw-browsers/chromium';
const executablePath =
  process.env.DUO_CHROMIUM ?? (existsSync(preinstalled) ? preinstalled : undefined);
const available = executablePath !== undefined || existsSync(chromium.executablePath());
if (!available) process.stderr.write('notes-de-production: aucun Chromium, sons non joués.\n');

const manifests = [
  { file: DECORS, schema: DecorManifestSchema },
  ...readdirSync(PLACES)
    .map((place) => path.join(PLACES, place, 'batiments', 'batiments.json'))
    .filter((file) => existsSync(file))
    .map((file) => ({ file, schema: BuildingManifestSchema })),
];

/** Le manifeste des décors tel que le jeu livré le lit: sans `triangles`, qu'il compte lui-même. */
function withoutTriangles(file: string, manifest: unknown): unknown {
  if (file !== DECORS) return manifest;
  const { models, ...rest } = manifest as DecorManifest;
  const light = Object.entries(models).map(([id, { triangles, ...sheet }]) => {
    expect(triangles, id).toBeGreaterThan(0);
    return [id, sheet];
  });
  return { ...rest, models: Object.fromEntries(light) as unknown };
}

describe('notes de production', () => {
  it('ôtées, le jeu lit exactement les mêmes manifestes', () => {
    expect(manifests.length).toBeGreaterThan(1);
    for (const { file, schema } of manifests) {
      const text = readFileSync(file, 'utf8');
      const light = stripNotes(file, text);
      expect(light, file).not.toBeNull();
      expect(JSON.stringify(light).length, file).toBeLessThan(
        JSON.stringify(JSON.parse(text)).length,
      );
      expect(v.parse(schema, light), file).toEqual(
        withoutTriangles(file, v.parse(schema, JSON.parse(text))),
      );
    }
  });

  it('ET04: les modèles à braise se reconnaissent encore, sans le compte des autres matériaux', () => {
    const text = readFileSync(DECORS, 'utf8');
    // Le fichier tel quel, sans passer par le schéma du jeu, qui réduit lui aussi ce compte.
    const raw = JSON.parse(text) as DecorManifest;
    const light = stripNotes(DECORS, text) as DecorManifest;
    const burning = (manifest: DecorManifest, read: DecorManifest): string[] =>
      Object.keys(raw.models).filter((id) => {
        const model = read.models[id];
        return model !== undefined && burnsEmbers(model, manifest);
      });
    const embers = burning(raw, raw);
    expect(embers.length).toBeGreaterThan(5);
    expect(burning(light, light)).toEqual(embers);
    const parsed = v.parse(DecorManifestSchema, light);
    expect(burning(parsed, parsed)).toEqual(embers);
    const counted = Object.keys(light.models).filter(
      (id) => light.models[id]?.trianglesParMateriau !== undefined,
    );
    expect(counted, 'seuls les modèles à braise gardent un compte').toEqual(embers);
  });

  describe('sans les « pourquoi » des cartes, le jeu lit exactement les mêmes lieux', () => {
    let files: Awaited<ReturnType<typeof hautefonteFiles>>;
    let light: typeof files;
    let maps: string[];

    beforeAll(async () => {
      // Hautefonte assemblée en mémoire, tous les autres lieux du paquet.
      files = await hautefonteFiles();
      light = Object.fromEntries(
        Object.entries(files).map(([file, data]) => [
          file,
          stripNotes(`/donnees/${file}`, JSON.stringify(data)) ?? data,
        ]),
      ) as typeof files;
      maps = Object.keys(files).filter((f) =>
        /^lieux\/[^/]+\/((carte|plan)\.json|interieurs\/)/.test(f),
      );
      // Le délai qu’avait l’essai quand l’assemblage y était.
    }, 20_000);

    it('les cartes n’en ont plus', () => {
      expect(maps.some((f) => f.includes('/hautefonte/interieurs/'))).toBe(true);
      for (const file of maps)
        expect(JSON.stringify(light[file]), file).not.toContain('"pourquoi":');
    });

    it('les plans se lisent pareil, et la part lue est petite', () => {
      const plans = plansOf(files);
      expect(Object.keys(plans)).toEqual(expect.arrayContaining(['aubrune', 'hautefonte']));
      expect(plansOf(light)).toEqual(plans);
      // La part lue est petite: un plan de nouveau entier se verrait ici.
      const size = (file: string, table: Record<string, unknown>): number =>
        JSON.stringify(table[file]).length;
      for (const id of Object.keys(plans)) {
        const file = `lieux/${id}/plan.json`;
        expect(size(file, light), file).toBeLessThan(size(file, files) / 4);
      }
    });

    it('le jeu charge les mêmes lieux', () => {
      const whole = loadContent(files);
      const played = loadContent(light);
      const bare = (map: unknown): unknown =>
        JSON.parse(
          JSON.stringify(map, (key, value: unknown) => (key === 'pourquoi' ? undefined : value)),
        );
      for (const [id, place] of Object.entries(whole.places)) {
        const { map, interiors, ...rest } = place;
        const other = played.places[id];
        expect(bare(other?.map), id).toEqual(bare(map));
        expect(bare(other?.interiors), id).toEqual(bare(interiors));
        expect({ ...other, map: undefined, interiors: undefined }, id).toEqual({
          ...rest,
          map: undefined,
          interiors: undefined,
        });
      }
    });
  });

  it('un autre fichier n’est pas touché', () => {
    expect(stripNotes('/x/donnees/commun/meubles/banc.json', '{"pourquoi":"assise"}')).toBeNull();
  });
});

describe('vraie fabrication', () => {
  let out: string;
  let server: Server;
  let base = '';

  beforeAll(async () => {
    out = mkdtempSync(path.join(tmpdir(), 'duo-fabrication-'));
    await build({
      root: PKG,
      configFile: path.join(PKG, 'vite.config.ts'),
      logLevel: 'silent',
      build: { outDir: out, emptyOutDir: true },
    });
    server = createServer((request, response) => {
      const name = path.basename(request.url ?? '');
      const file = path.join(out, 'assets', name);
      if (name === 'vide.html')
        response.setHeader('content-type', 'text/html').end('<body></body>');
      else if (existsSync(file)) response.end(readFileSync(file));
      else response.writeHead(404).end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (typeof address !== 'object' || address === null) throw new Error('serveur sans adresse');
    base = `http://127.0.0.1:${String(address.port)}`;
  }, 60_000);

  afterAll(() => {
    server.close();
    rmSync(out, { recursive: true, force: true });
  });

  it('ne contient ni note ni média recopié', () => {
    const code = readdirSync(path.join(out, 'assets'))
      .filter((name) => name.endsWith('.js') || name.endsWith('.css'))
      .map((name) => readFileSync(path.join(out, 'assets', name), 'utf8'))
      .join('\n');
    expect(/data:[\w/.+-]+;base64,[A-Za-z0-9+/=]{64}/.exec(code)?.[0] ?? null).toBeNull();
    const note = (
      JSON.parse(readFileSync(DECORS, 'utf8')) as {
        models: Record<string, { pourquoi?: string }>;
      }
    ).models['advertising-column']?.pourquoi;
    expect(note?.length).toBeGreaterThan(20);
    // En booléen: un échec n'imprime pas toute la fabrication.
    expect(code.includes(note ?? ''), 'note de décor').toBe(false);
    const aubrune = readFileSync(
      path.join(PKG, 'donnees', 'lieux', 'aubrune', 'carte.json'),
      'utf8',
    );
    const reason = (JSON.parse(aubrune) as { objects: { pourquoi?: string }[] }).objects
      .map((object) => object.pourquoi ?? '')
      .find((text) => /^[a-z ]{20,}/.test(text));
    expect(reason).toBeDefined();
    expect(code.includes(reason ?? ''), 'pourquoi de la carte').toBe(false);
    // `triangles` ne part que de la table des décors: le jeu lit encore celui des bâtiments. Et rien
    // d'autre ne part que les champs listés.
    const table = (file: string, manifest: unknown): Record<string, Record<string, unknown>> =>
      (manifest as Record<string, Record<string, Record<string, unknown>>>)[
        file === DECORS ? 'models' : 'batiments'
      ] ?? {};
    for (const { file } of manifests) {
      const text = readFileSync(file, 'utf8');
      const light = table(file, stripNotes(file, text));
      const listed = NOTES.find((entry) => entry.file.test(file))?.fields ?? [];
      expect(listed.includes('triangles'), file).toBe(file === DECORS);
      for (const [id, sheet] of Object.entries(table(file, JSON.parse(text)))) {
        const gone = Object.keys(sheet).filter((field) => !(field in (light[id] ?? {})));
        // Le compte par matériau se réduit à la braise: il part d'un décor qui n'en a pas.
        const allowed = [...listed, 'trianglesParMateriau'];
        expect(
          gone.filter((field) => !allowed.includes(field)),
          `${file}, ${id}`,
        ).toEqual([]);
        expect(sheet.triangles, id).toBeGreaterThan(0);
        expect('triangles' in (light[id] ?? {}), `${file}, ${id}`).toBe(file !== DECORS);
      }
    }
  });

  it('ce qui ne sert pas au départ est hors des lots du démarrage', () => {
    const folder = path.join(out, 'assets');
    const read = (name: string): string => readFileSync(path.join(folder, name), 'utf8');
    const html = readFileSync(path.join(out, 'index.html'), 'utf8');
    const startup = new Set([/assets\/(index-[^"]+\.js)/.exec(html)?.[1] ?? '']);
    for (const name of startup)
      for (const match of read(name).matchAll(/(?:from|import)\s*["`]\.\/([^"`]+\.js)["`]/g))
        startup.add(match[1] ?? '');
    expect(startup.size).toBeGreaterThan(1);
    // Plan de repli sans WebGL2, écran du service, les douze écrans d'activité.
    for (const late of ['ecran-socle', 'repere-essai', 'service', 'ecrans-lot'])
      expect(
        readdirSync(folder).filter((n) => n.startsWith(`${late}-`) && n.endsWith('.js')).length,
        `lot « ${late} »`,
      ).toBeGreaterThan(0);
    for (const name of startup)
      expect(name).not.toMatch(/^(ecran-socle|repere-essai|service|ecrans-lot|fiches|portraits)-/);
  });

  it.skipIf(!available)(
    'chaque petit son est servi, se décode et sonne, sans Internet',
    async () => {
      const small = readdirSync(SOUNDS)
        .filter((name) => name.endsWith('.ogg') && statSync(path.join(SOUNDS, name)).size < SMALL)
        .map((name) => name.slice(0, -'.ogg'.length));
      expect(small.length).toBeGreaterThan(10);
      const built = readdirSync(path.join(out, 'assets'));
      const served = small.map((id) => {
        const bytes = readFileSync(path.join(SOUNDS, `${id}.ogg`));
        const file = built.find(
          (name) =>
            name.startsWith(`${id}-`) &&
            name.endsWith('.ogg') &&
            readFileSync(path.join(out, 'assets', name)).equals(bytes),
        );
        if (file === undefined) throw new Error(`${id}.ogg absent de la fabrication`);
        return file;
      });
      const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
      try {
        const page = await browser.newPage();
        const outside: string[] = [];
        await page.route(
          (url) => url.origin !== base,
          (route) => {
            outside.push(route.request().url());
            return route.abort();
          },
        );
        await page.goto(`${base}/vide.html`);
        const loudest = await page.evaluate(async (files) => {
          const peaks: number[] = [];
          for (const file of files) {
            const response = await fetch(`/assets/${file}`);
            const context = new OfflineAudioContext(1, 48_000, 48_000);
            const source = context.createBufferSource();
            source.buffer = await context.decodeAudioData(await response.arrayBuffer());
            source.connect(context.destination);
            source.start();
            const heard = (await context.startRendering()).getChannelData(0);
            peaks.push(heard.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0));
          }
          return peaks;
        }, served);
        loudest.forEach((peak, i) => {
          expect(peak, served[i]).toBeGreaterThan(0.01);
        });
        expect(outside).toEqual([]);
      } finally {
        await browser.close();
      }
    },
    60_000,
  );
});
