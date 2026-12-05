// Foule d'ambiance (ADR 0026, lots F1 et F2): données validées, gabarit, passants calculés de
// l'heure. Lieu d'essai: la gare d'essai, à qui le test ajoute deux nœuds de graphe et une foule.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ContentError, loadContent, type Content, type PlaceContent } from '../src/donnees/charger';
import type { CrowdCorridorDef, CrowdDef } from '../src/donnees/schemas/foule';
import type { MapDef } from '../src/donnees/schemas/lieu';
import { crowdProblems } from '../src/donnees/valider-foule';
import {
  crowdAtTime,
  crowdDensity,
  prepareCrowd,
  type CrowdPlan,
  type CrowdRect,
  type CrowdWalker,
} from '../src/simulation/foule';
import { CROWD } from '../src/simulation/foule/reglages';
import { plan as planTemplate } from '../outils/nouveau';
import { dataFiles, SEED } from './aides';

type Json = Record<string, unknown>;
const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));
const PLACE = 'essai-gare';
const DAY = 3;
const EVERYWHERE: CrowdRect = { minX: -1e4, minY: -1e4, maxX: 1e4, maxY: 1e4 };

/** Une rue de 14 m en coude (6 m puis 8 m) sur la gare d'essai. */
const NODES = {
  'rue-ouest': { x: 6, y: 30 },
  'rue-coude': { x: 12, y: 30 },
  'rue-sud': { x: 12, y: 38 },
};

function crowdFile(extra: Partial<CrowdDef> = {}): CrowdDef {
  return {
    schema: 1,
    pourquoi: 'Foule d’essai.',
    cap: 64,
    zones: {
      centre: {
        keys: [
          { minute: 0, density: 0.05 },
          { minute: 360, density: 0.05 },
          { minute: 495, density: 0.9 },
          { minute: 630, density: 0.35 },
          { minute: 735, density: 0.7 },
          { minute: 900, density: 0.35 },
          { minute: 1080, density: 1 },
          { minute: 1260, density: 0.25 },
          { minute: 1410, density: 0.05 },
        ],
        pourquoi: 'Courbe à deux sommets.',
      },
    },
    corridors: {
      rue: {
        zone: 'centre',
        nodes: ['rue-ouest', 'rue-coude', 'rue-sud'],
        width: 5,
        capacity: 10,
        ends: { from: 'Arrêt.', to: 'Porte.' },
        pourquoi: 'Rue d’essai.',
      },
    },
    ...extra,
  };
}

function withCrowd(crowd: unknown, nodes: Json = NODES): Content {
  const files = dataFiles() as Record<string, Json>;
  const map = files[`lieux/${PLACE}/carte.json`];
  if (map === undefined) throw new Error('carte absente');
  map.graph = { nodes, edges: [] };
  files[`lieux/${PLACE}/foule.json`] = crowd as Json;
  return loadContent(files);
}

function placeOf(content: Content): PlaceContent {
  const place = content.places[PLACE];
  if (place === undefined) throw new Error('lieu absent');
  return place;
}

function planOf(content: Content, seed = SEED): CrowdPlan {
  const plan = prepareCrowd(placeOf(content), seed, content.settings.clock.secondsPerHour);
  if (plan === null) throw new Error('foule absente');
  return plan;
}

const CONTENT = withCrowd(crowdFile());
const PLAN = planOf(CONTENT);

function at(plan: CrowdPlan, minutes: number, rect: CrowdRect = EVERYWHERE): CrowdWalker[] {
  const out: CrowdWalker[] = [];
  const n = crowdAtTime(plan, DAY * 1440 + minutes, rect, out);
  return out.slice(0, n).map((walker) => ({ ...walker }));
}

describe('foule: données', () => {
  it('un lieu sans foule.json n’en a pas (Aubrune et la gare d’essai telles quelles)', () => {
    const plain = loadContent(dataFiles());
    for (const place of Object.values(plain.places)) expect(place.crowd).toBeNull();
    expect(prepareCrowd(placeOf(plain), SEED, 125)).toBeNull();
  });

  it('gabarit: la foule tirée du gabarit, posée sur deux nœuds du plan, donne des passants sans autre changement', () => {
    const files = dataFiles() as Record<string, Json>;
    const [file] = planTemplate(TEMPLATE_DIR, 'foule', 'foule', PLACE);
    if (file === undefined) throw new Error('gabarit absent');
    expect(file.path).toBe(`lieux/${PLACE}/foule.json`);
    files[file.path] = file.value;
    const map = files[`lieux/${PLACE}/carte.json`];
    if (map === undefined) throw new Error('carte absente');
    map.graph = {
      nodes: { 'exemple-noeud-a': { x: 5, y: 30 }, 'exemple-noeud-b': { x: 19, y: 30 } },
      edges: [],
    };
    const content = loadContent(files);
    const place = placeOf(content);
    expect(place.crowd?.corridors['exemple-rue']?.capacity).toBe(6);
    const plan = planOf(content);
    // À la pointe du soir (densité 1): environ deux fois six passants sur la rue.
    let total = 0;
    for (let k = 0; k < 40; k++) total += at(plan, 1080 + k * 0.5).length;
    expect(total / 40).toBeGreaterThan(8);
    expect(total / 40).toBeLessThan(16);
  });

  it('refuse un nœud absent du graphe, une zone inconnue, un couloir trop étroit', () => {
    const bad = crowdFile({
      corridors: {
        rue: {
          zone: 'nulle-part',
          nodes: ['rue-ouest', 'rue-fantome'],
          width: 5,
          capacity: 4,
          ends: { from: 'a', to: 'b' },
          pourquoi: 'c',
        },
      },
    });
    expect(() => withCrowd(bad)).toThrow(ContentError);
    try {
      withCrowd(bad);
    } catch (error) {
      const problems = (error as ContentError).problems.join('\n');
      expect(problems).toMatch(/rue-fantome.*absent du graphe/);
      expect(problems).toMatch(/nulle-part.*absente/);
    }
    const narrow = crowdFile();
    const rue = narrow.corridors.rue;
    if (rue === undefined) throw new Error('rue');
    expect(() => withCrowd({ ...narrow, corridors: { rue: { ...rue, width: 2 } } })).toThrow(
      /width/,
    );
  });

  it('refuse un couloir qui frôle une porte qu’il ne dessert pas, admet celle de son bout', () => {
    const map = placeOf(CONTENT).map;
    const crowd = crowdFile();
    const door = (x: number, y: number): MapDef => ({
      ...map,
      doors: { porte: { x, y, facing: 0, to: 'ailleurs' } },
    });
    // À 0,6 m de l'axe, au milieu du premier tronçon.
    expect(crowdProblems('foule.json', door(9, 30.6), crowd).join()).toMatch(/porte « porte »/);
    // Au bout sud: le couloir y entre, c'est sa raison d'être.
    expect(crowdProblems('foule.json', door(12, 38.5), crowd)).toEqual([]);
    // À 2 m de l'axe: rien à redire.
    expect(crowdProblems('foule.json', door(9, 32), crowd)).toEqual([]);
  });
});

describe('foule: passants calculés de l’heure', () => {
  it('déterministe: deux machines (deux chargements) donnent les mêmes passants, au bit près', () => {
    const other = planOf(withCrowd(crowdFile()));
    for (const minutes of [0, 495.25, 735.5, 1080, 1439.9]) {
      expect(at(other, minutes)).toEqual(at(PLAN, minutes));
    }
    // Une autre partie (autre graine) a une autre foule.
    expect(at(planOf(CONTENT, SEED + 1), 1080)).not.toEqual(at(PLAN, 1080));
  });

  it('la position à une minute ne dépend pas du chemin pour y arriver (un saut contre cent pas)', () => {
    const direct = at(PLAN, 1081.5);
    const out: CrowdWalker[] = [];
    for (let k = 0; k <= 100; k++)
      crowdAtTime(PLAN, DAY * 1440 + 1080 + k * 0.015, EVERYWHERE, out);
    expect(at(PLAN, 1081.5)).toEqual(direct);
  });

  it('densité par heure: deux pointes, rapport pointe sur nuit d’au moins 5 (C5), capacité tenue à densité 1', () => {
    expect(crowdDensity(crowdFile(), 'centre', 1080)).toBe(1);
    expect(crowdDensity(crowdFile(), 'centre', 30)).toBeCloseTo(0.05, 5);
    expect(crowdDensity(crowdFile(), 'inconnue', 600)).toBe(0);
    const mean = (minutes: number): number => {
      let total = 0;
      for (let k = 0; k < 120; k++) total += at(PLAN, minutes + k * 0.25).length;
      return total / 120;
    };
    const peak = mean(1065);
    const night = mean(150);
    // Densité 1: dix passants par sens, deux sens, à 15 % près.
    expect(peak).toBeGreaterThan(17);
    expect(peak).toBeLessThan(23);
    expect(peak / Math.max(night, 0.2)).toBeGreaterThanOrEqual(5);
    expect(mean(495)).toBeGreaterThan(mean(630));
  });

  it('continuité: d’une image à l’autre aucun passant ne saute; on n’entre et ne sort que par un bout', () => {
    const minutesPerFrame = 60 / 125 / 60;
    let previous = new Map(at(PLAN, 1080).map((w) => [w.id, w]));
    for (let frame = 1; frame <= 600; frame++) {
      const now = at(PLAN, 1080 + frame * minutesPerFrame);
      const ids = new Set<number>();
      for (const walker of now) {
        ids.add(walker.id);
        const step = walker.speed / 60;
        const before = previous.get(walker.id);
        if (before === undefined) {
          // Entré à cette image: au bout d'où il part.
          expect(walker.along).toBeLessThanOrEqual(step + 1e-9);
          continue;
        }
        // Au coude, le trottoir tourne avec la direction: le trottoir extérieur va un peu plus
        // vite, jamais plus de trois pas de marche par image (aucun saut visible).
        const moved = Math.hypot(walker.x - before.x, walker.y - before.y);
        expect(moved).toBeLessThan(step * 3);
        expect(walker.along).toBeGreaterThan(before.along);
      }
      for (const [id, before] of previous) {
        if (ids.has(id)) continue;
        // Sorti: il était à moins d'un pas de son bout d'arrivée.
        expect(before.length - before.along).toBeLessThanOrEqual(before.speed / 60 + 1e-9);
      }
      previous = new Map(now.map((w) => [w.id, w]));
    }
  });

  it('jamais plus que le plafond du lieu; seulement dans le rectangle demandé', () => {
    const tight = planOf(withCrowd(crowdFile({ cap: 7 })));
    expect(at(tight, 1080).length).toBe(7);
    const rect: CrowdRect = { minX: 0, minY: 0, maxX: 9, maxY: 33 };
    for (const walker of at(PLAN, 1080, rect)) {
      expect(walker.x).toBeLessThanOrEqual(9);
      expect(walker.y).toBeLessThanOrEqual(33);
    }
    expect(at(PLAN, 1080, { minX: 100, minY: 100, maxX: 120, maxY: 120 })).toEqual([]);
  });

  it('chacun marche sur son trottoir de droite, dans le couloir, plus vite que les joueurs au pas', () => {
    const walkers = at(PLAN, 1080);
    expect(walkers.length).toBeGreaterThan(10);
    for (const w of walkers) {
      // Droite de qui marche: normale du couloir pour le premier sens, l'inverse pour l'autre.
      const right = w.dir === 0 ? 1 : -1;
      expect(Math.sign(w.lateral)).toBe(right);
      expect(Math.abs(w.lateral)).toBeLessThanOrEqual(2.5 - CROWD.lane.edge + 1e-9);
      expect(w.low).toBeLessThanOrEqual(0);
      expect(w.high).toBeGreaterThanOrEqual(0);
      expect(w.speed).toBeGreaterThanOrEqual(CROWD.speed.min);
      expect(w.speed).toBeLessThanOrEqual(CROWD.speed.max);
    }
    // Vitesse tirée au départ: 1,75 m/s en moyenne (C3c). Un passant lent reste plus longtemps à
    // l'écran: chaque passant vu compte pour sa vitesse, ce qui rend la moyenne des départs.
    let weighted = 0;
    let weights = 0;
    for (let m = 0; m < 1440; m += 3)
      for (const w of at(PLAN, m)) {
        weighted += w.speed * w.speed;
        weights += w.speed;
      }
    expect(weights).toBeGreaterThan(100);
    expect(weighted / weights).toBeGreaterThan(1.72);
    expect(weighted / weights).toBeLessThan(1.78);
  });

  it('aucune allocation une fois le tableau de sortie à sa taille', () => {
    const out: CrowdWalker[] = [];
    const run = (): void => {
      for (let k = 0; k < 100; k++)
        crowdAtTime(PLAN, DAY * 1440 + 1080 + k * 0.001, EVERYWHERE, out);
    };
    run();
    const kept = [...out];
    run();
    expect(out.length).toBe(kept.length);
    kept.forEach((walker, i) => {
      expect(out[i]).toBe(walker);
    });
  });
});

/**
 * Une petite ville d'essai dessinée (40 x 40 m): une chaussée est-ouest (y 18 à 26) où court une
 * voie de tram noyée (y 22), un ballast (y 30 à 34) sous une voie ferrée (y 32), des façades au
 * nord (y < 12), un arbre sur le trottoir. Les couloirs ne donnent que des nœuds.
 */
function townMap(): MapDef {
  const side = 40;
  const runs: number[] = [];
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const code = y >= 18 && y < 26 ? 1 : y >= 30 && y < 34 ? 2 : 0;
      const last = runs.length - 2;
      if (last >= 0 && runs[last] === code) runs[last + 1] = (runs[last + 1] ?? 0) + 1;
      else runs.push(code, 1);
    }
  const line = (y: number): [number, number][] => [
    [0, y],
    [40, y],
  ];
  return {
    schema: 1,
    width: side,
    height: side,
    blocked: [{ x: 0, y: 0, w: side, h: 12 }],
    points: {},
    objects: [],
    terrain: { legend: ['herbe', 'route', 'voie'], runs },
    graph: {
      nodes: {
        'nord-o': { x: 2, y: 15 },
        'nord-e': { x: 38, y: 15 },
        'axe-o': { x: 2, y: 22 },
        'axe-e': { x: 38, y: 22 },
        'passage-n': { x: 10, y: 14 },
        'passage-s': { x: 10, y: 28 },
        'fer-n': { x: 25, y: 28 },
        'fer-s': { x: 25, y: 37 },
      },
      edges: [
        { a: 'axe-o', b: 'axe-e', kind: 'route', lock: null },
        { a: 'nord-o', b: 'nord-e', kind: 'rue', lock: null },
        { a: 'passage-n', b: 'passage-s', kind: 'rue', lock: null },
        { a: 'fer-n', b: 'fer-s', kind: 'rue', lock: null },
      ],
    },
    rails: [
      { id: 'tram', points: line(22) },
      { id: 'fer', points: line(32) },
    ],
  };
}

/** L'arbre du trottoir nord (emprise de 1 m), au milieu de la bande où l'on marcherait. */
const TREE = [{ x: 30, y: 14.5, w: 1, h: 1 }];

function townCrowd(id: string, nodes: string[], extra: Partial<CrowdCorridorDef> = {}): CrowdDef {
  return crowdFile({
    corridors: {
      [id]: {
        zone: 'centre',
        nodes,
        width: 8,
        capacity: 6,
        ends: { from: 'a', to: 'b' },
        pourquoi: 'essai',
        ...extra,
      },
    },
  });
}

describe('foule: trottoirs lus de la carte, rails du tram et voies ferrées', () => {
  it('le trottoir se calcule de la carte (bordure, façade, arbre), sans coordonnée dans le fichier', () => {
    expect(
      crowdProblems('foule.json', townMap(), townCrowd('rue', ['axe-o', 'axe-e']), TREE),
    ).toEqual([]);
    // Le long d'une façade, sur une place: la largeur du couloir et le mur, l'arbre contourné.
    expect(
      crowdProblems('foule.json', townMap(), townCrowd('nord', ['nord-o', 'nord-e']), TREE),
    ).toEqual([]);
  });

  it('on traverse la voie du tram sur le passage du plan, on ne la longe pas dans la chaussée', () => {
    expect(
      crowdProblems(
        'foule.json',
        townMap(),
        townCrowd('passage', ['passage-n', 'passage-s']),
        TREE,
      ),
    ).toEqual([]);
    // Chaussée imposée nulle: les files longent les rails au milieu de la chaussée.
    const along = crowdProblems(
      'foule.json',
      townMap(),
      townCrowd('long', ['axe-o', 'axe-e'], { roadway: 0, width: 4 }),
      TREE,
    ).join('\n');
    expect(along).toMatch(
      /corridors\.long: tronçon axe-o - axe-e, traverse la voie du tram hors d'un passage piéton/,
    );
  });

  it('une voie ferrée sur son ballast reste interdite, même par une arête piétonne du plan', () => {
    const problems = crowdProblems(
      'foule.json',
      townMap(),
      townCrowd('fer', ['fer-n', 'fer-s']),
      TREE,
    ).join('\n');
    expect(problems).toMatch(/corridors\.fer: tronçon fer-n - fer-s, traverse une voie ferrée/);
  });

  it('un nœud disparu du plan: une erreur claire qui nomme le couloir et le nœud', () => {
    const problems = crowdProblems(
      'foule.json',
      townMap(),
      townCrowd('quai', ['axe-o', 'quai-disparu']),
      TREE,
    ).join('\n');
    expect(problems).toMatch(/corridors\.quai: nœud « quai-disparu » absent du graphe/);
  });
});
