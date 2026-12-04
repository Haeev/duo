/**
 * Les ensembles de meubles (outil C1 de l'Atelier): un groupe réutilisable écrit une fois en
 * données (`donnees-src/ensembles/<id>.json`: une table et ses chaises, un coin cuisine, un lit
 * et son chevet) et déplié en meubles du plan par l'opération `poser-ensemble`.
 *
 * Repère d'un ensemble: celui d'un meuble en rotation 0. (0, 0) est le coin de son emprise au
 * fond à gauche; x court le long du mur d'appui, y s'en éloigne (y = 0: le dos, contre le mur;
 * y = profondeur: la façade). Posé en rotation r, tout tourne de r quarts autour du milieu de
 * l'emprise, comme un meuble. Module pur (Valibot seul).
 */
import * as v from 'valibot';
import type { MeubleInterieur } from './schema.ts';

const Texte = v.pipe(v.string(), v.minLength(1));
const Nom = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{0,39}$/));
const Suffixe = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{0,19}$/));
const Num = v.pipe(v.number(), v.finite());
const Positif = v.pipe(v.number(), v.finite(), v.minValue(0.5), v.maxValue(20));

export const EnsembleSchema = v.strictObject({
  schema: v.literal(1),
  id: Nom,
  nom: Texte,
  /** Quand s'en servir, et ce qu'il faut laisser libre autour. */
  dit: Texte,
  /** Les meubles d'un intérieur dont il est tiré (pour retrouver l'original). */
  tire_de: Texte,
  /** `dos`: son fond (y = 0) se pose contre un mur; `libre`: n'importe où. */
  appui: v.picklist(['dos', 'libre']),
  emprise: v.strictObject({ largeur: Positif, profondeur: Positif }),
  /** Vrai: les meubles dépliés forment un groupe du jeu (`group`: le repas à deux). */
  groupe: v.exactOptional(v.boolean()),
  meubles: v.pipe(
    v.array(
      v.strictObject({
        /** Fin de l'identifiant du meuble déplié: `<préfixe>-<suffixe>`. */
        suffixe: Suffixe,
        /** Fiche du meuble (`donnees/commun/meubles/<type>.json`). */
        type: Nom,
        x: Num,
        y: Num,
        rotation: v.picklist([0, 1, 2, 3]),
        /** Suffixe du porteur, dans le même ensemble: l'objet est posé sur son plateau. */
        on: v.exactOptional(Suffixe),
        /** Pourquoi ce meuble est là dans l'ensemble (repris dans le plan). */
        pourquoi: Texte,
      }),
    ),
    v.minLength(2),
  ),
});
export type Ensemble = v.InferOutput<typeof EnsembleSchema>;

export const MURS = ['nord', 'est', 'sud', 'ouest'] as const;
export type Mur = (typeof MURS)[number];

/** Où l'ensemble se pose: le milieu de son emprise, et ses quarts de tour (0: dos au nord). */
export interface PoseEnsemble {
  readonly x: number;
  readonly y: number;
  readonly rotation: 0 | 1 | 2 | 3;
}

/** Quarts de tour qui mettent le dos de l'ensemble contre ce mur. */
const ROTATION_DU_MUR: Readonly<Record<Mur, 0 | 1 | 2 | 3>> = { nord: 0, ouest: 1, sud: 2, est: 3 };

/**
 * La pose d'un ensemble adossé à un mur d'une pièce de `largeur` x `hauteur` m: `leLong` est la
 * place du milieu de l'ensemble le long de ce mur (m depuis son coin nord ou ouest), `ecart` sa
 * distance au mur.
 */
export function poseContreMur(
  ensemble: Ensemble,
  piece: { readonly largeur: number; readonly hauteur: number },
  mur: Mur,
  leLong: number,
  ecart = 0,
): PoseEnsemble {
  const demi = ensemble.emprise.profondeur / 2;
  switch (mur) {
    case 'nord':
      return { x: leLong, y: ecart + demi, rotation: ROTATION_DU_MUR.nord };
    case 'sud':
      return { x: leLong, y: piece.hauteur - ecart - demi, rotation: ROTATION_DU_MUR.sud };
    case 'ouest':
      return { x: ecart + demi, y: leLong, rotation: ROTATION_DU_MUR.ouest };
    case 'est':
      return { x: piece.largeur - ecart - demi, y: leLong, rotation: ROTATION_DU_MUR.est };
  }
}

/** Cosinus et sinus d'un nombre de quarts de tour: exacts, sans passer par les radians. */
const QUARTS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

function arrondi(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Fautes d'un ensemble: suffixes en double, porteur absent, meuble hors de l'emprise. */
export function fautesEnsemble(ensemble: Ensemble): string[] {
  const fautes: string[] = [];
  const suffixes = new Set<string>();
  for (const m of ensemble.meubles) {
    if (suffixes.has(m.suffixe)) fautes.push(`suffixe en double « ${m.suffixe} »`);
    suffixes.add(m.suffixe);
    if (m.x < 0 || m.x > ensemble.emprise.largeur || m.y < 0 || m.y > ensemble.emprise.profondeur)
      fautes.push(`« ${m.suffixe} » a son centre hors de l'emprise`);
  }
  for (const m of ensemble.meubles)
    if (m.on !== undefined && (!suffixes.has(m.on) || m.on === m.suffixe))
      fautes.push(`« ${m.suffixe} » est posé sur « ${m.on} », absent de l'ensemble`);
  return fautes;
}

/**
 * Déplie un ensemble en meubles du plan: identifiants stables (`<préfixe>-<suffixe>`), positions
 * et rotations tournées avec lui, « pourquoi » de chaque meuble repris et suivi de celui de la
 * pose. Même convention que les meubles: un quart de tour envoie (dx, dy) sur (dy, -dx).
 */
export function deplierEnsemble(
  ensemble: Ensemble,
  prefixe: string,
  pose: PoseEnsemble,
  pourquoi: string,
): MeubleInterieur[] {
  const [cos, sin] = QUARTS[pose.rotation] ?? [1, 0];
  const { largeur, profondeur } = ensemble.emprise;
  return ensemble.meubles.map((m) => {
    const dx = m.x - largeur / 2;
    const dy = m.y - profondeur / 2;
    return {
      id: `${prefixe}-${m.suffixe}`,
      type: m.type,
      x: arrondi(pose.x + dx * cos + dy * sin),
      y: arrondi(pose.y - dx * sin + dy * cos),
      rotation: ((m.rotation + pose.rotation) % 4) as 0 | 1 | 2 | 3,
      ...(m.on === undefined ? {} : { on: `${prefixe}-${m.on}` }),
      pourquoi: `${m.pourquoi} (${ensemble.nom}: ${pourquoi})`,
      ...(ensemble.groupe === true ? { jeu: { group: prefixe } } : {}),
    };
  });
}
