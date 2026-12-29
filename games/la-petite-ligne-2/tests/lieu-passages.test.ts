// Passages d'une pièce sans bâtiment (`passages` d'un intérieur, `dans` d'un nœud du plan): le
// tunnel d'Aubrune, à pied, de la bouche à l'escalier de service, et les refus de la chaîne.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as v from 'valibot';
import { fabriquer } from '../outils/lieu/chaine';
import { controlerDehors, controlerInterieur } from '../outils/lieu/coherence';
import { CheminsSchema, ErreurPlan, InterieurSchema, type PlanSource } from '../outils/lieu/schema';
import { chargerContexte, dossierGabarit, dossierPlan, lirePlan } from '../outils/lieu/source';
import { chargerDonneesPose } from '../outils/lieu/source-pose';
import { validerPlan } from '../outils/lieu/valider';
import { DOORS, doorSills } from '../src/donnees/seuils';
import { playerInterior } from '../src/simulation/lieux/index';
import type { Sim } from '../src/simulation/noyau/pas';
import { gameContent, newSim } from './aides';
import { contentWith } from './aides-l3';
import { NORTH, put, run } from './aides-noyau';

function never(): never {
  throw new Error('Aubrune absente');
}

/** Une partie à Aubrune, scène d'accueil passée, avec ces verrous levés. */
function aubrune(verrous: readonly string[]): Sim {
  const sim = newSim(
    contentWith((files) => {
      const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
      settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
    }),
  );
  run(sim, 0.5);
  if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
  for (const id of verrous)
    sim.world.progress.memory[`aubrune.verrou.${id}`] = { v: true, by: 'duo', day: 1 };
  return sim;
}

describe('le tunnel à pied', () => {
  it('on entre par la bouche; l’escalier reste fermé tant que son verrou n’est pas tiré', () => {
    const sim = aubrune(['v8']);
    put(sim, 0, 362.5, 53, NORTH);
    run(sim, 3, { moveY: -1 });
    expect(playerInterior(sim, 0)).toBe('tunnel');
    // De la bouche à l'éboulis, la galerie est libre: 28 m à pied.
    run(sim, 24, { moveY: -1 });
    expect(sim.world.players[0].body.y).toBeLessThan(210 + 5);
    put(sim, 0, 220.5, 224.5, 0);
    run(sim, 3, { moveX: 1 });
    expect(playerInterior(sim, 0)).toBe('tunnel');
  });

  it('verrou tiré, l’escalier de la deuxième niche mène à la courette, puis au belvédère', () => {
    const sim = aubrune(['v8', 'v10']);
    put(sim, 0, 220.5, 224.5, 0);
    run(sim, 1.5, { moveX: 1 });
    expect(playerInterior(sim, 0)).toBeNull();
    expect(sim.world.players[0].body.x).toBeGreaterThan(356);
    run(sim, 5, { moveX: -1 });
    expect(sim.world.players[0].body.x).toBeLessThan(354);
    // Au retour, on redescend par l'escalier: son seuil est dans la bouche de pierre, pas au sol.
    const sill = doorSills(gameContent().places.aubrune?.map ?? never(), DOORS.width)[
      'passage-tunnel-escalier'
    ];
    expect(sill).toMatchObject({ kind: 'wall', x: 359, y: 30.5 });
    put(sim, 0, 357.8, 30.5, 0);
    run(sim, 2, { moveX: 1 });
    expect(playerInterior(sim, 0)).toBe('tunnel');
  });
});

describe('les nœuds souterrains', () => {
  it('sont dans la carte livrée, à leur place dans la pièce, reliés aux deux passages', () => {
    const map = gameContent().places.aubrune?.map;
    const { nodes = {}, edges = [] } = map?.graph ?? {};
    for (const id of ['tu1', 'tu2', 'tu3']) {
      expect(nodes[id]?.y, id).toBeGreaterThan(210);
      expect(edges.some((e) => e.a === 'tunnel-bouche' && e.b === id)).toBe(true);
    }
    expect(edges).toContainEqual({ a: 'es', b: 'bv', kind: 'sentier', lock: 'v10' });
    expect([map?.interests?.niche?.node, map?.interests?.cachette?.node]).toEqual(['tu1', 'tu3']);
    expect(Object.keys(map?.interests ?? {})).toHaveLength(68);
  });
});

type Interieur = PlanSource['interieurs'][string];
type Passage = NonNullable<Interieur['passages']>[number];
type Arete = PlanSource['chemins']['aretes'][number];
type Noeuds = PlanSource['chemins']['noeuds'];

/** Le gabarit à copier, lu comme un auteur le lirait: commentaires retirés, schémas du plan. */
function gabarit(): { noeuds: Noeuds; aretes: readonly Arete[]; interieur: Interieur } {
  const url = new URL('../donnees-src/_gabarits/plan/passage.jsonc', import.meta.url);
  const lu = JSON.parse(readFileSync(url, 'utf8').replace(/^\s*\/\/.*$/gm, '')) as {
    noeuds: unknown;
    aretes: unknown;
    interieur: unknown;
  };
  const { noeuds, aretes } = v.parse(CheminsSchema, {
    schema: 1,
    noeuds: lu.noeuds,
    aretes: lu.aretes,
    verrous: {},
  });
  return { noeuds, aretes, interieur: v.parse(InterieurSchema, lu.interieur) };
}

const VERROU: PlanSource['chemins']['verrous'][string] = {
  acte: 2,
  x: 40,
  y: 10,
  obstacle: 'une barrière',
  leve: 'à l’acte 2',
  objet: 'barrière',
  modele: 'forest-barrier',
  emprise: { largeur: 3, profondeur: 1 },
  pas_encore: 'La barrière est fermée. Pas encore.',
};
/** Une maison au nord de la bouche ouest, sa porte au sud: le nœud de la bouche la dessert. */
const MAISON = {
  id: 'maison',
  nom: 'la maison',
  rect: [30, 16, 6, 5],
  porte: [33, 21],
  noeud: 'versant-ouest',
  qui: 'personne',
  raison: 'sa cave donne sur l’autre versant',
  acte: 1,
  ancien: null,
  interieur: 'la cave',
  sur_rail: null,
  gabarit: { base: 'immeuble', niveaux: 2, corniche: 8 },
};
const rect = (x0: number, x1: number): [number, number][] => [
  [x0, 0],
  [x1, 0],
  [x1, 48],
  [x0, 48],
];

/** Le plan vide du studio, avec la grotte du gabarit; `edit` retouche une copie. */
function lieuFactice(edit: (p: PlanEdit) => void = () => undefined): PlanSource {
  const base = structuredClone(lirePlan(dossierGabarit())) as unknown as PlanEdit;
  const g = structuredClone(gabarit()) as unknown as {
    noeuds: PlanEdit['chemins']['noeuds'];
    aretes: PlanEdit['chemins']['aretes'];
    interieur: PlanEdit['interieurs'][string];
  };
  Object.assign(base.chemins.noeuds, g.noeuds);
  base.chemins.aretes.push(...g.aretes);
  base.lieu.interieurs.push('grotte');
  base.interieurs.grotte = g.interieur;
  edit(base);
  for (const id of Object.keys(base.zones.zones)) base.sols.par_zone[id] = 'herbe-rase';
  return base as unknown as PlanSource;
}

/** Le même plan, en écriture. */
interface PlanEdit {
  sols: { par_zone: Record<string, string> };
  lieu: { interieurs: string[] };
  zones: {
    zones: Record<string, { nom: string; acte: number; couleur: string; poly: [number, number][] }>;
  };
  chemins: {
    noeuds: Record<string, { x: number; y: number; zone: string; dans?: string }>;
    aretes: { a: string; b: string; classe: string; nom: string | null; verrou: string | null }[];
    verrous: Record<string, typeof VERROU>;
  };
  batiments: { batiments: Record<string, unknown>[] };
  interieurs: Record<
    string,
    {
      id: string;
      batiment: string | null;
      annexe: { x: number; y: number };
      porte: { x: number; y: number; regard: number; jeu?: object; jeu_dehors?: object } | null;
      escaliers: { x: number; y: number; vers: string; regard: number; jeu?: object }[];
      passages: { -readonly [K in keyof Passage]: Passage[K] }[];
      points: { id: string }[];
    }
  >;
}
const passage = (p: PlanEdit, i: number): PlanEdit['interieurs'][string]['passages'][number] => {
  const found = p.interieurs.grotte?.passages[i];
  if (found === undefined) throw new Error('passage absent du gabarit');
  return found;
};
/** L'est du lieu devient une zone de l'acte 2, fermée par le verrou V au nord (y 10). */
const deuxActes = (p: PlanEdit): void => {
  p.zones.zones = {
    bourg: { nom: 'Le bourg', acte: 1, couleur: '#E9D9A8', poly: rect(0, 40) },
    est: { nom: 'L’est', acte: 2, couleur: '#A9C777', poly: rect(40, 64) },
  };
  for (const id of ['versant-est', 'grotte-coeur']) {
    const n = p.chemins.noeuds[id];
    if (n !== undefined) n.zone = 'est';
  }
  p.chemins.noeuds.nord = { x: 36.5, y: 10.5, zone: 'bourg' };
  p.chemins.noeuds.barre = { x: 46.5, y: 10.5, zone: 'est' };
  const arete = (a: string, b: string, verrou: string | null): void => {
    p.chemins.aretes.push({ a, b, classe: 'sentier', nom: null, verrou });
  };
  arete('quai', 'descente', null);
  arete('quai', 'nord', null);
  arete('nord', 'barre', 'V');
  arete('barre', 'versant-est', null);
  p.chemins.verrous.V = structuredClone(VERROU);
};

/** La grotte devient deux pièces: la bouche ouest en haut, la bouche est en bas, un escalier. */
const deuxNiveaux = (p: PlanEdit): void => {
  const haut = p.interieurs.grotte;
  if (haut === undefined) throw new Error('grotte absente');
  const bas = structuredClone(haut);
  bas.id = 'grotte-basse';
  bas.annexe = { x: 14, y: 50 };
  bas.points = [{ ...bas.points[0], id: 'basse-coeur' }];
  bas.passages = bas.passages.slice(1);
  haut.passages = haut.passages.slice(0, 1);
  haut.escaliers = [{ x: 4.5, y: 0.5, vers: 'grotte-basse', regard: 0 }];
  bas.escaliers = [{ x: 4.5, y: 0.5, vers: 'grotte', regard: 0 }];
  p.lieu.interieurs.push('grotte-basse');
  p.interieurs['grotte-basse'] = bas;
  const zone = p.chemins.noeuds['versant-est']?.zone ?? 'bourg';
  p.chemins.noeuds['basse-coeur'] = { x: 43.5, y: 24.5, zone, dans: 'grotte-basse' };
  for (const a of p.chemins.aretes)
    if (a.a === 'grotte-coeur' && a.b === 'versant-est') a.a = 'basse-coeur';
  p.chemins.aretes.push({
    a: 'grotte-coeur',
    b: 'basse-coeur',
    classe: 'interieur',
    nom: null,
    verrou: null,
  });
};
/** Un vallon de l'acte 1 que rien ne relie au bourg, sauf la galerie. */
const vallonClos = (p: PlanEdit): void => {
  p.zones.zones = {
    bourg: { nom: 'Le bourg', acte: 1, couleur: '#E9D9A8', poly: rect(0, 40) },
    vallon: { nom: 'Le vallon', acte: 1, couleur: '#A9C777', poly: rect(43, 64) },
  };
  const n = p.chemins.noeuds['versant-est'];
  if (n !== undefined) n.zone = 'vallon';
};

/** Fautes de fond du plan, ou erreurs de la fabrication. */
async function erreurs(plan: PlanSource): Promise<string> {
  const ctx = chargerContexte('aubrune');
  try {
    validerPlan(plan, ctx);
    return (await fabriquer(plan, ctx)).rapport.erreurs.join('\n');
  } catch (e) {
    if (e instanceof ErreurPlan) return e.fautes.join('\n');
    throw e;
  }
}

describe('la chaîne du plan: le gabarit d’une pièce sans bâtiment', () => {
  it('se fabrique tel quel: deux portes par passage, le nœud souterrain dans la pièce', async () => {
    const plan = lieuFactice();
    expect(await erreurs(plan)).toBe('');
    const { fichiers } = await fabriquer(plan, chargerContexte('aubrune'));
    const carte = JSON.parse(fichiers.get('carte.json') ?? '{}') as {
      doors: Record<string, { to: string }>;
      graph: { nodes: Record<string, { y: number }> };
    };
    expect(carte.doors['passage-grotte-ouest']?.to).toBe('grotte-ouest');
    expect(carte.graph.nodes['grotte-coeur']?.y).toBe(52.5);
  });

  it('KO01: une galerie vers une zone fermée est une fuite', async () => {
    expect(await erreurs(lieuFactice(deuxActes))).toMatch(/fuite: \d+ cases de la zone est/);
  });

  it('KO02: le verrou d’un passage ferme ses deux portes; sous terre, il est refusé', async () => {
    const ferme = lieuFactice((p) => {
      deuxActes(p);
      passage(p, 1).verrou = 'V';
      const arete = p.chemins.aretes.find((a) => a.a === 'grotte-coeur');
      if (arete !== undefined) arete.verrou = 'V';
    });
    expect(await erreurs(ferme)).toBe('');
    const { fichiers } = await fabriquer(ferme, chargerContexte('aubrune'));
    const carte = JSON.parse(fichiers.get('carte.json') ?? '{}') as {
      doors: Record<string, unknown>;
      locks: Record<string, { rects: unknown[] }>;
    };
    const piece = JSON.parse(fichiers.get('interieurs/grotte.json') ?? '{}') as {
      doors: Record<string, unknown>;
    };
    const clos = {
      opens: [{ type: 'remembered', key: 'gabarit.verrou.v', equals: true }],
      says: VERROU.pas_encore,
    };
    expect(carte.doors['passage-grotte-est']).toMatchObject(clos);
    expect(piece.doors['grotte-est']).toMatchObject(clos);
    expect(carte.locks.v?.rects).toHaveLength(1);
    const dessous = lieuFactice((p) => {
      deuxActes(p);
      p.chemins.noeuds['grotte-fond'] = { x: 42.5, y: 24.5, zone: 'est', dans: 'grotte' };
      p.interieurs.grotte?.points.push({ ...p.interieurs.grotte.points[0], id: 'grotte-fond' });
      p.chemins.aretes.push({
        a: 'grotte-coeur',
        b: 'grotte-fond',
        classe: 'interieur',
        nom: null,
        verrou: 'V',
      });
    });
    expect(await erreurs(dessous)).toMatch(/grotte-coeur - grotte-fond.*sous terre/);
  });

  it('KO03: un vallon qu’on ne rejoint que par la grotte n’est pas coupé du quai', async () => {
    expect(await erreurs(lieuFactice(vallonClos))).toBe('');
  });

  it('KT03, KT04: une grotte à deux niveaux se traverse par son escalier, et fuit de même', async () => {
    const deux = (zones: (p: PlanEdit) => void): PlanSource =>
      lieuFactice((p) => {
        zones(p);
        deuxNiveaux(p);
      });
    expect(await erreurs(deux(vallonClos))).toBe('');
    expect(await erreurs(deux(deuxActes))).toMatch(/fuite: \d+ cases de la zone est/);
    const sansRetour = lieuFactice((p) => {
      vallonClos(p);
      deuxNiveaux(p);
      const bas = p.interieurs['grotte-basse'];
      if (bas !== undefined) bas.escaliers = [];
    });
    expect(await erreurs(sansRetour)).toMatch(
      /« vers »: « grotte » dans interieurs\/grotte-basse\.json/,
    );
  });

  it('KV03: une condition sur l’escalier d’une galerie est refusée, le fichier nommé', async () => {
    const garde = lieuFactice((p) => {
      vallonClos(p);
      deuxNiveaux(p);
      const [escalier] = p.interieurs.grotte?.escaliers ?? [];
      if (escalier !== undefined)
        escalier.jeu = { opens: [{ type: 'remembered', key: 'gabarit.cle' }], says: 'Fermé.' };
    });
    expect(await erreurs(garde)).toMatch(
      /interieurs\/grotte\.json: l'escalier vers « grotte-basse ».*« verrou » sur le passage/,
    );
    // KX05: des heures d'ouverture ne ferment pas une galerie pour de bon.
    const horaire = lieuFactice((p) => {
      vallonClos(p);
      deuxNiveaux(p);
      const [escalier] = p.interieurs.grotte?.escaliers ?? [];
      const heures = { type: 'time_is', from: 480, to: 1080 };
      if (escalier !== undefined)
        escalier.jeu = { opens: [{ type: 'any', conditions: [heures] }], says: 'Fermé la nuit.' };
    });
    expect(await erreurs(horaire)).toBe('');
    // KY03: un commerce peut rester fermé jour et nuit, tant que son commerçant n'est pas arrivé.
    const commerce = lieuFactice((p) => {
      vallonClos(p);
      deuxNiveaux(p);
      const [escalier] = p.interieurs.grotte?.escaliers ?? [];
      if (escalier !== undefined) escalier.jeu = { shop: 'buvette' };
    });
    expect(await erreurs(commerce)).toMatch(
      /l'escalier vers « grotte-basse » suit un commerce.*« time_is »/,
    );
    for (const [champ, cote] of [
      ['jeu', 'du dedans'],
      ['jeu_dehors', 'du dehors'],
    ] as const) {
      const boutique = lieuFactice((p) => {
        vallonClos(p);
        p.batiments.batiments.push({ ...MAISON });
        const piece = p.interieurs.grotte;
        if (piece === undefined) return;
        piece.batiment = 'maison';
        piece.porte = { x: 0.5, y: 2.5, regard: 1, [champ]: { shop: 'buvette' } };
        piece.passages = piece.passages.slice(1);
      });
      expect(await erreurs(boutique)).toContain(`la porte, ${cote}, suit un commerce`);
    }
  });

  it('KT03: une cave qui a une porte sur la rue et un passage est une galerie', async () => {
    const cave = (zones: (p: PlanEdit) => void): PlanSource =>
      lieuFactice((p) => {
        zones(p);
        p.batiments.batiments.push({ ...MAISON });
        const piece = p.interieurs.grotte;
        if (piece === undefined) return;
        piece.batiment = 'maison';
        piece.porte = { x: 0.5, y: 2.5, regard: 1 };
        piece.passages = piece.passages.slice(1);
      });
    expect(await erreurs(cave(vallonClos))).toBe('');
    expect(await erreurs(cave(deuxActes))).toMatch(/fuite: \d+ cases de la zone est/);
  });

  it('KO04: une arête vers le sous-sol sans passage est refusée, et un passage sans arête aussi', async () => {
    const sansPassage = lieuFactice((p) => {
      p.chemins.aretes.push({
        a: 'quai',
        b: 'grotte-coeur',
        classe: 'interieur',
        nom: null,
        verrou: null,
      });
    });
    expect(await erreurs(sansPassage)).toMatch(/arête quai - grotte-coeur.*aucun passage/);
    const sansArete = lieuFactice((p) => {
      p.chemins.aretes = p.chemins.aretes.filter((a) => a.b !== 'versant-est');
      p.chemins.aretes.push({
        a: 'quai',
        b: 'versant-est',
        classe: 'sentier',
        nom: null,
        verrou: null,
      });
    });
    expect(await erreurs(sansArete)).toMatch(/passage « est ».*aucune arête/);
    const verrous = lieuFactice((p) => {
      deuxActes(p);
      passage(p, 1).verrou = 'V';
    });
    expect(await erreurs(verrous)).toMatch(/même verrou/);
    const sousTerre = lieuFactice((p) => {
      passage(p, 1).noeud = 'grotte-coeur';
    });
    expect(await erreurs(sousTerre)).toMatch(/nœud « grotte-coeur ».*sous terre/);
  });

  it('un passage vers un nœud inconnu, un nœud souterrain sans point sont refusés', async () => {
    const inconnu = lieuFactice((p) => {
      passage(p, 1).noeud = 'nulle-part';
    });
    expect(await erreurs(inconnu)).toContain('mène à un nœud inconnu « nulle-part »');
    const sansPoint = lieuFactice((p) => {
      const piece = p.interieurs.grotte;
      if (piece !== undefined) piece.points = [];
    });
    expect(await erreurs(sansPoint)).toMatch(/grotte-coeur.*point/);
  });

  it('KB06: un verrou qui s’efface nomme ses pieds qui restent pleins', async () => {
    const pied = (plein: object): PlanSource =>
      lieuFactice((p) => {
        deuxActes(p);
        const V = p.chemins.verrous.V as object;
        Object.assign(V, {
          efface: 'on passe dessous',
          pieds: [
            { arete: ['nord', 'barre'], modele: 'wicket-mill', raison: 'un autre pied', ...plein },
          ],
        });
        passage(p, 1).verrou = 'V';
        const arete = p.chemins.aretes.find((a) => a.a === 'grotte-coeur');
        if (arete !== undefined) arete.verrou = 'V';
      });
    expect(await erreurs(pied({}))).toMatch(/pied « barre - nord ».*écris pourquoi dans « plein »/);
    expect(await erreurs(pied({ plein: 'plus bas que les épaules' }))).toBe('');
    // JE07: l'un ou l'autre, jamais les deux; un pied qui s'efface lui-même n'a rien à justifier.
    expect(await erreurs(pied({ efface: 'un édicule à lui' }))).toBe('');
    expect(await erreurs(pied({ plein: 'bas', efface: 'un édicule à lui' }))).toMatch(
      /pied « barre - nord ».*« plein » et « efface »/,
    );
  });

  it('un passage plus large que le mur qui le porte est refusé', async () => {
    const large = lieuFactice((p) => {
      passage(p, 1).largeur = 5;
    });
    expect(await erreurs(large)).toBe('');
    const trop = lieuFactice((p) => {
      passage(p, 1).largeur = 5;
      passage(p, 1).y = 1.5;
    });
    expect(await erreurs(trop)).toMatch(/passage « est », large de 5 m, dépasse du mur/);
  });

  it('KO05: la case du dehors est libre, atteinte, et proche de son nœud', async () => {
    const mur = lieuFactice((p) => {
      p.zones.zones.bourg = { nom: 'Le bourg', acte: 1, couleur: '#E9D9A8', poly: rect(0, 50) };
      passage(p, 1).dehors = { x: 52.5, y: 24.5, regard: 1 };
    });
    expect(await erreurs(mur)).toMatch(/passage « est ».*case pleine/);
    const loin = lieuFactice((p) => {
      passage(p, 1).dehors = { x: 60.5, y: 40.5, regard: 1 };
    });
    expect(await erreurs(loin)).toMatch(/passage « est ».*à 21,\d m de son nœud/);
  });

  it('KO06: deux passages de même nom, ou un nom trop long, sont refusés', async () => {
    const double = lieuFactice((p) => {
      passage(p, 1).id = 'ouest';
    });
    expect(await erreurs(double)).toMatch(/identifiant fabriqué en double « grotte-ouest »/);
    // KT07: la faute dit d'où vient chacun des deux noms.
    const point = lieuFactice((p) => {
      p.interieurs.grotte?.points.push({ ...p.interieurs.grotte.points[0], id: 'grotte-est' });
    });
    expect(await erreurs(point)).toMatch(
      /« grotte-est »: interieurs\/grotte\.json, point « grotte-est »; interieurs\/grotte\.json, passage « est »/,
    );
    const long = lieuFactice((p) => {
      passage(p, 1).id = 'un-nom-de-passage-beaucoup-trop-long';
    });
    expect(await erreurs(long)).toMatch(/plus de 40 caractères/);
  });
});

describe('la chaîne du plan: cohérence', () => {
  const caisse = { type: 'caisse', rotation: 0 as const, pourquoi: 'caisse factice du test' };

  it('KO07: un meuble plein dans la largeur d’un passage est vu, dedans comme dehors', () => {
    const plan = lirePlan(dossierPlan('aubrune'));
    const donnees = chargerDonneesPose();
    const tunnel = plan.interieurs.tunnel;
    if (tunnel === undefined) throw new Error('tunnel absent du plan');
    const dedans = controlerInterieur(
      { ...tunnel, meubles: [...tunnel.meubles, { ...caisse, id: 'essai', x: 1.5, y: 34.5 }] },
      donnees,
    );
    expect(dedans.diagnostics.map((d) => `${d.regle}:${d.sujet}`)).toContain('portes:essai');
    const bouche = tunnel.passages?.find((p) => p.id === 'bouche');
    if (bouche === undefined) throw new Error('bouche absente');
    const devant = { ...caisse, id: 'essai', x: bouche.dehors.x, y: bouche.dehors.y + 1, acte: 3 };
    const meubles = [...plan.mobilier.meubles, devant];
    const dehors = controlerDehors(
      { ...plan, mobilier: { ...plan.mobilier, meubles } },
      'T',
      donnees,
    );
    expect(dehors?.diagnostics.map((d) => `${d.regle}:${d.sujet}`)).toContain('portes:essai');
  });
});
