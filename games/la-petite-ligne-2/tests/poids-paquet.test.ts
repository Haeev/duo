// Poids du paquet du jeu par famille de fichiers livrés: une dérive se voit ici avant d'arriver
// sur le PC du client (graphique intégré, disque inconnu). Les budgets partent du relevé du
// 2026-11-11, avec la place du contenu d'Aubrune encore attendu (tenues, modèles repris,
// vignettes); les dépasser demande une décision (compresser, charger à la demande, ou relever
// le budget en le disant). Le code fabriqué a son propre
// garde-fou dans `outils/budget-code.ts` (plafonds: `vite.config.ts`). Les sons, les décors, les fiches et les
// portraits se comptent par lieu (ADR 0029).
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { missingSheets, readLots, staleSheets } from '../outils/lots-lieux';
import { LATE_DECORS } from '../src/rendu/lieu/decors-manifeste';

const ROOT = path.join(import.meta.dirname, '..');
const MO = 1024 * 1024;
const DECORS = 'assets/commun/decors';

interface Family {
  readonly id: string;
  /** Dossiers parcourus (récursivement), relatifs au paquet. */
  readonly dirs: readonly string[];
  readonly ext: string;
  /** Retenus seulement: chemins relatifs qui commencent par l'un de ces préfixes. */
  readonly only?: readonly string[];
  /** Exclus: chemins relatifs qui commencent par l'un de ces préfixes. */
  readonly skip?: readonly string[];
  readonly maxBytes: number;
  readonly maxFiles: number;
  /** Lieu à qui sont ces fichiers; absent: Aubrune et le socle. */
  readonly place?: string;
}

interface Limits {
  readonly maxBytes: number;
  readonly maxFiles: number;
}

interface Budget extends Limits {
  /** Débuts de chemin des fichiers propres au lieu, relatifs au paquet. */
  readonly prefixes: readonly string[];
}

interface Place {
  readonly id: string;
  /** Absent: le lieu n'a rien à lui dans cette famille. */
  readonly sons?: Budget;
  readonly décors?: Budget;
  /** Sources de ses deux lots (`lot.json` du lieu): les fichiers viennent de la déclaration. */
  readonly fiches: Limits;
  readonly portraits?: Limits;
}

/** Ce que les lots déclarés réclament, en débuts de chemin relatifs au paquet. */
const LOTS = new Map(
  readLots(ROOT).map(({ place, props, portraits, decors }) => [
    place,
    {
      decors,
      fiches: [`donnees/lieux/${place}/`, ...props.map((file) => file.slice(1))],
      portraits: portraits.map((id) => `assets/commun/interface/portraits/${id}.svg`),
    },
  ]),
);

/**
 * Lieux qui ont leurs propres budgets (ADR 0029). Aubrune n'y figure pas:
 * tout ce qu'aucun lieu ne réclame compte dans les familles « sons » et « décors ». Un nouveau
 * lieu (Combe-Veilleuse) ajoute son entrée quand il livre ses premiers fichiers.
 */
const PLACES: readonly Place[] = [
  // Relevé du 2026-12-27: sons 0,20 Mo et 10 fichiers, décors 0,31 Mo et 1 fichier.
  // Décors à 5 Mo et fiches à 320 fichiers: décision du client, questions 64 et 69 du suivi,
  // 29 décembre 2026 (2,5 Mo et 160 fichiers avant).
  {
    id: 'hautefonte',
    sons: { prefixes: ['assets/commun/son/effets/rue-'], maxBytes: 0.8 * MO, maxFiles: 40 },
    décors: { prefixes: ['assets/commun/decors/ville-'], maxBytes: 5 * MO, maxFiles: 6 },
    // Relevé du 2026-12-28, lieu monté: fiches 729 473 octets et 134 fichiers
    // (plus 15 %), portraits 0,33 Mo et 6 fichiers (quatre fois, comme les sons).
    fiches: { maxBytes: 850_000, maxFiles: 320 },
    portraits: { maxBytes: 1.4 * MO, maxFiles: 24 },
  },
];

/** Relevé du 2026-11-11 entre parenthèses (Mo de 1 048 576 octets, fichiers). */
const FAMILIES: readonly Family[] = [
  // (2,28 Mo, 1 383): fiches de données (lot « fichiers », `src/donnees/fichiers.ts`) et
  // manifestes (lot principal), tous embarqués. Plafond de 3,2 à 3,5 Mo: décision du client,
  // question 73 du suivi, 30 décembre 2026 (la ferme d'Aubrune, 67 767 octets); mesure inchangée.
  {
    id: 'données',
    dirs: ['donnees', 'assets'],
    ext: '.json',
    skip: [...LOTS.values()].flatMap((lot) => lot.fiches),
    maxBytes: 3.5 * MO,
    maxFiles: 2000,
  },
  // (2,20 Mo, 26): lot à part (`src/interface/portraits-dessins.ts`).
  {
    id: 'portraits',
    dirs: ['assets/commun/interface/portraits'],
    ext: '.svg',
    skip: [...LOTS.values()].flatMap((lot) => lot.portraits),
    maxBytes: 2.7 * MO,
    maxFiles: 32,
  },
  // (4,05 Mo, 195 avec les objets d'intérieur): chargées à la demande, par adresse.
  {
    id: 'vignettes',
    dirs: ['assets/commun/interface/vignettes'],
    ext: '.svg',
    maxBytes: 5.5 * MO,
    maxFiles: 280,
  },
  // Modèles (Mo, fichiers): bâtiments 13,65 et 28, décors 6,13 et 14, objets 2,01 et 18,
  // personnages 1,20 et 9.
  {
    id: 'bâtiments',
    dirs: ['assets/lieux'],
    ext: '.glb',
    maxBytes: 16 * MO,
    maxFiles: 34,
  },
  {
    id: 'décors',
    dirs: ['assets/commun/decors'],
    ext: '.glb',
    skip: PLACES.flatMap((place) => place.décors?.prefixes ?? []),
    maxBytes: 8.5 * MO,
    maxFiles: 22,
  },
  { id: 'objets', dirs: ['assets/commun/objets'], ext: '.glb', maxBytes: 3.2 * MO, maxFiles: 30 },
  {
    id: 'personnages',
    dirs: ['assets/commun/personnages'],
    ext: '.glb',
    maxBytes: 2.2 * MO,
    maxFiles: 16,
  },
  // (11,09 Mo, 43; sons: 1,17 Mo, 80). Plafond de 12 Mo fixé par la direction sonore (`tests/musique.test.ts`).
  {
    id: 'musiques',
    dirs: ['assets/commun/son/musique'],
    ext: '.ogg',
    maxBytes: 12 * MO,
    maxFiles: 50,
  },
  {
    id: 'sons',
    dirs: ['assets/commun/son'],
    ext: '.ogg',
    skip: ['assets/commun/son/musique', ...PLACES.flatMap((place) => place.sons?.prefixes ?? [])],
    maxBytes: 1.8 * MO,
    // Plafond du nombre relevé de 120 à 150 par le manager (2026-12-04): les quilles et les gestes
    // ajoutent des effets courts; le poids, lui, garde son plafond.
    maxFiles: 150,
  },
  ...PLACES.flatMap(({ id, sons, décors, fiches, portraits }): Family[] => {
    const own: Family[] = [
      {
        id: `fiches ${id}`,
        place: id,
        dirs: ['donnees'],
        ext: '.json',
        only: LOTS.get(id)?.fiches ?? [],
        ...fiches,
      },
    ];
    if (portraits !== undefined)
      own.push({
        id: `portraits ${id}`,
        place: id,
        dirs: ['assets/commun/interface/portraits'],
        ext: '.svg',
        only: LOTS.get(id)?.portraits ?? [],
        ...portraits,
      });
    if (sons !== undefined)
      own.push({
        id: `sons ${id}`,
        place: id,
        dirs: ['assets/commun/son'],
        ext: '.ogg',
        only: sons.prefixes,
        maxBytes: sons.maxBytes,
        maxFiles: sons.maxFiles,
      });
    if (décors !== undefined)
      own.push({
        id: `décors ${id}`,
        place: id,
        dirs: ['assets/commun/decors'],
        ext: '.glb',
        only: décors.prefixes,
        maxBytes: décors.maxBytes,
        maxFiles: décors.maxFiles,
      });
    return own;
  }),
];

/**
 * Total des fichiers livrés relevés ici (hors code et polices): 43,0 Mo le 2026-11-11. Décision du
 * client, question 74 du suivi, 30 décembre 2026 (56 Mo pour tout le jeu avant): 56 Mo pour Aubrune
 * et le socle, plus 10 Mo par lieu ajouté et monté en entier; lieu fermé, le total reste à 56 Mo.
 * 200 Mo est la limite absolue du client (« si réellement justifié »): dépasser 56 Mo plus 10 par
 * lieu demande une raison écrite dans l'ADR 0029 et l'accord du manager.
 */
const TOTAL_BUDGET = 56 * MO;
const PLACE_ALLOWANCE = 10 * MO;
const TOTAL_LIMIT = 200 * MO;

/** Lieux à lots montés en entier: eux seuls ouvrent leurs 10 Mo. Fermé, un lieu n'a pas de dossier. */
const mountedPlaces = (): string[] =>
  [...LOTS.keys()].filter(
    (place) =>
      existsSync(path.join(ROOT, 'donnees/lieux', place)) &&
      missingSheets(ROOT, place).length === 0,
  );

function totalBudget(mounted: number): number {
  return Math.min(TOTAL_BUDGET + mounted * PLACE_ALLOWANCE, TOTAL_LIMIT);
}

function filesOf(family: Family): { bytes: number; files: number } {
  let bytes = 0;
  let files = 0;
  for (const dir of family.dirs)
    for (const entry of readdirSync(path.join(ROOT, dir), {
      recursive: true,
      withFileTypes: true,
    })) {
      if (!entry.isFile() || !entry.name.endsWith(family.ext)) continue;
      const full = path.join(entry.parentPath, entry.name);
      const relative = path.relative(ROOT, full).split(path.sep).join('/');
      if (family.only?.some((prefix) => relative.startsWith(prefix)) === false) continue;
      if (family.skip?.some((prefix) => relative.startsWith(prefix)) === true) continue;
      bytes += statSync(full).size;
      files += 1;
    }
  return { bytes, files };
}

const measured: Record<string, string> = {};

describe('poids du paquet', () => {
  afterAll(() => {
    // Relevé pour les comptes rendus (lu par `vitest run tests/poids-paquet.test.ts`).
    process.stdout.write(`poids par famille: ${JSON.stringify(measured)}\n`);
    // Rangés au budget d'un lieu, ces modèles se paient pourtant au lancement, même lieu fermé
    // (FJ01), sauf ceux que son `lot.json` déclare (`decors`): lus à l'arrivée.
    for (const { id, décors } of PLACES) {
      const early = readdirSync(path.join(ROOT, DECORS)).filter(
        (file) =>
          décors?.prefixes.some((prefix) => `${DECORS}/${file}`.startsWith(prefix)) === true &&
          file.endsWith('.glb') &&
          !LATE_DECORS.has(file) &&
          LOTS.get(id)?.decors.includes(file) !== true,
      );
      const bytes = early.reduce(
        (sum, file) => sum + statSync(path.join(ROOT, DECORS, file)).size,
        0,
      );
      if (bytes > 0)
        process.stdout.write(
          `décors ${id} chargés au démarrage du jeu, lieu fermé compris: ${String(bytes)} octets (${early.join(', ')})\n`,
        );
    }
    // Fabriqué sans ses sources, un lieu paraît léger: le relevé le dit (README du lieu, étape 4).
    for (const place of LOTS.keys()) {
      // Fermé, ses budgets de fiches sont verts sans rien prouver: presque rien n'est là à peser.
      if (!existsSync(path.join(ROOT, 'donnees/lieux', place)))
        process.stdout.write(
          `lieu fermé: ${place}, son dossier n'est pas monté: « fiches ${place} » ne pèse que ses fiches de commun, son budget n'est pas éprouvé\n`,
        );
      const missing = missingSheets(ROOT, place);
      if (missing.length > 0)
        process.stdout.write(
          `lieu incomplet: ${place}, fiches sous-comptées (${String(missing.length)} absentes, dont ${missing.slice(0, 3).join(', ')})\n`,
        );
      const stale = staleSheets(ROOT, place);
      if (stale.length > 0)
        process.stdout.write(
          `lieu périmé: ${place}, ${String(stale.length)} fiches montées ne sont plus celles de leur source, dont ${stale.slice(0, 3).join(', ')}\n`,
        );
    }
  });

  it('chaque lieu à lots a ses budgets', () => {
    // Sans entrée, ses fichiers sortiraient des familles communes sans entrer dans aucune autre.
    for (const [place, lot] of LOTS) {
      const budgets = PLACES.find((p) => p.id === place);
      expect(
        budgets,
        `${place}: entrée absente de PLACES (ADR 0029, recette, étape 7)`,
      ).toBeDefined();
      if (lot.portraits.length > 0)
        expect(budgets?.portraits, `${place}: budget de portraits absent`).toBeDefined();
    }
  });

  it('la rumeur d’Hautefonte compte dans le budget de la ville, et dans aucun autre', () => {
    const owners = FAMILIES.filter(({ ext }) => ext === '.ogg').filter(
      (family) => filesOf({ ...family, ext: 'rue-rumeur.ogg' }).files > 0,
    );
    expect(owners).toMatchObject([{ id: 'sons hautefonte', maxBytes: 0.8 * MO, maxFiles: 40 }]);
  });

  it('chaque famille tient son budget de poids et de nombre de fichiers', () => {
    let total = 0;
    const shares = new Map<string | undefined, number>();
    for (const family of FAMILIES) {
      const { bytes, files } = filesOf(family);
      measured[family.id] = `${(bytes / MO).toFixed(2)} Mo, ${String(files)} fichiers`;
      total += bytes;
      shares.set(family.place, (shares.get(family.place) ?? 0) + bytes);
      expect(files, `${family.id}: aucun fichier, dossier déplacé ?`).toBeGreaterThan(0);
      expect(bytes, `${family.id} (octets)`).toBeLessThanOrEqual(family.maxBytes);
      expect(files, `${family.id} (fichiers)`).toBeLessThanOrEqual(family.maxFiles);
    }
    const mounted = mountedPlaces();
    const allowed = (totalBudget(mounted.length) / MO).toFixed(0);
    measured.total = `${(total / MO).toFixed(2)} Mo sur ${allowed}, lieux montés: ${mounted.join(', ') || 'aucun'}`;
    expect(total, `total, lieux montés: ${mounted.join(', ') || 'aucun'}`).toBeLessThanOrEqual(
      totalBudget(mounted.length),
    );
    // Un lieu trop lourd ne se cache pas derrière les autres, ni Aubrune derrière un lieu.
    for (const [place, bytes] of shares)
      expect(bytes, `part de ${place ?? 'Aubrune et du socle'} (octets)`).toBeLessThanOrEqual(
        place === undefined ? TOTAL_BUDGET : PLACE_ALLOWANCE,
      );
  });

  it('le total s’ouvre de 10 Mo par lieu monté, jamais au-delà de 200 Mo', () => {
    expect([0, 1, 2].map((n) => totalBudget(n) / MO)).toEqual([56, 66, 76]);
    expect(totalBudget(100) / MO).toBe(200);
  });
});
