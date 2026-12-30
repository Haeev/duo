/**
 * Les opérations de l'éditeur sur le mobilier d'un plan (ADR 0024): une liste JSON que l'Atelier
 * envoie, appliquée d'un bloc. Tout passe ou rien ne passe: la liste est appliquée sur une copie
 * du plan, puis le plan entier est validé (type connu, meuble dans les murs, identifiant unique).
 *
 *   {"op": "poser", "dans": "halte", "meuble": {"id": "halte-tonneau", "type": "tonneau", "x": 2.5, "y": 0.5, "rotation": 0, "pourquoi": "..."}}
 *   {"op": "deplacer", "dans": "halte", "id": "halte-tonneau", "x": 3.5, "y": 0.5, "pourquoi": "..."}  (pourquoi facultatif)
 *   {"op": "deplacer", "dans": "dehors", "id": "cafe-friche-1", "x": 251.5, "y": 110.5, "quand": "cafe-ferme"}  (quand: dehors seulement)
 *   {"op": "tourner", "dans": "dehors", "id": "siege-banc-place", "rotation": 2}
 *   {"op": "retirer", "dans": "halte", "id": "halte-tonneau"}
 *   {"op": "poser-ensemble", "dans": "marthe", "ensemble": "coin-cuisine", "prefixe": "marthe-cuisine", "mur": "nord", "le_long": 3.5, "pourquoi": "..."}
 *
 * Dehors, `deplacer` et `retirer` trouvent aussi un arbre du plan (`dehors/nature.json`, `arbres`).
 * Un arbre n'a ni rotation ni condition de présence. Un arbre neuf se pose par `planter`:
 *   {"op": "planter", "dans": "dehors", "arbre": {"id": "chene-pre", "type": "chene", "x": 12.5, "y": 8, "pourquoi": "..."}}
 *
 * `dans` vaut `dehors` ou l'identifiant d'un intérieur. Le meuble posé a les champs de son fichier
 * (`dehors/mobilier.json` ou `interieurs/<id>.json`): son « pourquoi » est donc obligatoire.
 * `poser-ensemble` déplie un ensemble (`donnees-src/ensembles/<id>.json`, `ensembles.ts`) en
 * meubles ordinaires: dos au mur choisi (`mur`, `le_long`, `ecart` facultatif), ou à une place
 * dite (`x`, `y`, `rotation`: le milieu de son emprise).
 */
import * as v from 'valibot';
import { deplierEnsemble, fautesEnsemble, MURS, poseContreMur } from './ensembles.ts';
import { arrondi } from './geometrie.ts';
import {
  ArbreSchema,
  ErreurPlan,
  MeubleDehorsSchema,
  MeubleInterieurSchema,
  validerFichier,
  type Arbre,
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
    op: v.literal('planter'),
    dans: v.literal(DEHORS),
    /** L'arbre entier, tel qu'il s'écrit dans `dehors/nature.json`. */
    arbre: v.record(v.string(), v.unknown()),
    /** Identifiant de l'arbre après lequel l'insérer; à la fin de la liste sinon. */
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
    /** Dehors: condition de présence nommée (`dehors/conditions.json`), écrite ou remplacée. */
    quand: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  }),
  v.strictObject({
    op: v.literal('tourner'),
    dans: Dans,
    id: v.string(),
    /** Quarts de tour: 0 façade au sud, 1 à l'est, 2 au nord, 3 à l'ouest. */
    rotation: v.picklist([0, 1, 2, 3]),
  }),
  v.strictObject({ op: v.literal('retirer'), dans: Dans, id: v.string() }),
  v.strictObject({
    op: v.literal('poser-ensemble'),
    dans: Dans,
    /** Identifiant de l'ensemble (`donnees-src/ensembles/<id>.json`). */
    ensemble: v.string(),
    /** Début des identifiants des meubles dépliés (`<préfixe>-<suffixe>`): il ne change plus. */
    prefixe: v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{0,24}$/)),
    /** Pourquoi cet ensemble ici: repris dans le « pourquoi » de chaque meuble. */
    pourquoi: v.pipe(v.string(), v.minLength(3)),
    /** Mur d'appui d'un intérieur, et place du milieu de l'ensemble le long de ce mur (m). */
    mur: v.exactOptional(v.picklist(MURS)),
    le_long: v.exactOptional(Nombre),
    /** Distance au mur (m); 0 par défaut. */
    ecart: v.exactOptional(Nombre),
    /** Ou bien: le milieu de l'emprise et les quarts de tour (0: dos au nord). */
    x: v.exactOptional(Nombre),
    y: v.exactOptional(Nombre),
    rotation: v.exactOptional(v.picklist([0, 1, 2, 3])),
    /** Dehors seulement: l'acte où la zone s'ouvre. */
    acte: v.exactOptional(v.pipe(v.number(), v.integer())),
    apres: v.exactOptional(v.string()),
  }),
]);
export const OperationsSchema = v.array(OperationSchema);
export type Operation = v.InferOutput<typeof OperationSchema>;

type Meuble = MeubleDehors | MeubleInterieur;

/** Ce qu'il faut d'un meuble pour le déplacer avec ce qu'il porte. */
export interface Porte {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly on?: string | undefined;
}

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
export function bouger<T extends Porte>(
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
      const { pourquoi, quand } = op;
      if (quand !== undefined && op.dans !== DEHORS)
        return refuser('« quand » seulement pour un meuble du dehors');
      return bouges.map((m) =>
        m.id !== op.id
          ? m
          : {
              ...m,
              ...(pourquoi === undefined ? {} : { pourquoi }),
              ...(quand === undefined ? {} : { quand }),
            },
      );
    }
    case 'tourner': {
      const m = trouver(op.id);
      return bouger(meubles, op.id, { x: m.x, y: m.y, rotation: op.rotation });
    }
    case 'planter':
      return refuser('un arbre s’écrit avec les arbres du plan');
    case 'poser-ensemble':
      // Déplié en « poser » avant d'arriver ici (`appliquerOperations`).
      return refuser('ensemble non déplié');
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

/** Ce qu'un arbre du plan ne sait pas porter, ou `null` si l'opération peut s'écrire. */
export function refusArbre(op: {
  readonly op: string;
  readonly quand?: string | undefined;
}): string | null {
  if (op.op === 'tourner') return 'c’est un arbre: il ne se tourne pas (le plan n’a pas ce champ)';
  if (op.quand !== undefined)
    return 'c’est un arbre: il n’a pas de condition de présence (« quand »)';
  return null;
}

/** La même opération sur un arbre du plan. */
function appliquerArbre(
  arbres: readonly Arbre[],
  op: Extract<Operation, { op: 'deplacer' | 'tourner' | 'retirer' }>,
  refuser: (faute: string) => never,
): Arbre[] {
  const refus = refusArbre(op);
  if (refus !== null) return refuser(`« ${op.id} »: ${refus}`);
  if (op.op !== 'deplacer') return arbres.filter((a) => a.id !== op.id);
  const { x, y, pourquoi } = op;
  return arbres.map((a) =>
    a.id === op.id ? { ...a, x, y, ...(pourquoi === undefined ? {} : { pourquoi }) } : a,
  );
}

type PoserEnsemble = Extract<Operation, { op: 'poser-ensemble' }>;

/** Les opérations « poser » d'un ensemble déplié à sa place. */
function deplier(plan: PlanSource, op: PoserEnsemble, ctx: Contexte, titre: string): Operation[] {
  const refuser = (faute: string): never => {
    throw new ErreurPlan([`${titre}: ${faute}`]);
  };
  const ensemble =
    ctx.ensembles?.get(op.ensemble) ??
    refuser(`ensemble inconnu « ${op.ensemble} » (donnees-src/ensembles/${op.ensemble}.json)`);
  const fautes = fautesEnsemble(ensemble);
  if (fautes.length > 0) refuser(`ensemble « ${ensemble.id} » fautif: ${fautes.join('; ')}`);
  const dehors = op.dans === DEHORS;
  const interieur = Object.hasOwn(plan.interieurs, op.dans) ? plan.interieurs[op.dans] : undefined;
  if (!dehors && interieur === undefined)
    refuser(`intérieur inconnu « ${op.dans} » (« ${DEHORS} » ou un intérieur de lieu.json)`);
  const place = op.x !== undefined && op.y !== undefined && op.rotation !== undefined;
  const auMur = op.mur !== undefined && op.le_long !== undefined;
  if (place === auMur)
    refuser('donne « mur » et « le_long », ou bien « x », « y » et « rotation » (pas les deux)');
  if (dehors && auMur)
    refuser('dehors, il n’y a pas de mur d’appui: donne « x », « y », « rotation »');
  if (dehors && op.acte === undefined)
    refuser('dehors, il faut « acte » (l’acte où la zone s’ouvre)');
  const pose =
    op.mur !== undefined && op.le_long !== undefined && interieur !== undefined
      ? poseContreMur(ensemble, interieur, op.mur, op.le_long, op.ecart ?? 0)
      : { x: op.x ?? 0, y: op.y ?? 0, rotation: op.rotation ?? 0 };
  let apres = op.apres;
  return deplierEnsemble(ensemble, op.prefixe, pose, op.pourquoi).map((meuble): Operation => {
    const poser: Operation = {
      op: 'poser',
      dans: op.dans,
      meuble: dehors ? { ...meuble, acte: op.acte } : meuble,
      ...(apres === undefined ? {} : { apres }),
    };
    if (apres !== undefined) apres = meuble.id;
    return poser;
  });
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
  const lues = validerFichier(OperationsSchema, operations, 'opérations');
  let next = plan;
  // Un ensemble se déplie en autant de « poser », à la suite, dans l'ordre de ses meubles.
  const ops = lues.flatMap((op, index) => {
    const titre = `opération ${index + 1} (${op.op} dans « ${op.dans} »)`;
    return (op.op === 'poser-ensemble' ? deplier(plan, op, ctx, titre) : [op]).map((une) => ({
      op: une,
      titre,
    }));
  });
  ops.forEach(({ op, titre }) => {
    const refuser = (faute: string): never => {
      throw new ErreurPlan([`${titre}: ${faute}`]);
    };
    if (op.dans === DEHORS) {
      const { arbres } = next.nature;
      if (op.op === 'planter') {
        const arbre = validerFichier(ArbreSchema, op.arbre, titre);
        const pris = [...arbres, ...next.mobilier.meubles].some((o) => o.id === arbre.id);
        if (pris) refuser(`« ${arbre.id} » existe déjà dehors`);
        const rang = arbres.findIndex((a) => a.id === op.apres);
        if (op.apres !== undefined && rang < 0) refuser(`aucun arbre « ${op.apres} »`);
        const suite = arbres.toSpliced(rang < 0 ? arbres.length : rang + 1, 0, arbre);
        next = { ...next, nature: { ...next.nature, arbres: suite } };
        return;
      }
      if (
        (op.op === 'deplacer' || op.op === 'tourner' || op.op === 'retirer') &&
        arbres.some((a) => a.id === op.id)
      ) {
        const suite = appliquerArbre(arbres, op, refuser);
        next = { ...next, nature: { ...next.nature, arbres: suite } };
        return;
      }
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
