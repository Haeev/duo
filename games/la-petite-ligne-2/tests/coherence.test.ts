import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import {
  controlerDehors,
  controlerInterieur,
  type Complements,
  type Rapport,
} from '../outils/lieu/coherence';
import { deplierEnsemble, EnsembleSchema, MURS, poseContreMur } from '../outils/lieu/ensembles';
import { appliquerOperations } from '../outils/lieu/operations';
import {
  fautesDonneesPose,
  lireFichePose,
  REGLES,
  resoudrePose,
  type DonneesPose,
  type Regle,
} from '../outils/lieu/pose';
import { controlerLieu, jsonReleve, markdownReleve } from '../outils/lieu/releve-coherence';
import { InterieurSchema, type Interieur } from '../outils/lieu/schema';
import { chargerDonneesPose } from '../outils/lieu/source-pose';
import {
  chargerContexte,
  chargerEnsembles,
  dossierGabarit,
  dossierPlan,
  lirePlan,
  PAQUET,
} from '../outils/lieu/source';
import { stripComments } from '../outils/nouveau';

// Le contrôle de cohérence des intérieurs (outil C1 de l'Atelier). Tests courts: une pièce factice
// par règle (le cas fautif est signalé, le cas juste passe), un meuble factice créé depuis le
// gabarit hérite des défauts de sa famille, chaque ensemble déplié est cohérent.

const DONNEES = chargerDonneesPose();

type Meuble = Partial<Interieur['meubles'][number]> & { id: string; x: number; y: number };

/** Une pièce factice de 6 m sur 5, porte au sud (case 2; 4), d'où l'on entre en regardant le nord. */
function piece(
  meubles: readonly Meuble[],
  plus: Readonly<Record<string, unknown>> = {},
): Interieur {
  return v.parse(InterieurSchema, {
    schema: 1,
    id: 'factice',
    batiment: 'factice',
    nom: 'la pièce factice',
    largeur: 6,
    hauteur: 5,
    niveau: 0,
    annexe: { x: 0, y: 0 },
    note: 'pièce factice du test de cohérence',
    pieces: [['salle', [0, 0, 6, 5]]],
    fonctions: { salle: ['libre'] },
    cloisons: [],
    meubles: meubles.map((m) => ({
      type: 'caisse',
      rotation: 0,
      pourquoi: 'meuble factice du test de cohérence',
      ...m,
    })),
    points: [],
    porte: { x: 2.5, y: 4.5, regard: 2 },
    escaliers: [],
    ...plus,
  });
}

function controler(
  meubles: readonly Meuble[],
  plus: Readonly<Record<string, unknown>> = {},
  complements: Complements = {},
  donnees: DonneesPose = DONNEES,
): Rapport {
  return controlerInterieur(piece(meubles, plus), donnees, complements);
}

function regles(rapport: Rapport): Regle[] {
  return rapport.diagnostics.map((d) => d.regle);
}

function erreurs(rapport: Rapport): string[] {
  return rapport.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
}

const ARMOIRE = { id: 'armoire', type: 'armoire', x: 0.5, y: 0.5 } as const;
const TABLE = { id: 'table', type: 'table-a-manger', x: 4, y: 2.5 } as const;
const ESCALIER = { escaliers: [{ x: 5.5, y: 0.5, vers: 'factice-etage', regard: 0 }] };
/** Une rangée de caisses d'un mur à l'autre, à mi-pièce. */
const rangee = (xs: readonly number[]): Meuble[] => xs.map((x, i) => ({ id: `c${i}`, x, y: 2.5 }));
const ZONE = { id: 'chez-soi.salle', nom: 'Salle', fonctions: ['store'] } as const;

interface Cas {
  readonly regle: Regle;
  readonly faux: () => Rapport;
  readonly juste: () => Rapport;
}

const CAS: readonly Cas[] = [
  {
    regle: 'sans-regle',
    faux: () => controler([{ id: 'a', type: null, modele: 'a-creer', x: 0.5, y: 0.5 }]),
    juste: () => controler([{ id: 'a', x: 0.5, y: 0.5 }]),
  },
  {
    regle: 'hors-piece',
    faux: () => controler([{ ...ARMOIRE, x: 6 }]),
    juste: () => controler([ARMOIRE]),
  },
  {
    regle: 'cloison',
    faux: () => controler([{ id: 'a', x: 3.5, y: 0.5 }], { cloisons: [[3, 0, 1, 2]] }),
    juste: () => controler([{ id: 'a', x: 2.5, y: 0.5 }], { cloisons: [[3, 0, 1, 2]] }),
  },
  {
    regle: 'chevauchement',
    faux: () => controler([ARMOIRE, { ...ARMOIRE, id: 'autre', x: 1 }]),
    juste: () => controler([ARMOIRE, { ...ARMOIRE, id: 'autre', x: 1.5 }]),
  },
  {
    regle: 'appui',
    faux: () => controler([{ ...ARMOIRE, x: 4.5, y: 2.5 }]),
    juste: () => controler([ARMOIRE]),
  },
  {
    regle: 'suspendu',
    faux: () =>
      controler([
        { id: 'caisse', x: 4.5, y: 0.5 },
        { id: 'corde', type: 'corde-de-cloche', x: 4.5, y: 0.6 },
      ]),
    juste: () =>
      controler([
        { id: 'caisse', x: 4.5, y: 0.5 },
        { id: 'corde', type: 'corde-de-cloche', x: 3.5, y: 2.5 },
      ]),
  },
  {
    regle: 'sur-plateau',
    faux: () =>
      controler([TABLE, { id: 'lampe', type: 'lampe-a-petrole', x: 4.95, y: 2.5, on: 'table' }]),
    juste: () =>
      controler([TABLE, { id: 'lampe', type: 'lampe-a-petrole', x: 4.4, y: 2.4, on: 'table' }]),
  },
  {
    regle: 'degagement',
    faux: () => controler([ARMOIRE, { id: 'caisse', x: 0.5, y: 1.5 }]),
    juste: () => controler([ARMOIRE, { id: 'caisse', x: 1.5, y: 0.5 }]),
  },
  {
    regle: 'degagement-encombre',
    faux: () => controler([ARMOIRE, { id: 'seau', type: 'seau', x: 0.5, y: 1.5 }]),
    juste: () => controler([ARMOIRE, { id: 'seau', type: 'seau', x: 1.5, y: 0.5 }]),
  },
  {
    regle: 'portes',
    faux: () => controler([{ id: 'caisse', x: 2.5, y: 3.5 }]),
    juste: () => controler([{ id: 'caisse', x: 5.5, y: 4.5 }]),
  },
  {
    regle: 'porte-encombree',
    faux: () => controler([{ id: 'seau', type: 'seau', x: 2.5, y: 3.5 }]),
    juste: () => controler([{ id: 'seau', type: 'seau', x: 5.5, y: 4.5 }]),
  },
  {
    regle: 'portes-reliees',
    faux: () => controler(rangee([0.5, 1.5, 2.5, 3.5, 4.5, 5.5]), ESCALIER),
    juste: () => controler(rangee([0.5, 1.5, 2.5, 4.5, 5.5]), ESCALIER),
  },
  {
    regle: 'passage-etroit',
    // Deux trouées de 50 cm: on s'y glisse de profil, pas d'un pas d'adulte.
    faux: () => controler(rangee([0.5, 1.5, 2.5, 4, 5]), ESCALIER),
    juste: () => controler(rangee([0.5, 1.5, 2.5, 4.5, 5.5]), ESCALIER),
  },
  {
    regle: 'acces',
    // Un lit dans l'angle: un flanc au mur, l'autre pris par deux caisses.
    faux: () =>
      controler([
        { id: 'lit', type: 'lit-double', x: 1, y: 1 },
        { id: 'c1', x: 2.5, y: 0.5 },
        { id: 'c2', x: 2.5, y: 1.5 },
      ]),
    juste: () => controler([{ id: 'lit', type: 'lit-double', x: 1, y: 1 }]),
  },
  {
    regle: 'point',
    faux: () =>
      controler([ARMOIRE], { points: [{ id: 'poste', x: 0.5, y: 0.5, role: 'poste', qui: null }] }),
    juste: () =>
      controler([ARMOIRE], { points: [{ id: 'poste', x: 0.5, y: 1.5, role: 'poste', qui: null }] }),
  },
  {
    regle: 'recoin',
    faux: () =>
      controler([
        { id: 'c1', x: 4.5, y: 0.5 },
        { id: 'c2', x: 5.5, y: 1.5 },
      ]),
    juste: () => controler([{ id: 'c1', x: 4.5, y: 0.5 }]),
  },
  {
    regle: 'tourne',
    // La chaise touche la table (au sud d'elle) et lui tourne le dos.
    faux: () => controler([TABLE, { id: 'chaise', type: 'chaise', x: 3.5, y: 1.5, rotation: 2 }]),
    juste: () => controler([TABLE, { id: 'chaise', type: 'chaise', x: 3.5, y: 1.5, rotation: 0 }]),
  },
  {
    regle: 'tourne-loin',
    faux: () => controler([TABLE, { id: 'chaise', type: 'chaise', x: 3.5, y: 0.5, rotation: 0 }]),
    juste: () => controler([TABLE, { id: 'chaise', type: 'chaise', x: 3.5, y: 1.5, rotation: 0 }]),
  },
  {
    regle: 'face-au-mur',
    faux: () => controler([{ id: 'chaise', type: 'chaise', x: 0.5, y: 2.5, rotation: 3 }]),
    juste: () => controler([{ id: 'chaise', type: 'chaise', x: 0.5, y: 2.5, rotation: 1 }]),
  },
  {
    regle: 'aupres',
    faux: () =>
      controler(
        [
          { id: 'lit', type: 'lit-double', x: 1, y: 1 },
          { id: 'chevet', type: 'table-de-chevet-miel', x: 5.5, y: 0.5 },
        ],
        { fonctions: { salle: ['chambre'] } },
      ),
    juste: () =>
      controler(
        [
          { id: 'lit', type: 'lit-double', x: 1, y: 1 },
          { id: 'chevet', type: 'table-de-chevet-miel', x: 2.5, y: 0.5 },
        ],
        { fonctions: { salle: ['chambre'] } },
      ),
  },
  {
    regle: 'fenetre',
    faux: () => controler([ARMOIRE], {}, { fenetres: [{ cote: 'nord', de: 0, a: 1 }] }),
    juste: () =>
      controler([{ ...ARMOIRE, x: 3.5 }], {}, { fenetres: [{ cote: 'nord', de: 0, a: 1 }] }),
  },
  {
    regle: 'piece-adaptee',
    faux: () =>
      controler([{ id: 'feu', type: 'cuisiniere', x: 0.5, y: 0.5 }], {
        fonctions: { salle: ['reserve'] },
      }),
    juste: () =>
      controler([{ id: 'feu', type: 'cuisiniere', x: 0.5, y: 0.5 }], {
        fonctions: { salle: ['cuisine'] },
      }),
  },
  {
    regle: 'fonction',
    faux: () => controler([ARMOIRE], { fonctions: { salle: ['chambre'] } }),
    juste: () =>
      controler(
        [
          { ...ARMOIRE, x: 5.5 },
          { id: 'lit', type: 'lit-double', x: 1, y: 1 },
        ],
        {
          fonctions: { salle: ['chambre'] },
        },
      ),
  },
  {
    regle: 'doublon',
    faux: () =>
      controler(
        [
          { id: 'feu', type: 'cuisiniere', x: 0.5, y: 0.5 },
          { id: 'feu-2', type: 'cuisiniere', x: 5.5, y: 0.5 },
        ],
        { fonctions: { salle: ['cuisine'] } },
      ),
    juste: () =>
      controler([{ id: 'feu', type: 'cuisiniere', x: 0.5, y: 0.5 }], {
        fonctions: { salle: ['cuisine'] },
      }),
  },
  {
    regle: 'place-libre',
    // Une alcôve de quatre cases où le joueur range: l'armoire et son dégagement la remplissent.
    faux: () => controler([ARMOIRE], {}, { zonesJoueur: [{ ...ZONE, rect: [0, 0, 2, 2] }] }),
    juste: () => controler([ARMOIRE], {}, { zonesJoueur: [{ ...ZONE, rect: [0, 0, 6, 5] }] }),
  },
  {
    regle: 'exception-inutile',
    faux: () =>
      controler([ARMOIRE], {
        exceptions: [{ regle: 'appui', sujet: 'armoire', raison: 'elle sert de paravent' }],
      }),
    juste: () =>
      controler([{ ...ARMOIRE, x: 4.5, y: 2.5 }], {
        exceptions: [{ regle: 'appui', sujet: 'armoire', raison: 'elle sert de paravent' }],
      }),
  },
];

describe('règles de pose: les données', () => {
  it('se chargent sans faute, et chaque fiche de meuble a sa règle de pose', () => {
    expect(fautesDonneesPose(DONNEES)).toEqual([]);
    const sans = [...DONNEES.fiches.values()].filter((f) => f.placement === undefined);
    expect(sans.map((f) => f.id)).toEqual([]);
    expect(DONNEES.fiches.size).toBeGreaterThan(100);
  });

  it('un meuble factice créé depuis le gabarit hérite des défauts de sa famille', () => {
    const gabarit: unknown = JSON.parse(
      stripComments(
        readFileSync(path.join(PAQUET, 'donnees', '_gabarits', 'meuble.jsonc'), 'utf8'),
      ),
    );
    const brut = { ...(gabarit as Record<string, unknown>), id: 'meuble-factice' };
    const siege = lireFichePose('meuble-factice', brut);
    expect(siege).not.toBeNull();
    if (siege === null) return;
    // Tel quel: la famille « siege » du gabarit.
    expect(resoudrePose(siege, DONNEES.familles)).toMatchObject({
      famille: 'siege',
      appui: 'free',
      tourne: { familles: ['table', 'comptoir', 'plan-de-travail'], portee: 0.5 },
    });
    // Un seul champ changé, la famille: tout le reste suit, sans code.
    const fiche = lireFichePose('meuble-factice', { ...brut, placement: { family: 'armoire' } });
    if (fiche === null) throw new Error('fiche factice illisible');
    expect(resoudrePose(fiche, DONNEES.familles)).toMatchObject({
      famille: 'armoire',
      appui: 'back',
      degagement: { front: 1, back: 0, left: 0, right: 0 },
      usage: { cotes: ['front'], tous: false },
      haut: true,
    });
    // Et son exception l'emporte sur la famille.
    const basse = lireFichePose('meuble-factice', {
      ...brut,
      placement: { family: 'armoire', tall: false, clearance: { front: 0.5 } },
    });
    if (basse === null) throw new Error('fiche factice illisible');
    expect(resoudrePose(basse, DONNEES.familles)).toMatchObject({
      haut: false,
      degagement: { front: 0.5 },
    });
    // Posé au milieu d'une pièce, il est jugé comme une armoire, sans autre changement.
    const donnees = { ...DONNEES, fiches: new Map(DONNEES.fiches).set(fiche.id, fiche) };
    const milieu = controler(
      [{ id: 'neuf', type: 'meuble-factice', x: 4.5, y: 2.5 }],
      {},
      {},
      donnees,
    );
    expect(regles(milieu)).toContain('appui');
    const auMur = controler(
      [{ id: 'neuf', type: 'meuble-factice', x: 0.5, y: 0.5 }],
      {},
      {},
      donnees,
    );
    expect(auMur.diagnostics).toEqual([]);
  });

  it('une famille inconnue est refusée en clair', () => {
    const fiche = lireFichePose('meuble-factice', {
      schema: 1,
      id: 'meuble-factice',
      size: { w: 1, h: 1 },
      solid: true,
      bricks: [],
      placement: { family: 'famille-qui-n-existe-pas' },
    });
    if (fiche === null) throw new Error('fiche factice illisible');
    expect(() => resoudrePose(fiche, DONNEES.familles)).toThrow(/famille de pose inconnue/);
  });
});

describe('contrôle de cohérence: une pièce factice par règle', () => {
  it('une pièce vide, ou bien meublée, ne dit rien', () => {
    expect(controler([]).diagnostics).toEqual([]);
    const bien = controler([
      ARMOIRE,
      TABLE,
      { id: 'chaise', type: 'chaise', x: 3.5, y: 1.5 },
      { id: 'lampe', type: 'lampe-a-petrole', x: 4.4, y: 2.4, on: 'table' },
      { id: 'horloge', type: 'horloge-murale', x: 3.5, y: 0.5 },
      { id: 'seau', type: 'seau', x: 5.5, y: 4.5 },
    ]);
    expect(bien.diagnostics.map((d) => d.message)).toEqual([]);
  });

  it.each(CAS)(
    '$regle: le cas fautif est signalé, le cas juste passe',
    ({ regle, faux, juste }) => {
      expect(regles(faux())).toContain(regle);
      const bon = juste();
      expect(regles(bon)).not.toContain(regle);
      expect(erreurs(bon)).toEqual([]);
    },
  );

  it('regarde: dehors, un banc présente sa façade à ce qu’il regarde', () => {
    const plan = lirePlan(dossierGabarit());
    const banc = {
      id: 'banc-factice',
      type: 'banc',
      x: 10,
      y: 10,
      pourquoi: 'banc factice du test: il regarde la rivière, au nord',
      regarde: [10, 2] as [number, number],
      acte: 1,
    };
    const avec = (rotation: 0 | 2): Rapport | null =>
      controlerDehors(
        { ...plan, mobilier: { ...plan.mobilier, meubles: [{ ...banc, rotation }] } },
        'bourg',
        DONNEES,
      );
    expect(regles(avec(0) ?? controler([]))).toContain('regarde');
    expect(avec(2)?.diagnostics).toEqual([]);
    expect(controlerDehors(plan, 'zone-inconnue', DONNEES)).toBeNull();
  });

  it('portes: rien dans l’ouverture d’une cloison entre deux pièces', () => {
    // Une cloison nord-sud, ouverte d'un mètre à mi-hauteur (case 3; 2).
    const cloisons = {
      cloisons: [
        [3, 0, 1, 2],
        [3, 3, 1, 2],
      ],
    };
    const dedans = controler([{ id: 'caisse', x: 3.5, y: 2.5 }], cloisons);
    expect(dedans.diagnostics.map((d) => d.regle)).toContain('portes');
    expect(regles(controler([{ id: 'seau', type: 'seau', x: 3.5, y: 2.5 }], cloisons))).toContain(
      'porte-encombree',
    );
    expect(controler([{ id: 'caisse', x: 4.5, y: 0.5 }], cloisons).diagnostics).toEqual([]);
  });

  it('point: un siège se pointe sur la chaise même, un poste non', () => {
    const chaise = { id: 'chaise', type: 'chaise', x: 0.5, y: 0.5, rotation: 1 } as const;
    const sur = (role: string): Rapport =>
      controler([chaise], { points: [{ id: 'p', x: 0.5, y: 0.5, role, qui: null }] });
    expect(regles(sur('siege'))).not.toContain('point');
    expect(regles(sur('poste'))).toContain('point');
  });

  it('toutes les règles ont leur cas', () => {
    const couvertes = new Set<string>([...CAS.map((c) => c.regle), 'regarde']);
    expect(REGLES.filter((id) => !couvertes.has(id))).toEqual([]);
  });

  it('une règle se coupe et change de gravité par les données', () => {
    const fautif = [{ ...ARMOIRE, x: 4.5, y: 2.5 }];
    const avec = (reglage: { active: boolean; gravite: 'erreur' | 'alerte' }): Rapport =>
      controler(
        fautif,
        {},
        {},
        {
          ...DONNEES,
          regles: {
            ...DONNEES.regles,
            regles: {
              ...DONNEES.regles.regles,
              appui: { ...DONNEES.regles.regles.appui, ...reglage },
            },
          },
        },
      );
    expect(regles(avec({ active: false, gravite: 'erreur' }))).not.toContain('appui');
    const alerte = avec({ active: true, gravite: 'alerte' }).diagnostics.find(
      (d) => d.regle === 'appui',
    );
    expect(alerte?.gravite).toBe('alerte');
  });

  it('une exception écrite au plan accepte le diagnostic, avec sa raison', () => {
    const rapport = controler([{ ...ARMOIRE, x: 4.5, y: 2.5 }], {
      exceptions: [{ regle: 'appui', sujet: 'armoire', raison: 'elle sert de paravent' }],
    });
    expect(regles(rapport)).not.toContain('appui');
    expect(rapport.acceptes.map((d) => [d.regle, d.sujet, d.accepte])).toEqual([
      ['appui', 'armoire', 'elle sert de paravent'],
    ]);
  });

  it('la proposition est une pose correcte, et ses opérations sont celles de l’éditeur', () => {
    const fautif = controler([{ ...ARMOIRE, x: 4.5, y: 2.5 }]);
    const proposition = fautif.diagnostics.find((d) => d.regle === 'appui')?.proposition;
    expect(proposition).toBeDefined();
    if (proposition === undefined) return;
    expect(proposition.id).toBe('armoire');
    expect(proposition.operations.every((op) => op.dans === 'factice' && op.id === 'armoire')).toBe(
      true,
    );
    const corrige = controler(
      [{ ...ARMOIRE, ...proposition, id: 'armoire' }].map(({ id, type, x, y, rotation }) => ({
        id,
        type,
        x,
        y,
        rotation,
      })),
    );
    expect(corrige.diagnostics).toEqual([]);
  });

  it('chez le joueur: un baquet posé au milieu de la seule pièce est signalé', () => {
    // Le cas de la maison du garde: la pièce se remplit, le baquet arrive au milieu.
    const rapport = controler(
      [
        { id: 'lit', type: 'lit-double', x: 5, y: 1, rotation: 3 },
        { id: 'table', type: 'table-a-manger', x: 1, y: 0.5 },
        { ...ARMOIRE, x: 3.5 },
        { id: 'coffre', type: 'coffre', x: 0.5, y: 2.5, rotation: 1 },
      ],
      { fonctions: { salle: ['salle-commune', 'chambre'] } },
      {
        zonesJoueur: [{ ...ZONE, fonctions: ['sleep', 'store', 'wash'], rect: [0, 0, 6, 5] }],
        posesJoueur: [{ id: 'chez-soi.pose-1', type: 'baquet', x: 3, y: 2.5, rotation: 3 }],
      },
    );
    const baquet = rapport.diagnostics.filter((d) => d.sujet === 'chez-soi.pose-1');
    expect(baquet.map((d) => d.regle)).toContain('appui');
    // Le meuble du joueur n'est pas au plan: la proposition donne la place, sans opération.
    expect(baquet.find((d) => d.regle === 'appui')?.proposition?.operations).toEqual([]);
    expect(rapport.zonesJoueur[0]).toMatchObject({ nom: 'Salle', cases: 30 });
  });
});

describe('ensembles de meubles', () => {
  const ensembles = chargerEnsembles();
  const vide = { largeur: 8, hauteur: 8 };
  /** Une pièce vide de 8 m de côté, la porte dans l'angle sud-ouest. */
  const GRANDE = {
    ...vide,
    pieces: [['salle', [0, 0, 8, 8]]],
    porte: { x: 0.5, y: 7.5, regard: 2 },
  };
  const GEOMETRIE: readonly Regle[] = [
    'hors-piece',
    'cloison',
    'chevauchement',
    'appui',
    'sur-plateau',
    'degagement',
    'degagement-encombre',
    'acces',
    'tourne',
    'tourne-loin',
    'face-au-mur',
    'aupres',
  ];

  it('il y en a six au moins, tirés des intérieurs d’Aubrune', () => {
    expect(ensembles.size).toBeGreaterThanOrEqual(6);
    const plan = lirePlan(dossierPlan('aubrune'));
    const ids = new Set(
      Object.values(plan.interieurs).flatMap((it) => it.meubles.map((m) => m.id)),
    );
    for (const ensemble of ensembles.values()) {
      const cites = ensemble.tire_de.match(/[a-z][a-z0-9-]+-[a-z0-9-]+/g) ?? [];
      expect(
        cites.some((id) => ids.has(id)),
        ensemble.id,
      ).toBe(true);
    }
  });

  it('chaque ensemble déplié est cohérent, contre chacun des quatre murs', () => {
    for (const ensemble of ensembles.values())
      for (const mur of MURS) {
        const pose =
          ensemble.appui === 'dos'
            ? poseContreMur(ensemble, vide, mur, 4)
            : { x: 4, y: 4, rotation: MURS.indexOf(mur) as 0 | 1 | 2 | 3 };
        const meubles = deplierEnsemble(ensemble, 'essai', pose, 'essai dans une pièce vide');
        const rapport = controlerInterieur(piece(meubles, GRANDE), DONNEES);
        const fautes = rapport.diagnostics.filter(
          (d) => d.gravite === 'erreur' || GEOMETRIE.includes(d.regle),
        );
        expect(fautes.map((d) => `${ensemble.id} au ${mur}: ${d.message}`)).toEqual([]);
      }
  });

  it('le gabarit commenté est un ensemble valide et cohérent', () => {
    const gabarit = v.parse(
      EnsembleSchema,
      JSON.parse(
        stripComments(
          readFileSync(path.join(PAQUET, 'donnees-src', '_gabarits', 'ensemble.jsonc'), 'utf8'),
        ),
      ),
    );
    const meubles = deplierEnsemble(
      gabarit,
      'essai',
      poseContreMur(gabarit, vide, 'ouest', 4),
      'essai',
    );
    const rapport = controlerInterieur(piece(meubles, GRANDE), DONNEES);
    expect(rapport.diagnostics.map((d) => d.message)).toEqual([]);
  });

  it('« poser-ensemble » le déplie dans le plan: identifiants stables, pourquoi repris', () => {
    const plan = lirePlan(dossierPlan('aubrune'));
    const ctx = chargerContexte('aubrune');
    const op = {
      op: 'poser-ensemble',
      dans: 'maison-etage',
      ensemble: 'bureau-et-chaise',
      prefixe: 'etage-bureau',
      mur: 'nord',
      le_long: 5,
      pourquoi: 'un coin pour écrire, sous la lucarne',
    };
    const avant = plan.interieurs['maison-etage']?.meubles ?? [];
    const apres = appliquerOperations(plan, [op], ctx).interieurs['maison-etage']?.meubles ?? [];
    const poses = apres.slice(avant.length);
    expect(poses.map((m) => m.id)).toEqual([
      'etage-bureau-bureau',
      'etage-bureau-chaise',
      'etage-bureau-lampe',
      'etage-bureau-registres',
      'etage-bureau-journal',
    ]);
    expect(poses[0]).toMatchObject({ type: 'table-a-manger', x: 5, y: 0.5, rotation: 0 });
    expect(poses[2]).toMatchObject({ on: 'etage-bureau-bureau' });
    expect(poses.every((m) => m.pourquoi.includes('un coin pour écrire, sous la lucarne'))).toBe(
      true,
    );
    // Rejoué, le même ensemble donne les mêmes identifiants: la seconde pose est refusée.
    expect(() => appliquerOperations(plan, [op, op], ctx)).toThrow();
    expect(() => appliquerOperations(plan, [{ ...op, ensemble: 'inconnu' }], ctx)).toThrow(
      /inconnu/,
    );
  });
});

describe('contrôle de cohérence: Aubrune', () => {
  const releve = controlerLieu('aubrune');

  it('contrôle les vingt-deux intérieurs (le tunnel depuis le 2026-12-28), et chaque pièce déclare sa fonction', () => {
    expect(releve.rapports).toHaveLength(22);
    const sansFonction = releve.rapports.flatMap((r) =>
      r.pieces.filter((p) => p.fonctions.length === 0).map((p) => `${r.id}: ${p.nom}`),
    );
    expect(sansFonction).toEqual([]);
  });

  it('le baquet de départ de la maison du garde tient dans un angle de la salle: aucune exception, aucun diagnostic', () => {
    const maison = releve.rapports.find((r) => r.id === 'maison-rdc');
    // La salle garde une pose correcte pour un coffre: sa zone n'est plus signalée.
    expect(
      (maison?.diagnostics ?? []).filter((d) => d.sujet.startsWith('zone:maison-du-garde.salle')),
    ).toEqual([]);
    const baquet = (l: readonly { sujet: string }[]): unknown[] =>
      l.filter((d) => d.sujet === 'maison-du-garde.pose-1');
    expect(baquet(maison?.diagnostics ?? [])).toEqual([]);
    expect(baquet(maison?.acceptes ?? [])).toEqual([]);
  });

  it('le relevé se rend en JSON et en Markdown', () => {
    const json = JSON.parse(jsonReleve(releve)) as {
      rapports: unknown[];
      total: { erreurs: number };
    };
    expect(json.rapports).toHaveLength(22);
    expect(json.total.erreurs).toBe(0);
    expect(markdownReleve(releve)).toContain('### `maison-rdc`');
  });
});
