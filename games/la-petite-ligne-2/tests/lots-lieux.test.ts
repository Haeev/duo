// Lots par lieu (ADR 0029): un lieu qui a un `lot.json` ne pèse pas au démarrage, arrive d'un bloc
// chez chacun des deux joueurs avant de s'afficher, et se reprend depuis une sauvegarde. Hautefonte
// est assemblée en mémoire, comme dans ses autres tests; un lieu factice prouve que le suivant se
// branche sans toucher au moteur.
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startLocalDuo, type LocalDuo } from '@duo/sdk-dev';
import { build } from 'vite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../duo-game.json';
import { citationsDe, horsDe, reservesDuPaquet } from '../outils/lieu/citations';
import { dossierGabarit, PAQUET } from '../outils/lieu/source';
import {
  missingSheets,
  placeLots,
  readLots,
  staleSheets,
  STUDIO_MODULE,
} from '../outils/lots-lieux';
import { plan } from '../outils/nouveau';
import type { GameAction } from '../src/actions';
import { ContentError, loadContent, type Content } from '../src/donnees/charger';
import { createPlaceLoader, type PlaceLoader } from '../src/donnees/lieux-a-la-demande';
import {
  hasDrawnPortrait,
  loadPlacePortraits,
  loadStartPortraits,
} from '../src/interface/portrait';
import { restoreWorld, savedPlaces, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { createSession, type Session } from '../src/session';
import { idleInput } from '../src/simulation/noyau/entrees';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { storyOf } from '../src/simulation/quetes/faits';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { foreseenPlaces } from '../src/simulation/voyage';
import { dataFiles, newSim } from './aides';
import { contextOf, wait } from './aides-l3';
import { askToLeave, shareAll, type Files } from './aides-lots';
import { HAUTEFONTE, hautefonteFiles, storyFiles } from './aides-hautefonte';

const declared = readLots(PAQUET).find((l) => l.place === HAUTEFONTE);
if (declared === undefined) throw new Error('Hautefonte sans lot.json');

/** Une machine: son contenu de démarrage, son chargeur, et le journal de ce qu'il a lu. */
function machine(
  start: Files,
  lot: Files,
  lateMs = 0,
): { content: Content; places: PlaceLoader; read: string[] } {
  const read: string[] = [];
  const content = loadContent(start, new Set([HAUTEFONTE]));
  const places = createPlaceLoader({
    content,
    read: async (place) => {
      read.push(place);
      await loadPlacePortraits(place);
      await new Promise((resolve) => setTimeout(resolve, lateMs));
      return lot;
    },
  });
  return { content, places, read };
}

describe('lots de Hautefonte', () => {
  let files: Files;
  let start: Files;
  let lot: Files;

  beforeAll(async () => {
    files = await hautefonteFiles();
    const shared = shareAll(files, [declared]);
    start = shared.start;
    // La foule n'a rien à voir avec les lots et son contrôle est long: un seul test la garde.
    lot = Object.fromEntries(
      Object.entries(shared.lotOf(HAUTEFONTE)).filter(([file]) => !file.endsWith('/foule.json')),
    );
    await loadStartPortraits();
  });

  it('fermé: connu du jeu, mais aucun lot lu, même au départ de l’autorail', () => {
    const place = `lieux/${HAUTEFONTE}/lieu.json`;
    const closed = { ...start, [place]: { ...(start[place] as object), open: false } };
    const { content, places, read } = machine(closed, lot);
    expect(content.places[HAUTEFONTE]).toBeUndefined();
    expect(content.awaited[HAUTEFONTE]?.name).toBe('Hautefonte');
    const sim = newSim(content);
    askToLeave(sim, HAUTEFONTE, 'a-suivre-hautefonte');
    places.request(foreseenPlaces(content, sim.world));
    const events = wait(sim, 3);
    expect(events.map((e) => e.type)).toContain('chapter_ended');
    expect(places.busy()).toBe(false);
    expect(read).toEqual([]);
    expect(hasDrawnPortrait('nanou')).toBe(false);
  });

  it('ouvert: la scène du départ suffit à faire venir les lots, et le départ les attend', () => {
    const { content } = machine(start, lot);
    const sim = newSim(content);
    expect(foreseenPlaces(content, sim.world)).toEqual([]);
    const story = storyOf(sim.world);
    story.scene = null;
    story.queue = [];
    expect(queueScene(contextOf(sim), 'en-voiture', 0, HOOKS)).toBe(true);
    expect(foreseenPlaces(content, sim.world)).toEqual([HAUTEFONTE]);
    story.scene = null;
    story.departure = { to: HAUTEFONTE, since: sim.world.tick, ending: null };
    wait(sim, 4);
    // Lots jamais venus: on reste à quai, le départ n'est pas perdu.
    expect(sim.world.common).toMatchObject({ phase: 'day', place: 'aubrune' });
    expect(story.departure).toBeDefined();
  });

  /** Fait tourner les deux séances jusqu'à `until`, un pas après l'autre. */
  async function play(host: Session, guest: Session, until: () => boolean): Promise<void> {
    for (let i = 1; i < 6000 && !until(); i++) {
      host.step(idleInput(i));
      guest.step(idleInput(i));
      await new Promise((resolve) => setTimeout(resolve, 1));
    }
    expect(until()).toBe(true);
  }

  async function together(run: (duo: LocalDuo<GameAction>) => Promise<void>): Promise<void> {
    const duo = await startLocalDuo<GameAction>({
      manifest,
      conditions: { latencyMs: 2, jitterMs: 0, spikeProbability: 0 },
      seed: 5,
    });
    try {
      await duo.start();
      await run(duo);
      expect(duo.logs.filter((entry) => entry.level === 'error')).toEqual([]);
    } finally {
      duo.dispose();
    }
  }

  it('à l’arrivée, chacun lit ses lots avant de voir le lieu', async () => {
    const mine = machine(start, lot);
    const theirs = machine(start, lot);
    await together(async (duo) => {
      const host = createSession({ duo: duo.hostGame, ...mine });
      const guest = createSession({ duo: duo.guestGame, ...theirs });
      const sim = host.hostSim();
      if (sim === null) throw new Error('hôte sans simulation');
      await play(host, guest, () => guest.view.world() !== null);
      expect([mine.read, theirs.read]).toEqual([[], []]);
      askToLeave(sim, HAUTEFONTE, null);
      sim.revisions.common += 1;
      await play(host, guest, () => {
        // Ce que chaque écran lirait à cet instant: jamais le lieu sans ses fiches ni ses portraits.
        for (const { view } of [host, guest]) {
          if (view.world()?.common.place !== HAUTEFONTE) continue;
          expect(view.content.places[HAUTEFONTE]).toBeDefined();
          expect(hasDrawnPortrait('nanou')).toBe(true);
        }
        return guest.view.world()?.common.place === HAUTEFONTE;
      });
      expect([mine.read, theirs.read]).toEqual([[HAUTEFONTE], [HAUTEFONTE]]);
      expect(Object.keys(guest.view.world()?.places[HAUTEFONTE]?.villagers ?? {})).toContain(
        'nanou',
      );
      host.dispose();
      guest.dispose();
    });
  });

  it('un invité plus lent que l’hôte garde le lieu quitté tel quel jusqu’à l’arrivée', async () => {
    const mine = machine(start, lot);
    const theirs = machine(start, lot, 1500);
    await together(async (duo) => {
      const host = createSession({ duo: duo.hostGame, ...mine });
      const guest = createSession({ duo: duo.guestGame, ...theirs });
      const sim = host.hostSim();
      if (sim === null) throw new Error('hôte sans simulation');
      await play(host, guest, () => guest.view.world() !== null);
      const before = guest.view.world()?.players.map((p) => ({ ...p.body }));
      askToLeave(sim, HAUTEFONTE, null);
      sim.revisions.common += 1;
      let apart = 0;
      await play(host, guest, () => {
        const shown = guest.view.frame(1);
        if (shown?.common.place === HAUTEFONTE) return true;
        if (sim.world.common.place === HAUTEFONTE) {
          apart += 1;
          shown?.players.forEach((p, i) => {
            const was = before?.[i] ?? { x: NaN, y: NaN };
            expect(Math.hypot(p.body.x - was.x, p.body.y - was.y)).toBeLessThan(1);
          });
        }
        return false;
      });
      expect(apart).toBeGreaterThan(20);
      host.dispose();
      guest.dispose();
    });
  });

  it('une partie enregistrée à Hautefonte se reprend avec ses fiches, chez les deux', async () => {
    const before = machine(start, lot);
    await before.places.load([HAUTEFONTE]);
    const sim = newSim(before.content);
    askToLeave(sim, HAUTEFONTE, null);
    wait(sim, 2);
    const snapshot = snapshotOf(sim.world, before.content);
    const saved = {
      slot: 1,
      label: snapshot.label,
      gameVersion: manifest.version,
      dataSchema: snapshot.dataSchema,
      data: JSON.parse(JSON.stringify(snapshot.data)) as { players: { member: string }[] },
    };
    expect(savedPlaces(saved)).toContain(HAUTEFONTE);

    const mine = machine(start, lot);
    const theirs = machine(start, lot);
    await together(async (duo) => {
      const ids = [duo.hostGame.host.id, duo.hostGame.guest.id];
      saved.data.players.forEach((p, i) => (p.member = ids[i] ?? ''));
      if (duo.hostGame.role !== 'host') throw new Error('rôle inattendu');
      const hostGame = { ...duo.hostGame, saves: { ...duo.hostGame.saves, loaded: saved } };
      // Une reprise sans les lots est une faute du jeu, jamais une partie refusée.
      expect(() =>
        restoreWorld(mine.content, saved, [duo.hostGame.host, duo.hostGame.guest]),
      ).toThrow(/avant les lots/);
      await mine.places.load(savedPlaces(saved));
      const host = createSession({ duo: hostGame, ...mine });
      const guest = createSession({ duo: duo.guestGame, ...theirs });
      expect(host.notice).toBeNull();
      expect(host.view.world()?.common.place).toBe(HAUTEFONTE);
      await play(host, guest, () => guest.ready());
      expect(guest.view.world()?.common.place).toBe(HAUTEFONTE);
      expect(theirs.content.places[HAUTEFONTE]?.villagers.length).toBeGreaterThan(5);
      host.dispose();
      guest.dispose();
    });
  });

  it('le lieu arrivé après coup est le même que lu au démarrage, foule comprise', async () => {
    const { content, places } = machine(start, shareAll(files, [declared]).lotOf(HAUTEFONTE));
    await places.load([HAUTEFONTE]);
    const whole = loadContent(files);
    expect(content).toEqual(whole);
    for (const table of ['props', 'places'] as const)
      expect(Object.keys(content[table])).toEqual(Object.keys(whole[table]));
  });

  it('une fiche fausse dans un lot arrête le jeu en nommant le fichier', async () => {
    const file = `lieux/${HAUTEFONTE}/habitants/nanou.json`;
    const { places } = machine(start, { ...lot, [file]: { schema: 1 } });
    places.request([HAUTEFONTE]);
    await vi.waitFor(() => {
      expect(places.busy()).toBe(false);
    });
    expect(() => {
      places.check();
    }).toThrow(ContentError);
    expect(() => {
      places.check();
    }).toThrow(/habitants\/nanou\.json/);
  });

  it('chaque visage est dans le lot du lieu, ou au démarrage s’il se montre ailleurs', () => {
    const elsewhere = new Set(
      Object.keys(dataFiles())
        .filter((f) => f.includes('/habitants/') && !f.startsWith(`lieux/${HAUTEFONTE}/`))
        .map((f) => path.basename(f, '.json')),
    );
    for (const file of Object.keys(storyFiles()).filter((f) => f.includes('/habitants/'))) {
      const id = path.basename(file, '.json');
      expect(declared.portraits.includes(id), id).toBe(!elsewhere.has(id));
    }
  });
});

describe('chaque lieu à lots du paquet', () => {
  let files: Files;
  const lots = readLots(PAQUET);
  /** Les lieux à lots dont le contenu est là: Hautefonte assemblée, et tout lieu monté. */
  const mounted = (): typeof lots => lots.filter((l) => `lieux/${l.place}/lieu.json` in files);

  beforeAll(async () => {
    files = await hautefonteFiles();
  });

  it('le démarrage se lit sans eux, puis chacun arrive seul', async () => {
    const present = mounted();
    expect(present.map((l) => l.place)).toContain(HAUTEFONTE);
    const { start, lotOf } = shareAll(files, lots);
    for (const { place } of present) {
      const content = loadContent(start, new Set(present.map((l) => l.place)));
      const places = createPlaceLoader({ content, read: (id) => Promise.resolve(lotOf(id)) });
      await places.load([place]);
      expect(content.places[place], place).toBeDefined();
    }
  });

  it('aucun autre lieu ni le socle ne cite un meuble réservé', () => {
    const reserves = reservesDuPaquet(PAQUET);
    expect(reserves.meuble.size, 'meubles réservés lus').toBeGreaterThan(100);
    expect(reserves.ressource.size, 'ressources réservées lues').toBeGreaterThan(5);
    const { start, lotOf } = shareAll(files, lots);
    const shared = [null, ...lots.map((l) => l.place)].map(
      (here) => [here, here === null ? start : lotOf(here)] as const,
    );
    const cited = shared.flatMap(([here, sheets]) =>
      Object.entries(sheets).flatMap(([file, data]) =>
        citationsDe(data, horsDe(reserves, here)).map((c) => `${file}: ${c.chemin}: « ${c.id} »`),
      ),
    );
    expect(cited).toEqual([]);

    // Un filet bête, sans `citations.ts`: tout texte égal à une fiche réservée, sous n'importe quelle
    // clé sauf `id`. Une clé oubliée ou ignorée à tort par la lecture commune se voit ici.
    const owner = new Map(
      lots.flatMap(({ place, props }) => props.map((p) => [path.basename(p, '.json'), place])),
    );
    const net: string[] = [];
    const walk = (file: string, here: string | null, node: unknown, key = ''): void => {
      if (typeof node === 'string') {
        const place = owner.get(node);
        if (key !== 'id' && place !== undefined && place !== here)
          net.push(`${file}: ${key}: « ${node} » (${place})`);
      } else if (typeof node === 'object' && node !== null)
        for (const [k, value] of Object.entries(node))
          walk(file, here, value, Array.isArray(node) ? key : k);
    };
    for (const [here, sheets] of shared)
      for (const [file, data] of Object.entries(sheets)) walk(file, here, data);
    expect(net).toEqual([]);
  });
});

describe('lieu à lots fermé', () => {
  /** Fichiers que git suit dans le dossier fabriqué d'un lieu, depuis la racine du paquet. */
  function suivis(root: string, place: string): string[] {
    const dossier = `donnees/lieux/${place}`;
    const git = spawnSync('git', ['ls-files', '--', dossier], { cwd: root, encoding: 'utf8' });
    if (git.status !== 0) throw new Error(`git ls-files: ${git.stderr}`);
    return git.stdout.split('\n').filter(Boolean);
  }

  it('n’a aucun fichier versionné sous son dossier fabriqué', () => {
    for (const { place } of readLots(PAQUET)) {
      const fiche = path.join(PAQUET, 'donnees-src', 'lieux', place, 'lieu-du-jeu.json');
      const { open } = JSON.parse(readFileSync(fiche, 'utf8')) as { open?: boolean };
      // Ouvert, il est livré: ses fichiers se versionnent, comme ceux d'Aubrune.
      if (open !== false) continue;
      expect(
        suivis(PAQUET, place),
        `${place} est fermé: monté pour être regardé, il s'efface avant de committer (README du lieu)`,
      ).toEqual([]);
    }
  });

  it('le contrôle voit bien un fichier ajouté, même pas encore committé', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'duo-suivi-'));
    try {
      const file = path.join(root, 'donnees/lieux/ville/carte.json');
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, '{}');
      spawnSync('git', ['init', '-q'], { cwd: root });
      expect(suivis(root, 'ville')).toEqual([]);
      spawnSync('git', ['add', '-A'], { cwd: root });
      expect(suivis(root, 'ville')).toEqual(['donnees/lieux/ville/carte.json']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('gabarit: un lieu de plus', () => {
  const ID = 'lieu-factice';
  let paquet: string;

  beforeAll(() => {
    paquet = mkdtempSync(path.join(tmpdir(), 'duo-lots-'));
  });
  afterAll(() => {
    rmSync(paquet, { recursive: true, force: true });
  });

  const write = (file: string, text: string): void => {
    mkdirSync(path.dirname(path.join(paquet, file)), { recursive: true });
    writeFileSync(path.join(paquet, file), text);
  };

  it('un lot.json, un portrait et une fiche suffisent: deux lots à lui, rien au démarrage', async () => {
    cpSync(path.join(dossierGabarit(), '..', 'lot.jsonc'), path.join(paquet, 'gabarit.jsonc'));
    const lot = readFileSync(path.join(paquet, 'gabarit.jsonc'), 'utf8')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace('"serie-du-lieu"', '"factice"')
      .replace('"habitant-du-lieu"', '"visage-factice"');
    write(`donnees-src/lieux/${ID}/lot.json`, lot);
    write(`donnees/lieux/${ID}/lieu.json`, '{"marque":"fiche-lieu"}');
    write(`donnees/lieux/${ID}/habitants/visage-factice.json`, '{"marque":"fiche-habitant"}');
    write('donnees/commun/meubles/banc-factice.json', '{"series":"factice","marque":"banc-a-lui"}');
    write('donnees/commun/meubles/banc.json', '{"series":null,"marque":"banc-commun"}');
    const portraits = 'assets/commun/interface/portraits';
    write(`${portraits}/visage-factice.svg`, '<svg id="portrait-a-lui"/>');
    write(`${portraits}/firmin.svg`, '<svg id="portrait-commun"/>');
    write(
      'entree.js',
      `import lots from 'virtual:lots/lieux';
       globalThis.jeu = [lots, () => import('virtual:lots/fiches'), () => import('virtual:lots/portraits')];`,
    );
    await build({
      root: paquet,
      configFile: false,
      logLevel: 'silent',
      plugins: [placeLots()],
      build: { rolldownOptions: { input: path.join(paquet, 'entree.js') } },
    });
    const out = path.join(paquet, 'dist', 'assets');
    const chunk = (name: string): string => {
      const file = readdirSync(out).find((f) => f.startsWith(`${name}-`));
      if (file === undefined) throw new Error(`lot ${name} absent: ${readdirSync(out).join(', ')}`);
      return readFileSync(path.join(out, file), 'utf8');
    };
    const marks = [
      'fiche-lieu',
      'fiche-habitant',
      'banc-a-lui',
      'banc-commun',
      'portrait-a-lui',
      'portrait-commun',
    ];
    const inside = (name: string): string[] => marks.filter((mark) => chunk(name).includes(mark));
    expect(inside(`fiches-${ID}`)).toEqual(['fiche-habitant', 'banc-a-lui']);
    expect(inside(`portraits-${ID}`)).toEqual(['portrait-a-lui']);
    const rest = readdirSync(out)
      .filter((f) => !f.includes(ID))
      .map((f) => readFileSync(path.join(out, f), 'utf8'))
      .join('\n');
    expect(marks.filter((mark) => rest.includes(mark))).toEqual([
      'fiche-lieu',
      'banc-commun',
      'portrait-commun',
    ]);
  });

  it('une série sans meuble ou un portrait sans dessin sont refusés en les nommant', () => {
    const file = `donnees-src/lieux/${ID}/lot.json`;
    const lot = {
      schema: 1,
      series: ['factice'],
      portraits: ['visage-factice'],
      pourquoi: 'essai',
    };
    write(file, JSON.stringify({ ...lot, series: ['facitce'] }));
    expect(() => readLots(paquet)).toThrow(/lieu-factice\/lot\.json: série « facitce »/);
    write(file, JSON.stringify({ ...lot, portraits: ['habitant-du-lieu'] }));
    expect(() => readLots(paquet)).toThrow(/lot\.json: portrait « habitant-du-lieu » sans dessin/);
    write(file, JSON.stringify(lot));
    expect(readLots(paquet)).toHaveLength(1);
  });

  it('un lieu monté à moitié se voit; fermé ou entier, rien à dire', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'duo-montage-'));
    const put = (file: string): void => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), '{}');
    };
    try {
      const sheets = ['lot.json', 'plan/sols.json', 'lieu-du-jeu.json', 'dialogues/bonjour.json'];
      for (const file of sheets) put(`donnees-src/lieux/essai/${file}`);
      expect(missingSheets(root, 'essai'), 'fermé').toEqual([]);
      // `pnpm lieu` seul: la carte et le plan, sans l'histoire.
      for (const file of ['carte.json', 'plan.json']) put(`donnees/lieux/essai/${file}`);
      expect(missingSheets(root, 'essai')).toEqual(['dialogues/bonjour.json', 'lieu.json']);
      for (const file of ['lieu.json', 'dialogues/bonjour.json'])
        put(`donnees/lieux/essai/${file}`);
      expect(missingSheets(root, 'essai'), 'entier').toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('une pièce fabriquée absente et une fiche périmée se voient aussi', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'duo-montage-'));
    const put = (file: string, text = '{}'): void => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    };
    try {
      for (const file of ['lieu-du-jeu.json', 'dialogues/bonjour.json', 'foule.json']) {
        put(`donnees-src/lieux/essai/${file}`, '{"texte":"bonjour"}');
        put(`donnees/lieux/essai/${file.replace('-du-jeu', '')}`, '{ "texte": "bonjour" }\n');
      }
      put('donnees-src/lieux/essai/plan/interieurs/salle.json');
      for (const file of ['carte.json', 'plan.json']) put(`donnees/lieux/essai/${file}`);
      expect(missingSheets(root, 'essai')).toEqual(['interieurs/salle.json']);
      put('donnees/lieux/essai/interieurs/salle.json');
      expect(missingSheets(root, 'essai')).toEqual([]);
      expect(staleSheets(root, 'essai'), 'même contenu, autre mise en forme').toEqual([]);
      put('donnees-src/lieux/essai/dialogues/bonjour.json', '{"texte":"bonjour, toi"}');
      expect(staleSheets(root, 'essai')).toEqual(['dialogues/bonjour.json']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('ressources réservées: hors du démarrage, présentes à l’arrivée, une déclaration fausse arrête', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'duo-ressources-'));
    const put = (file: string, value: unknown): void => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), JSON.stringify(value));
    };
    try {
      const lot = { schema: 1, series: [], portraits: [], pourquoi: 'essai' };
      put('donnees/commun/ressources/caisse.json', {});
      put('donnees-src/lieux/ville/lot.json', { ...lot, ressources: ['caisse'] });
      expect(readLots(root)[0]?.props).toEqual(['/donnees/commun/ressources/caisse.json']);
      put('donnees-src/lieux/ville/lot.json', { ...lot, ressources: ['caise'] });
      expect(() => readLots(root)).toThrow(/ville\/lot\.json: ressource « caise » sans fiche/);
      put('donnees-src/lieux/bourg/lot.json', { ...lot, ressources: ['caisse'] });
      put('donnees-src/lieux/ville/lot.json', { ...lot, ressources: ['caisse'] });
      expect(() => readLots(root)).toThrow(/ressource « caisse » déjà dans le lot de bourg/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }

    // Une vraie fiche, réservée au lieu du gabarit.
    const files = dataFiles();
    for (const file of plan(path.join(PAQUET, 'donnees', '_gabarits'), 'lieu', ID, null))
      files[file.path] = file.value;
    const base = files['commun/ressources/fouille-roche.json'] as Record<string, unknown>;
    files['commun/ressources/fouille-factice.json'] = { ...base, id: 'fouille-factice' };
    const props = ['/donnees/commun/ressources/fouille-factice.json'];
    const { start, lotOf } = shareAll(files, [{ place: ID, props }]);
    const content = loadContent(start, new Set([ID]));
    expect(content.resources['fouille-factice']).toBeUndefined();
    const places = createPlaceLoader({ content, read: () => Promise.resolve(lotOf(ID)) });
    await places.load([ID]);
    expect(content.resources['fouille-factice']?.id).toBe('fouille-factice');
    expect(content.resources['fouille-roche']).toBeDefined();
  });

  it('FB06: une ressource réservée citée hors du lot est refusée à la fabrication, lot nommé', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'duo-ressources-'));
    const put = (file: string, value: unknown): void => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), JSON.stringify(value));
    };
    const prop = (series: string | null): object => ({
      series,
      bricks: [{ brick: 'harvest', resource: 'caisse' }],
    });
    try {
      put('donnees/commun/ressources/caisse.json', { id: 'caisse' });
      // Un meuble du même nom que la ressource ne la cite pas.
      put('donnees/commun/meubles/caisse.json', { id: 'caisse', series: null, bricks: [] });
      put('donnees/lieux/bourg/carte.json', { objects: [{ id: 'a', type: 'caisse' }] });
      put('donnees/commun/meubles/tas.json', prop('rue'));
      put('donnees/lieux/ville/carte.json', { objects: [{ id: 'b', resource: 'caisse' }] });
      put('donnees-src/lieux/ville/lot.json', {
        ...{ schema: 1, series: ['rue'], portraits: [], pourquoi: 'essai' },
        ressources: ['caisse'],
      });
      expect(readLots(root), 'le lieu et ses meubles la citent').toHaveLength(1);

      put('donnees/commun/meubles/tas-commun.json', prop(null));
      expect(() => readLots(root)).toThrow(
        /ville\/lot\.json: ressource « caisse » réservée au lot de ville, mais citée par donnees\/commun\/meubles\/tas-commun\.json/,
      );
      rmSync(path.join(root, 'donnees/commun/meubles/tas-commun.json'));
      put('donnees/lieux/bourg/carte.json', { objects: [{ id: 'a', resource: 'caisse' }] });
      expect(() => readLots(root)).toThrow(
        /réservée au lot de ville, mais citée par donnees\/lieux\/bourg\/carte\.json/,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('FD04, FD07: citée par un meuble réservé posé ailleurs, elle est refusée; l’Atelier s’ouvre quand même', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'duo-ressources-'));
    const put = (file: string, value: unknown): void => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), JSON.stringify(value));
    };
    try {
      put('donnees/commun/ressources/caisse.json', { id: 'caisse' });
      put('donnees/commun/meubles/tas.json', {
        ...{ id: 'tas', series: 'rue' },
        bricks: [{ brick: 'harvest', resource: 'caisse' }],
      });
      put('donnees/lieux/ville/carte.json', { objects: [{ id: 'a', type: 'tas' }] });
      put('donnees-src/lieux/ville/lot.json', {
        ...{ schema: 1, series: ['rue'], portraits: [], pourquoi: 'essai' },
        ressources: ['caisse'],
      });
      expect(readLots(root)).toHaveLength(1);
      put('donnees/lieux/bourg/interieurs/cave.json', { objects: [{ id: 'b', type: 'tas' }] });
      const faute =
        /ressource « caisse » réservée au lot de ville, mais citée par donnees\/lieux\/bourg\/interieurs\/cave\.json \(meuble « tas »\)/;
      expect(() => readLots(root)).toThrow(faute);

      // La fabrication refuse; un serveur (Atelier, `pnpm dev`) laisse la fiche au démarrage et le dit.
      const plugin = placeLots() as unknown as {
        configResolved(config: object): void;
        load(id: string): string;
      };
      plugin.configResolved({ root, command: 'build' });
      expect(() => plugin.load('\0virtual:lots/fiches')).toThrow(faute);
      plugin.configResolved({ root, command: 'serve' });
      expect(plugin.load('\0virtual:lots/fiches')).not.toContain(
        '!/donnees/commun/ressources/caisse',
      );
      expect(plugin.load(STUDIO_MODULE)).toMatch(faute);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('FD04: le refus voit aussi une boutique, une récompense, une recette; pas un `type` qui n’est pas un meuble', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'duo-ressources-'));
    const put = (file: string, value: unknown): void => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), JSON.stringify(value));
    };
    try {
      put('donnees/commun/ressources/caisse.json', { id: 'caisse' });
      put('donnees/commun/meubles/tas.json', {
        ...{ id: 'tas', series: 'rue' },
        bricks: [{ brick: 'harvest', resource: 'caisse' }],
      });
      put('donnees-src/lieux/ville/lot.json', {
        ...{ schema: 1, series: ['rue'], portraits: [], pourquoi: 'essai' },
        ressources: ['caisse'],
      });
      // Un objet du sac du même nom, un événement ou une condition de ce type: aucun meuble.
      put('donnees/commun/objets/tas.json', { id: 'tas', name: 'Tas' });
      put('donnees/lieux/bourg/quetes/q.json', { when: [{ type: 'tas', key: 'x' }] });
      put('donnees/_gabarits/exemple.json', { objects: [{ type: 'tas', x: 1, y: 1 }] });
      expect(readLots(root)).toHaveLength(1);
      for (const [file, value] of [
        ['donnees/lieux/bourg/commerces/bazar.json', { sells: [{ prop: 'tas', price: 1 }] }],
        ['donnees/lieux/bourg/quetes/don.json', { reward: { furniture: ['tas'] } }],
        ['donnees/commun/recettes/r.json', { output: { prop: 'tas' } }],
        ['donnees/lieux/bourg/carte.json', { objects: [{ id: 'a', type: 'tas', x: 1, y: 2 }] }],
      ] as const) {
        put(file, value);
        expect(() => readLots(root), file).toThrow(`mais citée par ${file} (meuble « tas »)`);
        rmSync(path.join(root, file));
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('une série réservée: la fabrication refuse son meuble cité ailleurs, la même règle que le contrôle d’un lieu', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'duo-reserves-'));
    const put = (file: string, value: unknown): void => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), JSON.stringify(value));
    };
    try {
      put('donnees/commun/meubles/lampe.json', { id: 'lampe', series: 'rue', bricks: [] });
      put('donnees/lieux/ville/carte.json', { objects: [{ id: 'a', type: 'lampe' }] });
      put('donnees-src/lieux/ville/lot.json', {
        ...{ schema: 1, series: ['rue'], portraits: [], pourquoi: 'essai' },
      });
      expect(readLots(root)).toHaveLength(1);
      put('donnees/lieux/bourg/logements/chez-soi.json', { stock: { lampe: 2 } });
      expect(() => readLots(root)).toThrow(
        'meuble « lampe » réservé au lot de ville, mais cité par donnees/lieux/bourg/logements/chez-soi.json',
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  describe('FG: réserves d’un paquet factice', () => {
    let root = '';
    const put = (file: string, value: unknown): void => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(
        path.join(root, file),
        typeof value === 'string' ? value : JSON.stringify(value),
      );
    };
    const LOT = { schema: 1, series: ['rue'], portraits: [], pourquoi: 'essai' };
    beforeEach(() => {
      root = mkdtempSync(path.join(tmpdir(), 'duo-reserves-'));
      put('donnees/commun/ressources/caisse.json', { id: 'caisse' });
      put('donnees/commun/meubles/tas.json', { id: 'tas', series: 'rue', bricks: [] });
      put('donnees-src/lieux/ville/lot.json', { ...LOT, ressources: ['caisse'] });
    });
    afterEach(() => {
      rmSync(root, { recursive: true, force: true });
    });

    it('FG03, FG06: le refus dit le fichier, le chemin de la clé, le lieu et quoi faire', () => {
      put('donnees/lieux/bourg/carte.json', { objects: [{ id: 'a', type: 'tas', x: 1, y: 2 }] });
      expect(() => readLots(root)).toThrow(
        /« tas » réservé au lot de ville.*bourg\/carte\.json, en « objects\[0\]\.type » \(« a »\).*À faire: .*autre meuble.*renommer.*« series »/s,
      );
      put('donnees/lieux/bourg/carte.json', { objects: [{ id: 'a', resource: 'caisse' }] });
      expect(() => readLots(root)).toThrow(
        /« caisse » réservée.*en « objects\[0\]\.resource » \(« a »\).*À faire: .*« ressources »/s,
      );
    });

    it('FG03: `item` nomme un objet de sac: du même nom qu’un meuble réservé, il ne le cite pas', () => {
      // Le vrai homonyme: un objet de sac « tas », sans meuble, à côté du meuble réservé « tas ».
      put('donnees/commun/objets/tas.json', { id: 'tas' });
      put('donnees/lieux/bourg/commerces/bazar.json', { sells: [{ item: 'tas', price: 1 }] });
      expect(readLots(root)).toHaveLength(1);
      // La fiche d'un objet qui se pose, elle, cite son meuble; tout autre champ aussi.
      put('donnees/commun/objets/tas.json', { id: 'tas', prop: 'tas' });
      expect(() => readLots(root)).toThrow(/objets\/tas\.json, en « prop »/);
      rmSync(path.join(root, 'donnees/commun/objets/tas.json'));
      put('donnees/lieux/bourg/commerces/bazar.json', { sells: [{ prop: 'tas', item: 'pain' }] });
      expect(() => readLots(root)).toThrow(/en « sells\[0\]\.prop »/);
    });

    it.each([
      ['items', { when: [{ type: 'item_owned', items: ['pain', 'tas'], count: 1 }] }],
      ['loved', { gifts: { loved: ['tas'], liked: ['tas'], disliked: ['tas'] } }],
      ['dailyNeeds', { dailyNeeds: ['tas'] }],
      ['seed', { seed: 'tas' }],
      ['bait', { bait: 'tas' }],
      ['ticket', { fare: { ticket: 'tas' } }],
      ['accepts', { bricks: [{ brick: 'feed', accepts: ['tas'] }] }],
    ])('FL02: `%s` nomme aussi un objet de sac; le même nom ailleurs reste refusé', (_, sheet) => {
      put('donnees/commun/objets/tas.json', { id: 'tas' });
      put('donnees/lieux/bourg/fiche.json', sheet);
      expect(readLots(root)).toHaveLength(1);
      put('donnees/lieux/bourg/fiche.json', { ...sheet, reward: { furniture: ['tas'] } });
      expect(() => readLots(root)).toThrow(/en « reward\.furniture\[0\] »/);
      // Un objet posé, glissé sous un champ d'objet de sac, se lit toujours.
      const [champ = ''] = Object.keys(sheet);
      put('donnees/lieux/bourg/fiche.json', { [champ]: [{ id: 'a', type: 'tas' }] });
      expect(() => readLots(root)).toThrow(/\[0\]\.type »/);
    });

    it('FG02: la végétation n’est pas un meuble; un type de ressource compte si sa nature est au plan', () => {
      const plan = {
        vegetation: [{ essences: ['tas'], modeles: ['tas'] }],
        type_ressource: { fouille: 'tas' },
      };
      put('donnees/lieux/bourg/plan.json', { ...plan, ressources: [{ id: 'r', nature: 'bois' }] });
      expect(readLots(root)).toHaveLength(1);
      put('donnees/lieux/bourg/plan.json', {
        ...plan,
        ressources: [{ id: 'r', nature: 'fouille', x: 1, y: 2 }],
      });
      expect(() => readLots(root)).toThrow(/en « type_ressource\.fouille »/);
    });

    it('FJ04: un second lieu à lots, pas monté, est lu dans ses sources', () => {
      put('donnees-src/lieux/combe/lot.json', { ...LOT, series: [] });
      put('donnees-src/lieux/combe/quetes/q.json', { reward: { prop: 'pain' } });
      expect(readLots(root)).toHaveLength(2);
      put('donnees-src/lieux/combe/quetes/q.json', { reward: { prop: 'tas' } });
      expect(() => readLots(root)).toThrow(
        /cité par donnees-src\/lieux\/combe\/quetes\/q\.json, en « reward\.prop »/,
      );
      rmSync(path.join(root, 'donnees-src/lieux/combe'), { recursive: true });
      put('donnees-src/lieux/ville/quetes/q.json', { reward: { prop: 'tas' } });
      expect(readLots(root), 'chez lui').toHaveLength(1);
    });

    it('FJ06: une nature sans aucune ressource placée ne pose pas son meuble', () => {
      const plan = (extra: object): object => ({
        type_ressource: { fouille: 'tas' },
        ressources: [{ id: 'r', nature: 'fouille', ...extra }],
      });
      put('donnees/lieux/bourg/plan.json', plan({ noeud: 'gue' }));
      expect(readLots(root)).toHaveLength(1);
      put('donnees/lieux/bourg/plan.json', plan({ x: 1, y: 2 }));
      expect(() => readLots(root)).toThrow(/en « type_ressource\.fouille »/);
    });

    it('FG04: un JSON illisible est nommé, d’où qu’il vienne', () => {
      for (const file of [
        'donnees/commun/meubles/lampe.json',
        'donnees/lieux/bourg/carte.json',
        'donnees-src/lieux/bourg/lot.json',
      ]) {
        put(file, '{ "id": ');
        expect(() => readLots(root), file).toThrow(new RegExp(`${file}: JSON illisible`));
        rmSync(path.join(root, file));
      }
    });
  });

  it('FB06: en jeu, une ressource réservée à un autre lot est nommée avec ce lot', () => {
    const files = dataFiles();
    const id = 'fouille-roche';
    const start = Object.fromEntries(
      Object.entries(files).filter(([file]) => file !== `commun/ressources/${id}.json`),
    );
    const reserved = new Map([[id, ID]]);
    expect(() => loadContent(start, new Set(), reserved)).toThrow(
      /ressource « fouille-roche » réservée au lot de lieu-factice/,
    );
    expect(() => loadContent(start)).toThrow(/ressource inconnue « fouille-roche »/);
  });

  it('le lieu du gabarit, arrivé par son lot, est jouable comme les autres', async () => {
    const files = dataFiles();
    for (const file of plan(path.join(PAQUET, 'donnees', '_gabarits'), 'lieu', ID, null))
      files[file.path] = file.value;
    const { start, lotOf } = shareAll(files, [{ place: ID, props: [] }]);
    const content = loadContent(start, new Set([ID]));
    expect(content.places[ID]).toBeUndefined();
    const places = createPlaceLoader({ content, read: () => Promise.resolve(lotOf(ID)) });
    await places.load([ID]);
    expect(content.places[ID]?.map.points.descente).toBeDefined();
    expect(content.awaited[ID]).toBeUndefined();
  });
});
