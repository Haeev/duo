// Foule d'une vraie ville (ADR 0026, lots suivants): la foule d'Hautefonte fabriquée par
// `pnpm lieu` depuis `donnees-src/lieux/hautefonte/foule.json`, posée sur la carte du prototype.
// Le lieu n'est pas livré: le test le fabrique en mémoire, comme la chaîne.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fabriquer, type Fabrication } from '../outils/lieu/chaine';
import {
  chargerContexte,
  dossierPlan,
  fichierFoule,
  lirePlan,
  type Contexte,
} from '../outils/lieu/source';
import { loadContent, type Content, type PlaceContent } from '../src/donnees/charger';
import { crowdSpacing, sidestep } from '../src/rendu/foule/evitement';
import { CROWD_LOOK } from '../src/rendu/foule/reglages';
import {
  crowdAtTime,
  prepareCrowd,
  type CrowdPlan,
  type CrowdRect,
  type CrowdWalker,
} from '../src/simulation/foule';
import type * as Foule from '../src/simulation/foule';
import { CROWD } from '../src/simulation/foule/reglages';
import { dataFiles, SEED } from './aides';
import { addHautefonte } from './aides-hautefonte';

const LIEU = 'hautefonte';
const DAY = 4;
const EVERYWHERE: CrowdRect = { minX: -1e4, minY: -1e4, maxX: 1e4, maxY: 1e4 };
/** La place de la Gare vue à la caméra du jeu, largeur de 28 m (scène de la sortie du hall). */
const PLACE_VIEW: CrowdRect = { minX: 107, minY: 350, maxX: 135, maxY: 378 };

let fabrication: Fabrication;
let content: Content;

/** Le contenu du jeu avec Hautefonte fabriqué (deux appels: deux machines). */
function load(fab: Fabrication): Content {
  const files = dataFiles();
  addHautefonte(files, fab);
  return loadContent(files);
}

/** La ville refaite avec un autre contexte, sans mise en forme: seules les données comptent. */
function refaite(ctx: Contexte): Promise<Fabrication> {
  return fabriquer(lirePlan(dossierPlan(LIEU)), ctx, undefined, { brut: true });
}

function placeOf(c: Content): PlaceContent {
  const place = c.places[LIEU];
  if (place === undefined) throw new Error('lieu absent');
  return place;
}

function planOf(c: Content, seed = SEED): CrowdPlan {
  const plan = prepareCrowd(placeOf(c), seed, c.settings.clock.secondsPerHour);
  if (plan === null) throw new Error('foule absente');
  return plan;
}

function at(plan: CrowdPlan, minutes: number, rect: CrowdRect = EVERYWHERE): CrowdWalker[] {
  const out: CrowdWalker[] = [];
  const n = crowdAtTime(plan, DAY * 1440 + minutes, rect, out);
  return out.slice(0, n).map((walker) => ({ ...walker }));
}

/** Passants vus en moyenne dans `rect` sur une demi-heure qui commence à `minutes`. */
function seen(plan: CrowdPlan, minutes: number, rect: CrowdRect): number {
  let total = 0;
  for (let k = 0; k < 60; k++) total += at(plan, minutes + k * 0.5, rect).length;
  return total / 60;
}

beforeAll(async () => {
  fabrication = await fabriquer(lirePlan(dossierPlan(LIEU)), chargerContexte(LIEU), undefined, {
    brut: true,
  });
  content = load(fabrication);
});

describe('foule d’Hautefonte: le fichier du lieu', () => {
  it('pnpm lieu valide la foule contre la carte et la copie telle quelle', () => {
    expect(fabrication.rapport.erreurs).toEqual([]);
    const copie = fabrication.fichiers.get('foule.json');
    expect(copie).toBeDefined();
    expect(JSON.parse(copie ?? '{}')).toEqual(JSON.parse(readFileSync(fichierFoule(LIEU), 'utf8')));
    expect(placeOf(content).crowd?.cap).toBeLessThanOrEqual(60);
  });

  it('refuse un trottoir qui passe dans un mur, une vitrine hors du couloir, un type inconnu', async () => {
    const ctx = chargerContexte(LIEU);
    const source = JSON.parse(readFileSync(fichierFoule(LIEU), 'utf8')) as {
      corridors: Record<string, Record<string, unknown>>;
    };
    const lampisterie = source.corridors['quais-lampisterie'];
    if (lampisterie === undefined) throw new Error('couloir absent');
    // Une chaussée de 14 m dans une rue de 14 m: les trottoirs passent dans les façades.
    lampisterie.roadway = [0, 0, 0, 0, 0, 14, 14, 14, 14, 0];
    lampisterie.kinds = ['fantome'];
    const fab = await refaite({ ...ctx, foule: source });
    const erreurs = fab.rapport.erreurs.join('\n');
    expect(erreurs).toMatch(/fantome/);
    delete lampisterie.kinds;
    lampisterie.windows = [{ node: 'bd-s', minutes: [1, 2], pourquoi: 'ailleurs' }];
    const fab2 = await refaite({ ...ctx, foule: source });
    expect(fab2.rapport.erreurs.join('\n')).toMatch(/vitrine sur « bd-s »/);
    delete lampisterie.windows;
    const fab3 = await refaite({ ...ctx, foule: source });
    expect(fab3.rapport.erreurs.join('\n')).toMatch(/quais-lampisterie.*trottoir dans un mur/);
  });
});

describe('foule d’Hautefonte: où l’on va', () => {
  it('chaque couloir part d’un vrai lieu et y arrive: une porte, un quai, jamais une palissade', () => {
    const place = placeOf(content);
    // Toute porte d'immeuble, qu'elle s'ouvre aux joueurs ou non.
    const doors = Object.values(place.map.buildings ?? {}).flatMap((b) => b.door ?? []);
    const corridors = Object.entries(place.crowd?.corridors ?? {});
    const at = (id: string): { x: number; y: number } => {
      const node = place.map.graph?.nodes[id];
      if (node === undefined) throw new Error(`nœud absent: ${id}`);
      return node;
    };
    // Un quai ou un arrêt: on y monte, on en descend.
    const stops = new Set(
      corridors.flatMap(([, c]) =>
        (c.stops ?? []).map((stop) => (stop.end === 'from' ? c.nodes[0] : c.nodes.at(-1))),
      ),
    );
    const nowhere = corridors.flatMap(([id, c]) =>
      [c.nodes[0], c.nodes.at(-1)].flatMap((end) => {
        if (end === undefined || stops.has(end)) return [];
        const { x, y } = at(end);
        const door = doors.some((d) => Math.hypot(d.x - x, d.y - y) <= 2);
        return door ? [] : [`${id}: ${end} (${String(x)}; ${String(y)})`];
      }),
    );
    expect(nowhere).toEqual([]);
  });

  it('aucun segment d’un couloir ne coupe une palissade', () => {
    const place = placeOf(content);
    const fences = place.map.objects.filter((o) => o.type.startsWith('palissade'));
    expect(fences.length).toBeGreaterThan(20);
    const cut: string[] = [];
    for (const [id, corridor] of Object.entries(place.crowd?.corridors ?? {}))
      corridor.nodes.slice(1).forEach((to, i) => {
        const a = place.map.graph?.nodes[corridor.nodes[i] ?? ''];
        const b = place.map.graph?.nodes[to];
        if (a === undefined || b === undefined) throw new Error(`nœud absent: ${id}`);
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.25);
        for (let k = 0; k <= steps; k++) {
          const [x, y] = [a.x + ((b.x - a.x) * k) / steps, a.y + ((b.y - a.y) * k) / steps];
          const hit = fences.find((f) => {
            const across = f.rotation % 2 === 1;
            return Math.abs(f.x - x) < (across ? 0.5 : 1) && Math.abs(f.y - y) < (across ? 1 : 0.5);
          });
          if (hit !== undefined) cut.push(`${id}: ${hit.id}`);
        }
      });
    expect([...new Set(cut)]).toEqual([]);
  });
});

describe('foule d’Hautefonte: passants', () => {
  it('hôte et invité: deux chargements, même graine, mêmes passants au bit près; rien à transmettre', () => {
    const host = planOf(content);
    const guest = planOf(load(fabrication));
    for (const minutes of [420, 480.37, 750, 1080.5, 1380]) {
      const a = at(host, minutes);
      expect(a.length).toBeGreaterThan(0);
      expect(at(guest, minutes)).toEqual(a);
    }
    // Une autre partie a une autre foule; l'état du monde n'en garde rien.
    expect(at(planOf(content, SEED + 1), 480)).not.toEqual(at(host, 480));
  });

  it('débit par heure sur la place de la Gare: deux pointes, midi, creux, soirée, nuit presque vide', () => {
    const plan = planOf(content);
    const night = seen(plan, 180, PLACE_VIEW);
    const morning = seen(plan, 465, PLACE_VIEW);
    const lull = seen(plan, 615, PLACE_VIEW);
    const noon = seen(plan, 735, PLACE_VIEW);
    const evening = seen(plan, 1065, PLACE_VIEW);
    const late = seen(plan, 1380, PLACE_VIEW);
    // A03: 14 passants à l'écran aux pointes au moins; jamais plus que le plafond de 60.
    expect(morning).toBeGreaterThanOrEqual(14);
    expect(evening).toBeGreaterThanOrEqual(14);
    expect(Math.max(morning, evening)).toBeLessThanOrEqual(60);
    expect(noon).toBeGreaterThan(lull);
    expect(morning).toBeGreaterThan(noon);
    expect(evening).toBeGreaterThan(noon);
    expect(lull).toBeGreaterThan(late);
    // C5: pointe sur nuit d'au moins 5.
    expect(Math.min(morning, evening) / Math.max(night, 0.2)).toBeGreaterThanOrEqual(5);
    expect(night).toBeLessThan(1.5);
  });

  it('jamais dans un mur, un meuble solide ni sur une voie ferrée; les rails du tram, sur un passage seulement', () => {
    const place = placeOf(content);
    const plan = planOf(content);
    const doors = [
      ...Object.values(place.map.doors ?? {}),
      ...Object.values(place.map.buildings ?? {}).flatMap((b) => (b.door === null ? [] : [b.door])),
    ];
    // Meubles solides du dehors (fontaine, bancs, terrasse, tilleuls): leur emprise au sol.
    const solids = place.map.objects.flatMap((o) => {
      const prop = content.props[o.type];
      if (prop?.solid !== true) return [];
      const quarter = o.rotation % 2 === 1;
      const w = quarter ? prop.size.h : prop.size.w;
      const h = quarter ? prop.size.w : prop.size.h;
      return [{ x: o.x - w / 2, y: o.y - h / 2, w, h }];
    });
    expect(solids.length).toBeGreaterThan(10);
    const blocked = (x: number, y: number): boolean =>
      [...place.map.blocked, ...solids].some(
        (r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h,
      );
    type Segment = readonly [number, number, number, number];
    const segmentsOf = (points: readonly (readonly [number, number])[]): Segment[] =>
      points.slice(1).map((b, i) => {
        const a = points[i] ?? b;
        return [a[0], a[1], b[0], b[1]] as const;
      });
    const gapTo = (x: number, y: number, [ax, ay, bx, by]: Segment): number => {
      const dx = bx - ax;
      const dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(x - ax - dx * t, y - ay - dy * t);
    };
    const side = (p: Segment, x: number, y: number): number =>
      Math.sign((p[2] - p[0]) * (y - p[1]) - (p[3] - p[1]) * (x - p[0]));
    const crosses = (a: Segment, b: Segment): boolean =>
      side(a, b[0], b[1]) !== side(a, b[2], b[3]) && side(b, a[0], a[1]) !== side(b, a[2], a[3]);
    // Deux sortes de rails (décision du manager): la voie sur ballast garde le seuil entier de
    // 1,8 m; la voie du tram noyée dans la chaussée (`embedded` de la carte) ne se croise que sur
    // une arête piétonne du plan qui la coupe (un passage), à `crossHalf` m de son axe au plus.
    // Plus près d'elle que `streetRail` (l'écart de qui la longe), on la traverse.
    const rails = place.map.rails ?? [];
    const ballast = rails.filter((r) => r.embedded !== true).flatMap((r) => segmentsOf(r.points));
    const embedded = rails.filter((r) => r.embedded === true).map((r) => segmentsOf(r.points));
    const graph = place.map.graph;
    const footways = (graph?.edges ?? [])
      .filter((e) => e.kind !== 'route' && e.kind !== 'voie')
      .flatMap((e) => {
        const a = graph?.nodes[e.a];
        const b = graph?.nodes[e.b];
        return a === undefined || b === undefined ? [] : [[a.x, a.y, b.x, b.y] as const];
      });
    // Les passages de chaque voie de tram: les arêtes piétonnes qui la coupent.
    const passages = embedded.map((track) =>
      footways.filter((f) => track.some((segment) => crosses(f, segment))),
    );
    const near = CROWD.walk.streetRail;
    const crossHalf = CROWD.walk.band.crossHalf;
    let checked = 0;
    let onPassage = 0;
    const strays: string[] = [];
    for (let minutes = 0; minutes < 1440; minutes += 7.3)
      for (const w of at(plan, minutes)) {
        checked++;
        // Le corps du passant (rayon 0,25 m) reste hors des cases pleines.
        const atDoor = doors.some((d) => Math.hypot(d.x - w.x, d.y - w.y) < 1.2);
        if (!atDoor)
          for (const [ox, oy] of [
            [0.25, 0],
            [-0.25, 0],
            [0, 0.25],
            [0, -0.25],
          ] as const)
            expect(blocked(w.x + ox, w.y + oy), `${String(w.x)}, ${String(w.y)}`).toBe(false);
        const ballastGap = Math.min(Infinity, ...ballast.map((s) => gapTo(w.x, w.y, s)));
        expect(ballastGap).toBeGreaterThan(1.8);
        embedded.forEach((track, k) => {
          if (Math.min(...track.map((s) => gapTo(w.x, w.y, s))) >= near) return;
          const on = (passages[k] ?? []).some((f) => gapTo(w.x, w.y, f) <= crossHalf + 1e-6);
          if (on) onPassage++;
          else strays.push(`(${w.x.toFixed(1)}, ${w.y.toFixed(1)}) à ${minutes.toFixed(1)} min`);
        });
        expect(w.x).toBeGreaterThanOrEqual(0);
        expect(w.x).toBeLessThanOrEqual(place.map.outdoor?.w ?? place.map.width);
      }
    expect(checked).toBeGreaterThan(2000);
    expect(strays.slice(0, 5), 'sur les rails du tram hors d’un passage').toEqual([]);
    // Le contrôle n'est pas vide: le plan a des voies de tram noyées, et la foule y traverse.
    expect(embedded.length).toBeGreaterThan(0);
    expect(onPassage).toBeGreaterThan(0);
  });

  it('marche sur les trottoirs le long d’une chaussée: rue de la Lampisterie, rien sur la chaussée', () => {
    const plan = planOf(content);
    // Rue de 14 m (x 114 à 128), chaussée de 8 m au milieu (x 117 à 125), entre le carrefour de
    // la rue des Voyageurs (y 396) et celui de la rue du Terminus (y 413 à 427).
    const street: CrowdRect = { minX: 112, minY: 398, maxX: 130, maxY: 412 };
    let total = 0;
    const sides = new Set<number>();
    for (let minutes = 420; minutes < 1320; minutes += 3)
      for (const w of at(plan, minutes, street)) {
        total++;
        // Un passant qui traverse à un carrefour peut passer: ici, aucun carrefour.
        expect(w.x < 117 || w.x > 125, `x ${String(w.x)}`).toBe(true);
        sides.add(w.x < 121 ? -1 : 1);
      }
    expect(total).toBeGreaterThan(100);
    expect(sides.size).toBe(2);
  });

  it('s’arrête aux vitrines (tourné vers la façade) et attend le tram à l’arrêt, qui part au passage', () => {
    const plan = planOf(content);
    let browsing = 0;
    let facingShop = 0;
    for (let minutes = 600; minutes < 1200; minutes += 2)
      for (const w of at(plan, minutes, { minX: 112, minY: 385, maxX: 130, maxY: 420 }))
        if ((w.moving ?? 1) === 0) {
          browsing++;
          // Sur le trottoir, contre la façade de son côté: il regarde vers elle (est ou ouest),
          // sauf le temps de se tourner, au début et à la fin de l'arrêt.
          const facing = w.x < 121 ? -1 : 1;
          if (Math.sin(w.yaw) * facing > 0.9) facingShop++;
          expect(Math.abs(w.x - 121)).toBeGreaterThan(4.3);
        }
    expect(browsing).toBeGreaterThan(5);
    expect(facingShop / browsing).toBeGreaterThan(0.7);
    // Arrêt « Gare »: le tram passe toutes les 6 minutes depuis la minute 1. Juste avant un
    // passage, une file attend sur le quai; juste après, ceux qui attendaient sont montés.
    const stopRect: CrowdRect = { minX: 205, minY: 356, maxX: 212, maxY: 376 };
    let queued = 0;
    for (const service of [469, 475, 481, 487, 493, 1063, 1069, 1075]) {
      const before = at(plan, service - 0.05, stopRect).filter((w) => (w.moving ?? 1) === 0);
      queued += before.length;
      const after = new Set(at(plan, service + 0.05, stopRect).map((w) => w.id));
      for (const w of before) expect(after.has(w.id)).toBe(false);
    }
    // Aux pointes, une file de deux ou trois personnes en moyenne avant chaque passage.
    expect(queued / 8).toBeGreaterThanOrEqual(2);
  });

  it('sans saut d’une image à l’autre aux coins, aux biais et aux portes', () => {
    const plan = planOf(content);
    const minutesPerFrame = 1 / 125;
    let previous = new Map(at(plan, 1080).map((w) => [w.id, w]));
    for (let frame = 1; frame <= 400; frame++) {
      const now = at(plan, 1080 + frame * minutesPerFrame);
      for (const w of now) {
        const before = previous.get(w.id);
        if (before === undefined) continue;
        const step = (w.speed / 60) * (125 / 60) * 1.2;
        expect(Math.hypot(w.x - before.x, w.y - before.y)).toBeLessThan(step * 3);
      }
      previous = new Map(now.map((w) => [w.id, w]));
    }
  });

  it('s’écarte d’un joueur posé sur sa ligne sans quitter son trottoir, et ne ralentit pas', () => {
    const plan = planOf(content);
    // Sept instants autour de 18 h: un seul peut tomber dans un creux.
    const walkers = [1065, 1070, 1075, 1080, 1085, 1090, 1095].flatMap((minutes) => {
      const moving = at(plan, minutes, { minX: 112, minY: 398, maxX: 130, maxY: 412 }).filter(
        (w) => (w.moving ?? 1) === 1,
      );
      expect(moving.length, `minute ${String(minutes)}`).toBeGreaterThanOrEqual(1);
      return moving;
    });
    expect(walkers.length).toBeGreaterThan(21);
    for (const w of walkers) {
      // Un joueur 1 m devant lui, pile sur sa ligne.
      const player = { x: w.x + w.fx, y: w.y + w.fy };
      const side = sidestep(w, [player], 1, CROWD_LOOK.avoid);
      expect(Math.abs(side)).toBeGreaterThan(0.3);
      const lateral = w.lateral + side;
      // Toujours sur le trottoir de la rue (bande de 3,35 m à 6,55 m de l'axe, x 121).
      expect(Math.abs(Math.abs(lateral) - 4.95)).toBeLessThanOrEqual(1.6 + 1e-6);
      expect(w.speed).toBeGreaterThanOrEqual(1.3);
    }
    expect(CROWD.walk.curb).toBeGreaterThan(0);
  });
});

describe('foule d’Hautefonte: les raccourcis de calcul', () => {
  it('la même foule, au bit près, que si chaque point mesurait tous les rails de la ville', async () => {
    const releve = (from: Pick<typeof Foule, 'prepareCrowd' | 'crowdAtTime'>): string => {
      const plan = from.prepareCrowd(placeOf(content), SEED, content.settings.clock.secondsPerHour);
      if (plan === null) throw new Error('foule absente');
      const out: CrowdWalker[] = [];
      return Array.from({ length: 48 }, (_, k) => {
        const n = from.crowdAtTime(plan, DAY * 1440 + k * 30, EVERYWHERE, out, 400);
        return JSON.stringify(out.slice(0, n));
      }).join('\n');
    };
    const vite = releve({ prepareCrowd, crowdAtTime });
    // Le même code, où `railGap` ignore le tri des rails et n'écarte aucun segment.
    const carte = await import('../src/simulation/foule/carte');
    const place = placeOf(content);
    const { rails } = carte.crowdGround(place.map, place.crowdSolids);
    let mesures = 0;
    vi.resetModules();
    vi.doMock('../src/simulation/foule/carte', () => ({
      ...carte,
      railGap: (_: unknown, x: number, y: number, railway: boolean): number => {
        mesures++;
        let best = Infinity;
        for (const rail of rails)
          if (rail.railway === railway)
            rail.points.slice(1).forEach(([bx, by], i) => {
              const [ax, ay] = rail.points[i] ?? [bx, by];
              const [dx, dy] = [bx - ax, by - ay];
              const span = dx * dx + dy * dy;
              const t =
                span === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / span));
              best = Math.min(best, Math.hypot(x - (ax + dx * t), y - (ay + dy * t)));
            });
        return best;
      },
    }));
    const lent = releve(await import('../src/simulation/foule'));
    vi.doUnmock('../src/simulation/foule/carte');
    expect(mesures).toBeGreaterThan(10_000);
    expect(vite === lent).toBe(true);
  });
});

describe('foule d’Hautefonte: personne ne se superpose', () => {
  /** Paires de passants à moins de 0,5 m (deux corps de 0,25 m), positions données par `at`. */
  function overlaps(
    walkers: readonly CrowdWalker[],
    x: (i: number) => number,
    y: (i: number) => number,
    keep: (a: CrowdWalker, b: CrowdWalker) => boolean,
  ): number {
    let n = 0;
    for (let i = 0; i < walkers.length; i++)
      for (let j = i + 1; j < walkers.length; j++) {
        const a = walkers[i];
        const b = walkers[j];
        if (a === undefined || b === undefined || !keep(a, b)) continue;
        if (Math.hypot(x(i) - x(j), y(i) - y(j)) < 0.5) n++;
      }
    return n;
  }

  it('qui attend (arrêt, hall, vitrine) a sa place: deux passants arrêtés presque jamais au même endroit', () => {
    const plan = planOf(content);
    let waiting = 0;
    let touching = 0;
    let atStops = 0;
    for (let minutes = 0; minutes < 1440; minutes += 1) {
      const out: CrowdWalker[] = [];
      const n = crowdAtTime(plan, DAY * 1440 + minutes, EVERYWHERE, out, 400);
      const still = out.slice(0, n).filter((w) => (w.moving ?? 1) === 0);
      waiting += still.length;
      touching += overlaps(
        still,
        (i) => still[i]?.x ?? 0,
        (i) => still[i]?.y ?? 0,
        () => true,
      );
      // Aux arrêts (places numérotées), jamais: seules deux vitrines partagées par deux couloirs
      // peuvent encore réunir deux flâneurs, rarement.
      const queued = still.filter((w) => w.along >= w.length - 1e-6);
      atStops += overlaps(
        queued,
        (i) => queued[i]?.x ?? 0,
        (i) => queued[i]?.y ?? 0,
        () => true,
      );
    }
    expect(waiting).toBeGreaterThan(5000);
    expect(atStops).toBe(0);
    expect(touching / waiting).toBeLessThan(0.001);
  });

  it('en marche, chacun s’écarte des autres: le rendu divise les frôlements par quatre au moins', () => {
    const plan = planOf(content);
    let before = 0;
    let after = 0;
    for (let minutes = 420; minutes < 1320; minutes += 2) {
      const out: CrowdWalker[] = [];
      const n = crowdAtTime(plan, DAY * 1440 + minutes, EVERYWHERE, out, 400);
      const walkers = out.slice(0, n);
      const order = Int32Array.from(walkers, (_, i) => i);
      // Comme le rendu (`couche.ts`): seul qui marche s'écarte.
      const side = walkers.map((w, i) =>
        (w.moving ?? 1) > 0
          ? sidestep(w, [], 0, CROWD_LOOK.avoid, crowdSpacing(w, walkers, order, n, i))
          : 0,
      );
      const moving = (a: CrowdWalker, b: CrowdWalker): boolean =>
        (a.moving ?? 1) > 0 && (b.moving ?? 1) > 0;
      before += overlaps(
        walkers,
        (i) => walkers[i]?.x ?? 0,
        (i) => walkers[i]?.y ?? 0,
        moving,
      );
      after += overlaps(
        walkers,
        (i) => (walkers[i]?.x ?? 0) + (walkers[i]?.nx ?? 0) * (side[i] ?? 0),
        (i) => (walkers[i]?.y ?? 0) + (walkers[i]?.ny ?? 0) * (side[i] ?? 0),
        moving,
      );
    }
    expect(before).toBeGreaterThan(0);
    expect(after * 4).toBeLessThanOrEqual(before);
  });
});
