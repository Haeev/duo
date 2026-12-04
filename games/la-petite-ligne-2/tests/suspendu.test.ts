import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { controlerInterieur, type Rapport } from '../outils/lieu/coherence';
import { lireFichePose, type DonneesPose } from '../outils/lieu/pose';
import { InterieurSchema } from '../outils/lieu/schema';
import { chargerDonneesPose } from '../outils/lieu/source-pose';
import { PAQUET } from '../outils/lieu/source';
import { stripComments } from '../outils/nouveau';
import { resolvePlacement, type RelationScene } from '../src/atelier/relations';
import { loadContent } from '../src/donnees/charger';
import { PropSchema, type PropDef } from '../src/donnees/schemas/meuble';
import { hungBase } from '../src/rendu/lieu/description';
import { DECOR_MANIFEST } from '../src/rendu/lieu/decors-manifeste';
import { roomStyle } from '../src/rendu/lieu/reglages-pieces';
import { gameDataFiles } from './aides';

// La famille de pose « suspendu » (objet pendu au plafond). Test court: une suspension factice
// tirée du gabarit des meubles, sans autre code, est contrôlée, posée et accrochée au plafond.

const DONNEES = chargerDonneesPose();
const content = loadContent(gameDataFiles());

/** Une suspension factice: le gabarit des meubles, sa famille changée, une brique d'usage. */
function suspensionFactice(): Record<string, unknown> {
  const gabarit = JSON.parse(
    stripComments(readFileSync(path.join(PAQUET, 'donnees', '_gabarits', 'meuble.jsonc'), 'utf8')),
  ) as Record<string, unknown>;
  return {
    ...gabarit,
    id: 'suspension-factice',
    model: 'bell-rope',
    solid: false,
    placeable: false,
    placement: { family: 'suspendu', extent: 0.3 },
  };
}

/** Les données de pose avec la suspension factice, pendante sur `longueur` mètres. */
function donnees(longueur: number): DonneesPose {
  const fiche = lireFichePose('suspension-factice', suspensionFactice());
  if (fiche === null || DONNEES.hauteurs === undefined) throw new Error('données factices');
  return {
    ...DONNEES,
    fiches: new Map(DONNEES.fiches).set(fiche.id, fiche),
    hauteurs: {
      ...DONNEES.hauteurs,
      longueurs: new Map(DONNEES.hauteurs.longueurs).set(fiche.id, longueur),
    },
  };
}

/** Pièce de 6 m sur 5 (style par défaut, plafond à 2,5 m), porte au sud en (2,5; 4,5). */
function controler(
  meubles: readonly { id: string; type: string; x: number; y: number }[],
  longueur = 1.2,
): Rapport {
  const it = v.parse(InterieurSchema, {
    schema: 1,
    id: 'factice',
    batiment: 'factice',
    nom: 'la pièce factice',
    largeur: 6,
    hauteur: 5,
    niveau: 0,
    annexe: { x: 0, y: 0 },
    note: 'pièce factice du test des objets suspendus',
    pieces: [['salle', [0, 0, 6, 5]]],
    fonctions: { salle: ['libre'] },
    cloisons: [],
    meubles: meubles.map((m) => ({ rotation: 0, pourquoi: 'meuble factice', ...m })),
    points: [],
    porte: { x: 2.5, y: 4.5, regard: 2 },
    escaliers: [],
  });
  return controlerInterieur(it, donnees(longueur));
}

function suspendu(r: Rapport): string[] {
  return r.diagnostics.filter((d) => d.regle === 'suspendu').map((d) => d.message);
}

const SUSPENSION = { id: 'suspension', type: 'suspension-factice' } as const;

describe('famille suspendu: un objet pendu au plafond', () => {
  it('posé loin des murs, sur un sol libre, à portée de main: rien à dire', () => {
    const r = controler([{ ...SUSPENSION, x: 3.5, y: 2 }]);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(suspendu(r)).toEqual([]);
  });

  it('son emprise au sol reste libre: ni au-dessus d’un lit, ni d’un meuble', () => {
    const lit = { id: 'lit', type: 'lit-double', x: 1, y: 1 };
    expect(suspendu(controler([lit, { ...SUSPENSION, x: 1.2, y: 1.2 }]))).toEqual([
      expect.stringContaining('au-dessus du lit « lit »'),
    ]);
    const caisse = { id: 'caisse', type: 'caisse', x: 5.5, y: 0.5 };
    expect(suspendu(controler([caisse, { ...SUSPENSION, x: 5.5, y: 0.6 }]))).toEqual([
      expect.stringContaining('au-dessus de « caisse »'),
    ]);
  });

  it('ni sur le seuil ni devant la porte', () => {
    expect(suspendu(controler([{ ...SUSPENSION, x: 2.5, y: 3.6 }]))).toEqual([
      expect.stringContaining('devant la porte'),
    ]);
  });

  it('il tient sous le plafond, et une brique met son bas à portée de main', () => {
    // Plafond du style par défaut: 2,5 m. Modèle de 2,8 m: il traîne au sol.
    expect(suspendu(controler([{ ...SUSPENSION, x: 3.5, y: 2 }], 2.8))).toEqual([
      expect.stringContaining('il traîne au sol'),
    ]);
    // Modèle de 0,5 m: son bas est à 2 m, hors de portée (le gabarit porte une brique « sit »).
    expect(suspendu(controler([{ ...SUSPENSION, x: 3.5, y: 2 }], 0.5))).toEqual([
      expect.stringContaining('hors de portée de main'),
    ]);
  });

  it('au rendu, le haut du modèle touche le plafond de sa pièce', () => {
    const def: PropDef = v.parse(PropSchema, suspensionFactice());
    const top = DECOR_MANIFEST.models['bell-rope']?.size.h ?? Number.NaN;
    expect(hungBase(def, 'eglise')).toBeCloseTo(roomStyle('eglise').height - top, 6);
    expect(hungBase(def, undefined)).toBeCloseTo(roomStyle(undefined).height - top, 6);
    const cloche = content.props.cloche;
    if (cloche === undefined) throw new Error('fiche absente: cloche');
    expect(hungBase(cloche, 'eglise')).toBeNull();
  });

  it('à l’Atelier, il garde sa place au centimètre: ni mur ni demi-case', () => {
    const cloche = content.props.cloche;
    if (cloche === undefined) throw new Error('fiche absente: cloche');
    const scene: RelationScene = {
      room: { x0: 0, y0: 0, x1: 5, y1: 5 },
      indoor: true,
      pieces: [],
      objects: [{ id: 'cloche', type: 'cloche', x: 4, y: 2.5, rotation: 0, def: cloche }],
      origin: { x: 0, y: 0 },
    };
    const def: PropDef = v.parse(PropSchema, suspensionFactice());
    const r = resolvePlacement(
      scene,
      { id: 'suspension', def },
      { aCoteDe: 'cloche', cote: 'est', ecart: 0.1 },
    );
    // Bord de la cloche à 4,5; emprise de 0,3: centre à 4,75, à 0,1 m du mur sans s'y coller.
    expect(r).toMatchObject({ x: 4.75, y: 2.5, alertes: [] });
  });
});
