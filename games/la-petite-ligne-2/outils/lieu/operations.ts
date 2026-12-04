/**
 * Les opérations de l'éditeur sur le mobilier d'un plan (ADR 0024): une liste JSON que l'Atelier
 * envoie, appliquée d'un bloc. Tout passe ou rien ne passe: la liste est appliquée sur une copie
 * du plan, puis le plan entier est validé (type connu, meuble dans les murs, identifiant unique).
 *
 *   {"op": "poser", "dans": "halte", "meuble": {"id": "halte-tonneau", "type": "tonneau", "x": 2.5, "y": 0.5, "rotation": 0, "pourquoi": "..."}}
 *   {"op": "deplacer", "dans": "halte", "id": "halte-tonneau", "x": 3.5, "y": 0.5, "pourquoi": "..."}  (pourquoi facultatif)
 *   {"op": "tourner", "dans": "dehors", "id": "siege-banc-place", "rotation": 2}
 *   {"op": "retirer", "dans": "halte", "id": "halte-tonneau"}
 *
 * `dans` vaut `dehors` ou l'identifiant d'un intérieur. Le meuble posé a les champs de son fichier
 * (`dehors/mobilier.json` ou `interieurs/<id>.json`): son « pourquoi » est donc obligatoire.
 */
import * as v from 'valibot';
import { arrondi } from './geometrie.ts';
import {
  ErreurPlan,
  MeubleDehorsSchema,
  MeubleInterieurSchema,
  validerFichier,
  type MeubleDehors,
  type MeubleInterieur,
  type PlanSource,
} from './schema.ts';
import type { Contexte } from './source.ts';
import { validerPlan } from './valider.ts';

/** Là où vit le mobilier du dehors (`dans` d'une opération). */
export const DEHORS = 'dehors';

const Dans = v.pipe(v.string(), v.minLength(1));
const Nombre = v.pipe(v.number(), v.finite());

const OperationSchema = v.variant('op', [
  v.strictObject({
    op: v.literal('poser'),
    dans: Dans,
    /** Le meuble entier, tel qu'il s'écrit dans son fichier (validé selon `dans`). */
    meuble: v.record(v.string(), v.unknown()),
    /** Identifiant du meuble après lequel l'insérer; à la fin de la liste sinon. */
    apres: v.exactOptional(v.string()),
  }),
  v.strictObject({
    op: v.literal('deplacer'),
    dans: Dans,
    id: v.string(),
    x: Nombre,
    y: Nombre,
    /** Nouveau « pourquoi », quand la raison de la place change avec elle. */
    pourquoi: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  }),
  v.strictObject({
    op: v.literal('tourner'),
    dans: Dans,
    id: v.string(),
    /** Quarts de tour: 0 façade au sud, 1 à l'est, 2 au nord, 3 à l'ouest. */
    rotation: v.picklist([0, 1, 2, 3]),
  }),
  v.strictObject({ op: v.literal('retirer'), dans: Dans, id: v.string() }),
]);
export const OperationsSchema = v.array(OperationSchema);
export type Operation = v.InferOutput<typeof OperationSchema>;

type Meuble = MeubleDehors | MeubleInterieur;

/** Cosinus et sinus d'un nombre de quarts de tour: exacts, sans passer par les radians. */
const QUARTS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/**
 * Déplace (et tourne) un meuble avec ce qu'il porte: les objets posés sur lui gardent leur place
 * sur son plateau. Même convention que la pose d'origine: un quart de tour envoie (dx, dy) sur (dy, -dx).
 */
function bouger<T extends Meuble>(
  meubles: readonly T[],
  id: string,
  vers: { readonly x: number; readonly y: number; readonly rotation: number },
): T[] {
  const porteur = meubles.find((m) => m.id === id);
  if (porteur === undefined) return [...meubles];
  const quarts = (((vers.rotation - porteur.rotation) % 4) + 4) % 4;
  const [cos, sin] = QUARTS[quarts] ?? [1, 0];
  return meubles.map((m) => {
    if (m.id === id) return { ...m, x: vers.x, y: vers.y, rotation: vers.rotation };
    if (m.on !== id) return m;
    const dx = m.x - porteur.x;
    const dy = m.y - porteur.y;
    return {
      ...m,
      x: arrondi(vers.x + dx * cos + dy * sin, 3),
      y: arrondi(vers.y - dx * sin + dy * cos, 3),
      rotation: (m.rotation + quarts) % 4,
    };
  });
}

/** Applique une opération à la liste de meubles d'un endroit; `refuser` lève la faute. */
function appliquerUne<T extends Meuble>(
  meubles: readonly T[],
  op: Operation,
  meuble: T | undefined,
  refuser: (faute: string) => never,
): T[] {
  const trouver = (id: string): T =>
    meubles.find((m) => m.id === id) ?? refuser(`aucun meuble « ${id} » dans « ${op.dans} »`);
  switch (op.op) {
    case 'poser': {
      if (meuble === undefined) return refuser('meuble manquant');
      if (meubles.some((m) => m.id === meuble.id))
        return refuser(`« ${meuble.id} » existe déjà dans « ${op.dans} »`);
      if (op.apres === undefined) return [...meubles, meuble];
      const index = meubles.indexOf(trouver(op.apres));
      return [...meubles.slice(0, index + 1), meuble, ...meubles.slice(index + 1)];
    }
    case 'deplacer': {
      const bouges = bouger(meubles, op.id, {
        x: op.x,
        y: op.y,
        rotation: trouver(op.id).rotation,
      });
      const pourquoi = op.pourquoi;
      return pourquoi === undefined
        ? bouges
        : bouges.map((m) => (m.id === op.id ? { ...m, pourquoi } : m));
    }
    case 'tourner': {
      const m = trouver(op.id);
      return bouger(meubles, op.id, { x: m.x, y: m.y, rotation: op.rotation });
    }
    case 'retirer': {
      trouver(op.id);
      const portes = meubles.filter((m) => m.on === op.id).map((m) => m.id);
      if (portes.length > 0)
        return refuser(
          `« ${op.id} » porte encore ${portes.map((id) => `« ${id} »`).join(', ')}: retire d'abord ce qui est posé dessus`,
        );
      return meubles.filter((m) => m.id !== op.id);
    }
  }
}

/**
 * Rend le plan après les opérations, sans toucher à celui reçu. Lève `ErreurPlan` si la liste est
 * mal formée, si une opération ne s'applique pas, ou si le plan obtenu est fautif.
 */
export function appliquerOperations(
  plan: PlanSource,
  operations: unknown,
  ctx: Contexte,
): PlanSource {
  const ops = validerFichier(OperationsSchema, operations, 'opérations');
  let next = plan;
  ops.forEach((op, index) => {
    const titre = `opération ${index + 1} (${op.op} dans « ${op.dans} »)`;
    const refuser = (faute: string): never => {
      throw new ErreurPlan([`${titre}: ${faute}`]);
    };
    if (op.dans === DEHORS) {
      const meuble =
        op.op === 'poser' ? validerFichier(MeubleDehorsSchema, op.meuble, titre) : undefined;
      const meubles = appliquerUne(next.mobilier.meubles, op, meuble, refuser);
      next = { ...next, mobilier: { ...next.mobilier, meubles } };
      return;
    }
    const interieur = Object.hasOwn(next.interieurs, op.dans)
      ? next.interieurs[op.dans]
      : undefined;
    if (interieur === undefined) {
      refuser(`intérieur inconnu « ${op.dans} » (« ${DEHORS} » ou un intérieur de lieu.json)`);
      return;
    }
    const meuble =
      op.op === 'poser' ? validerFichier(MeubleInterieurSchema, op.meuble, titre) : undefined;
    const meubles = appliquerUne(interieur.meubles, op, meuble, refuser);
    next = { ...next, interieurs: { ...next.interieurs, [op.dans]: { ...interieur, meubles } } };
  });
  validerPlan(next, ctx);
  return next;
}
