/**
 * L'Atelier, outil A3: la jonction entre les opérations essayées dans la page (forme résolue
 * `SourceOperation`, qui vise les fichiers fabriqués de `donnees/`) et la source du plan
 * (`donnees-src/lieux/<lieu>/plan/`, ADR 0024). On n'écrit jamais un fichier fabriqué à la main:
 *
 *   - un meuble d'intérieur ou du mobilier du dehors devient une opération du plan
 *     (`outils/lieu/operations.ts`), enregistrée par `enregistrer` (plan réécrit, lieu refabriqué);
 *   - un arbre se pose, se déplace et se retire de même dans `dehors/nature.json`; la règle des arbres
 *     de `pnpm coherence` le juge (`controle-coherence.ts`);
 *   - un meuble de départ d'un logement (`furnished` de `donnees/lieux/<lieu>/logements/*.json`,
 *     écrit à la main, hors du plan) s'écrit dans son fichier.
 *
 * Tout ou rien: traduction, plan obtenu, contrôle de cohérence et fabrication sont jugés avant
 * d'écrire quoi que ce soit. Utilisé par le serveur de la session (pilote et page à la main).
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as prettier from 'prettier';
import { asQuarterTurn, mergeMove, type Pose, startRank } from '../../src/atelier/fusion.ts';
import type { SourceOperation } from '../../src/atelier/types';
import { chaineChangee, fabriquer, livrer, signerLesSources } from '../lieu/chaine.ts';
import { ecrireTout, photographier, retouchesDepuis } from '../lieu/ecriture.ts';
import { dans as dansPolygone } from '../lieu/geometrie.ts';
import {
  appliquerOperations,
  bouger,
  DEHORS,
  type Operation as OperationPlan,
  type Porte,
  refusArbre,
} from '../lieu/operations.ts';
import { ErreurPlan, idJeu, type PlanSource } from '../lieu/schema.ts';
import { chargerContexte, dossierPlan, lirePlan, PAQUET, textesAEcrire } from '../lieu/source.ts';
import {
  type CibleControle,
  chargerFiches,
  type ControleCoherence,
  type DiagnosticControle,
  lancerControle,
} from './controle.ts';
import { controleArbres, typesDArbres } from './controle-coherence.ts';

/** Une demande que la source refuse: rien n'est écrit, `fautes` dit pourquoi. */
export class RefusEnregistrement extends Error {
  readonly fautes: readonly string[];
  constructor(fautes: readonly string[]) {
    super(`enregistrement refusé, rien n'est écrit:\n${fautes.map((f) => `- ${f}`).join('\n')}`);
    this.name = 'RefusEnregistrement';
    this.fautes = fautes;
  }
}

type Cible =
  | { readonly genre: 'dehors'; readonly lieu: string }
  | { readonly genre: 'interieur'; readonly lieu: string; readonly id: string }
  | { readonly genre: 'logement'; readonly lieu: string; readonly fichier: string };

/** Le fichier fabriqué que vise une opération, ramené à sa source. */
function cibleDe(fichier: string): Cible {
  const parts = fichier.split('/');
  const [racine, lieu, dossier, nom] = parts;
  if (racine === 'lieux' && lieu !== undefined) {
    if (parts.length === 3 && dossier === 'carte.json') return { genre: 'dehors', lieu };
    if (parts.length === 4 && dossier === 'interieurs' && nom?.endsWith('.json') === true)
      return { genre: 'interieur', lieu, id: nom.slice(0, -'.json'.length) };
    if (parts.length === 4 && dossier === 'logements' && nom?.endsWith('.json') === true)
      return { genre: 'logement', lieu, fichier: `donnees/${fichier}` };
  }
  throw new RefusEnregistrement([`${fichier}: fichier hors du plan d'un lieu et des logements`]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** L'acte d'une position du dehors: celui de la zone qui la contient. */
function acteAu(plan: PlanSource, x: number, y: number): number | null {
  for (const zone of Object.values(plan.zones.zones))
    if (dansPolygone(zone.poly, x, y)) return zone.acte;
  return null;
}

/**
 * Pourquoi cette opération sur un objet du dehors ne peut pas s'écrire dans la source, ou `null`.
 * Le pilote le demande dès l'opération, `enregistrer` avant d'écrire. Ne juge ni une pose, ni un
 * intérieur, ni un logement.
 */
export function nonEnregistrable(op: SourceOperation, plan: PlanSource): string | null {
  if (op.op === 'poser' || cibleDe(op.fichier).genre !== 'dehors') return null;
  const { id } = op;
  if (plan.mobilier.meubles.some((m) => m.id === id)) return null;
  if (plan.nature.arbres.some((a) => a.id === id)) {
    if (op.op === 'retirer') return null;
    const refus = refusArbre(op.rotation === 0 ? op : { op: 'tourner' });
    return refus === null ? null : `« ${id} »: ${refus}`;
  }
  if (plan.nature.ressources.some((r) => idJeu(r.id) === id))
    return `« ${id} » est une ressource: l’Atelier ne l’enregistre pas, sa place s’écrit dans dehors/nature.json`;
  return `« ${id} » n'est pas un meuble du plan du dehors, ni un arbre (verrou, porte?): l’Atelier ne l’enregistre pas`;
}

export interface Traduction {
  readonly lieu: string;
  /** Opérations du plan, dans l'ordre. */
  readonly plan: readonly OperationPlan[];
  /** Fichiers de logements modifiés (chemin relatif au paquet) et leur contenu après les opérations. */
  readonly logements: ReadonlyMap<string, Record<string, unknown>>;
  /** Intérieurs touchés, et meubles du dehors touchés. */
  readonly interieurs: readonly string[];
  readonly dehors: readonly string[];
  /** Meubles que le plan avait mis ailleurs que ce que montrait la page: ce qui est remplacé. */
  readonly remplaces: readonly string[];
}

/**
 * Traduit les opérations de la page en opérations du plan et en retouches de logements. Lève
 * `RefusEnregistrement` si l'une d'elles ne peut pas s'écrire dans la source.
 */
export function traduire(
  operations: readonly SourceOperation[],
  plan: PlanSource,
  paquet: string = PAQUET,
): Traduction {
  const fautes: string[] = [];
  const sortie: OperationPlan[] = [];
  const logements = new Map<string, Record<string, unknown>>();
  const interieurs = new Set<string>();
  const dehors = new Set<string>();
  // Le lieu visé, fixé par la première opération (objet: lu et écrit depuis la boucle).
  const vise: { lieu: string | null } = { lieu: null };
  // Les meubles du plan tels que les opérations déjà traduites les laissent (porteurs compris).
  const arbres = plan.nature.arbres.map((a) => ({ ...a, rotation: 0 }));
  const etats = new Map<string, readonly Porte[]>([
    [DEHORS, [...plan.mobilier.meubles, ...arbres]],
    ...Object.entries(plan.interieurs).map(([id, it]) => [id, it.meubles] as const),
  ]);
  const remplaces: string[] = [];
  /** Une place ou un sens que la page ne montrait pas, et que l'opération remplace. */
  const comparerVu = (
    nom: string,
    ou: string,
    op: Extract<SourceOperation, { op: 'deplacer' }>,
    la: Pose,
  ): Pose => {
    const vers = mergeMove(op, la);
    if (vers.replacesPlace)
      remplaces.push(
        `« ${nom} »: ${ou} l’avait mis en (${String(la.x)}, ${String(la.y)}) depuis la copie que tu vois; ta place la remplace`,
      );
    if (vers.replacesTurn)
      remplaces.push(
        `« ${nom} »: ${ou} l’avait tourné (rotation ${String(la.rotation)}) depuis la copie que tu vois; ta rotation la remplace`,
      );
    return { x: vers.x, y: vers.y, rotation: vers.rotation };
  };
  // Ordre des meubles de chaque liste (identifiant et type), pour choisir où insérer une pose.
  const ordres = new Map<string, { id: string; type: string | null }[]>([
    [DEHORS, plan.mobilier.meubles.map((m) => ({ id: m.id, type: m.type }))],
    ...Object.entries(plan.interieurs).map(
      ([id, interieur]) =>
        [id, interieur.meubles.map((m) => ({ id: m.id, type: m.type }))] as const,
    ),
  ]);

  const ARBRES_DU_PLAN = 'dehors/arbres';
  ordres.set(ARBRES_DU_PLAN, [...plan.nature.arbres]);
  const essences = typesDArbres(paquet);

  /**
   * Où insérer une pose: après le dernier meuble du même type (les chaises ensemble), mais jamais
   * en fin de liste: la ligne d'avant garderait sa virgule, et le diff ne montre que la pose.
   */
  const apresPour = (
    ou: string,
    objet: { readonly id: string; readonly type: string },
  ): { apres?: string } => {
    const liste = ordres.get(ou) ?? [];
    let at = liste.findLastIndex((m) => m.type === objet.type);
    if (at < 0 || at === liste.length - 1) at = liste.length - 2;
    const apres = at >= 0 ? liste[at]?.id : undefined;
    if (apres === undefined) liste.push({ id: objet.id, type: objet.type });
    else liste.splice(at + 1, 0, { id: objet.id, type: objet.type });
    ordres.set(ou, liste);
    return apres === undefined ? {} : { apres };
  };

  operations.forEach((op, index) => {
    const titre = `opération ${String(index + 1)} (${op.op} ${op.op === 'poser' ? op.objet.id : op.id})`;
    let cible: Cible;
    try {
      cible = cibleDe(op.fichier);
    } catch (error) {
      fautes.push(
        `${titre}: ${error instanceof RefusEnregistrement ? (error.fautes[0] ?? '') : String(error)}`,
      );
      return;
    }
    if (vise.lieu !== null && cible.lieu !== vise.lieu) {
      fautes.push(`${titre}: un seul lieu par enregistrement (${vise.lieu}, puis ${cible.lieu})`);
      return;
    }
    vise.lieu = cible.lieu;
    if (cible.genre === 'logement') {
      let doc = logements.get(cible.fichier);
      if (doc === undefined) {
        const file = path.join(paquet, cible.fichier);
        const lu: unknown = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
        if (!isRecord(lu)) {
          fautes.push(`${titre}: ${cible.fichier} absent ou illisible`);
          return;
        }
        doc = lu;
        logements.set(cible.fichier, doc);
      }
      const liste = doc.furnished;
      if (op.op === 'poser' || op.liste !== 'furnished' || !Array.isArray(liste)) {
        fautes.push(
          `${titre}: un logement ne reçoit que des déplacements et retraits de ses meubles de départ`,
        );
        return;
      }
      const rang = startRank(liste, op);
      const entree: unknown = liste[rang];
      if (op.prop !== undefined && (rang < 0 || !isRecord(entree))) {
        fautes.push(
          `${titre}: le meuble de départ « ${op.prop} » n’est plus au rang ${String(op.index)} de ${cible.fichier}, ni là où tu l’as vu; recommence sur la page rechargée`,
        );
        return;
      }
      if (!isRecord(entree)) {
        fautes.push(
          `${titre}: aucun meuble de départ au rang ${String(op.index)} de ${cible.fichier}`,
        );
        return;
      }
      if (op.op === 'retirer') liste.splice(rang, 1);
      else {
        if (op.pourquoi !== undefined || op.quand !== undefined) {
          fautes.push(`${titre}: un meuble de départ n'a ni « pourquoi » ni « quand »`);
          return;
        }
        const la = {
          x: Number(entree.x),
          y: Number(entree.y),
          rotation: Number(entree.rotation ?? 0),
        };
        Object.assign(entree, comparerVu(op.prop ?? op.id, 'le logement', op, la));
      }
      return;
    }
    const ou = cible.genre === 'dehors' ? DEHORS : cible.id;
    if (cible.genre === 'interieur' && !Object.hasOwn(plan.interieurs, cible.id)) {
      fautes.push(`${titre}: l'intérieur « ${cible.id} » n'est pas au plan de ${cible.lieu}`);
      return;
    }
    const noter = (id: string): void => {
      if (cible.genre === 'dehors') dehors.add(id);
      else interieurs.add(cible.id);
    };
    const quand = op.op === 'retirer' ? undefined : op.op === 'poser' ? op.objet.quand : op.quand;
    if (quand !== undefined && cible.genre !== 'dehors') {
      fautes.push(
        `${titre}: « quand » (condition nommée de dehors/conditions.json) seulement pour un meuble du dehors`,
      );
      return;
    }
    if (op.op === 'poser') {
      const o = op.objet;
      if (o.pourquoi === undefined || o.pourquoi.trim() === '') {
        fautes.push(`${titre}: le « pourquoi » est obligatoire à la pose (--pourquoi "...")`);
        return;
      }
      if (typeof o.on === 'number') {
        fautes.push(
          `${titre}: une hauteur de pose (sur=${String(o.on)}) ne s'écrit pas au plan; pose sur un meuble`,
        );
        return;
      }
      const commun = {
        id: o.id,
        type: o.type,
        x: o.x,
        y: o.y,
        rotation: o.rotation,
        ...(o.on === undefined ? {} : { on: o.on }),
        pourquoi: o.pourquoi,
        ...(o.group === undefined ? {} : { jeu: { group: o.group } }),
      };
      const arbre = cible.genre === 'dehors' && essences.has(o.type);
      if (arbre) {
        const refus =
          o.on === undefined
            ? refusArbre(o.rotation === 0 ? { op: 'planter', quand } : { op: 'tourner' })
            : 'c’est un arbre: il ne se pose pas sur un meuble';
        if (refus !== null) {
          fautes.push(`${titre}: ${refus}`);
          return;
        }
      }
      if (cible.genre === 'dehors') {
        const acte = acteAu(plan, o.x, o.y);
        if (acte === null) {
          fautes.push(
            `${titre}: (${String(o.x)}, ${String(o.y)}) n'est dans aucune zone du dehors`,
          );
          return;
        }
        if (arbre)
          sortie.push({
            op: 'planter',
            dans: DEHORS,
            arbre: { id: o.id, type: o.type, x: o.x, y: o.y, pourquoi: o.pourquoi },
            ...apresPour(ARBRES_DU_PLAN, o),
          });
        else
          sortie.push({
            op: 'poser',
            dans: ou,
            meuble: { ...commun, acte, ...(quand === undefined ? {} : { quand }) },
            ...apresPour(ou, o),
          });
      } else sortie.push({ op: 'poser', dans: ou, meuble: commun, ...apresPour(ou, o) });
      const pose: Porte = { ...o, on: typeof o.on === 'string' ? o.on : undefined };
      etats.set(ou, [...(etats.get(ou) ?? []), pose]);
      noter(o.id);
      return;
    }
    const meubles = etats.get(ou) ?? [];
    const actuelle = meubles.find((m) => m.id === op.id);
    if (actuelle === undefined) {
      fautes.push(
        cible.genre === 'dehors'
          ? `${titre}: ${nonEnregistrable(op, plan) ?? `« ${op.id} » n'est plus là`}`
          : `${titre}: aucun meuble « ${op.id} » au plan de « ${ou} »`,
      );
      return;
    }
    const refus = arbres.some((a) => a.id === op.id) ? nonEnregistrable(op, plan) : null;
    if (refus !== null) {
      fautes.push(`${titre}: ${refus}`);
      return;
    }
    noter(op.id);
    if (op.op === 'retirer') {
      sortie.push({ op: 'retirer', dans: ou, id: op.id });
      etats.set(
        ou,
        meubles.filter((m) => m.id !== op.id),
      );
      for (const liste of [ordres.get(ou), ordres.get(ARBRES_DU_PLAN)]) {
        const rang = liste?.findIndex((m) => m.id === op.id) ?? -1;
        if (rang >= 0) liste?.splice(rang, 1);
      }
      return;
    }
    const vers = comparerVu(op.id, 'le plan', op, actuelle);
    const bouge = vers.x !== actuelle.x || vers.y !== actuelle.y;
    if (bouge || op.avant === undefined || op.pourquoi !== undefined || quand !== undefined)
      sortie.push({
        op: 'deplacer',
        dans: ou,
        id: op.id,
        x: vers.x,
        y: vers.y,
        ...(op.pourquoi === undefined ? {} : { pourquoi: op.pourquoi }),
        ...(quand === undefined ? {} : { quand }),
      });
    if (vers.rotation !== actuelle.rotation)
      sortie.push({ op: 'tourner', dans: ou, id: op.id, rotation: asQuarterTurn(vers.rotation) });
    // Ce qu'il porte le suit, comme dans la page: l'opération suivante part de là.
    etats.set(ou, bouger(meubles, op.id, vers));
  });
  if (fautes.length > 0) throw new RefusEnregistrement(fautes);
  if (vise.lieu === null) throw new RefusEnregistrement(['aucune opération à enregistrer']);
  return {
    lieu: vise.lieu,
    plan: sortie,
    logements,
    interieurs: [...interieurs],
    dehors: [...dehors],
    remplaces,
  };
}

/** Ce que le contrôle de cohérence regarde: les intérieurs et le dehors touchés, après les opérations. */
function ciblesDuControle(plan: PlanSource, traduction: Traduction): CibleControle[] {
  const cibles: CibleControle[] = [];
  for (const id of traduction.interieurs) {
    const interieur = plan.interieurs[id];
    if (interieur !== undefined) cibles.push({ genre: 'interieur', id, interieur });
  }
  if (traduction.dehors.length > 0)
    cibles.push({ genre: 'dehors', meubles: plan.mobilier.meubles, touches: traduction.dehors });
  return cibles;
}

/**
 * Le contrôle après les opérations, comparé au même contrôle avant elles: un diagnostic qui
 * existait déjà est marqué `ancien`. On ne bloque pas quelqu'un qui range une pièce parce qu'un
 * autre meuble y était déjà mal posé; on bloque ce qu'il vient de casser.
 */
function controleDesChangements(
  controle: ControleCoherence,
  avant: PlanSource,
  apres: PlanSource,
  traduction: Traduction,
  paquet: string,
): DiagnosticControle[] {
  const fiches = chargerFiches(paquet);
  const lieu = traduction.lieu;
  const cle = (d: DiagnosticControle): string => `${d.niveau}|${d.meuble ?? ''}|${d.message}`;
  const connus = new Set(
    lancerControle(controle, ciblesDuControle(avant, traduction), fiches, {
      paquet,
      lieu,
      plan: avant,
      logements: new Map(),
    }).map(cle),
  );
  return lancerControle(controle, ciblesDuControle(apres, traduction), fiches, {
    paquet,
    lieu,
    plan: apres,
    logements: traduction.logements,
  }).map((d) => (connus.has(cle(d)) ? { ...d, ancien: true } : d));
}

/** Texte d'un fichier de données du jeu, dans le style du dépôt (Prettier, sa configuration). */
async function texteJson(paquet: string, fichier: string, data: unknown): Promise<string> {
  const file = path.join(paquet, fichier);
  const options = { ...(await prettier.resolveConfig(file)), parser: 'json' };
  return prettier.format(`${JSON.stringify(data, null, 2)}\n`, options);
}

export interface OptionsEnregistrement {
  readonly paquet?: string;
  /** Raison d'enregistrer malgré une erreur du contrôle de cohérence. */
  readonly malgre?: string;
  readonly controle?: ControleCoherence | null;
  /** Faux: juge seulement (traduction, plan, contrôle), n'écrit rien (`comparer`). */
  readonly ecrire?: boolean;
}

/** Ce qu'il faut savoir sans que rien ne bloque: une place plus récente du plan remplacée. */
interface AvecAvis {
  readonly avis?: readonly string[];
}

export type ResultatEnregistrement = AvecAvis &
  (
    | {
        readonly enregistre: true;
        readonly lieu: string;
        /** Fichiers écrits, relatifs au paquet: source du plan, fichiers fabriqués, logements. */
        readonly source: readonly string[];
        readonly fabriques: readonly string[];
        readonly logements: readonly string[];
        readonly operations: { readonly page: number; readonly plan: number };
        readonly controle: readonly DiagnosticControle[];
        readonly malgre?: string;
        readonly ms: number;
      }
    | {
        readonly enregistre: false;
        /** `controle`: une erreur du contrôle bloque; `source`: la source refuse; `essai`: rien à écrire demandé. */
        readonly raison: 'controle' | 'source' | 'essai';
        readonly fautes: readonly string[];
        readonly controle: readonly DiagnosticControle[];
        readonly ms: number;
      }
  );

/**
 * Enregistre dans la source les opérations en attente de la page. Rend ce qui a été écrit, ou
 * pourquoi rien ne l'a été. Ne lève que sur une panne (fichier illisible, contrôle cassé).
 */
export async function enregistrerOperations(
  operations: readonly SourceOperation[],
  options: OptionsEnregistrement = {},
): Promise<ResultatEnregistrement> {
  const started = performance.now();
  const paquet = options.paquet ?? PAQUET;
  const ms = (): number => Math.round(performance.now() - started);
  const refus = (
    fautes: readonly string[],
    controle: readonly DiagnosticControle[] = [],
  ): ResultatEnregistrement => ({
    enregistre: false,
    raison: 'source',
    fautes,
    controle,
    ms: ms(),
  });
  const premier = operations[0];
  if (premier === undefined) return refus(['aucune opération en attente']);
  if (options.ecrire !== false && chaineChangee(paquet))
    return refus([
      'le code de la fabrication a changé depuis l’ouverture de la session, qui fabriquerait avec l’ancien; lance « pnpm atelier arreter », puis recommence: les opérations en attente de la session sont gardées (celles d’une page ouverte à la main sont à refaire)',
    ]);
  let traduction: Traduction;
  let avant: PlanSource;
  let apres: PlanSource;
  let lu: ReturnType<typeof photographier>;
  try {
    const lieuVise = cibleDe(premier.fichier).lieu;
    lu = photographier([
      dossierPlan(lieuVise, paquet),
      path.join(paquet, 'donnees', 'lieux', lieuVise, 'logements'),
    ]);
    avant = lirePlan(dossierPlan(lieuVise, paquet));
    traduction = traduire(operations, avant, paquet);
    apres = appliquerOperations(avant, traduction.plan, chargerContexte(lieuVise, paquet));
  } catch (error) {
    if (error instanceof RefusEnregistrement || error instanceof ErreurPlan)
      return refus(error.fautes);
    throw error;
  }
  const avis = traduction.remplaces.length > 0 ? { avis: traduction.remplaces } : {};
  let arbres: DiagnosticControle[];
  try {
    arbres = await controleArbres(avant, apres, traduction.dehors, traduction.lieu, paquet);
  } catch (error) {
    if (error instanceof ErreurPlan) return refus(error.fautes);
    throw error;
  }
  const controle = [
    ...(options.controle === undefined || options.controle === null
      ? []
      : controleDesChangements(options.controle, avant, apres, traduction, paquet)),
    ...arbres,
  ];
  const erreurs = controle.filter((d) => d.niveau === 'erreur' && d.ancien !== true);
  const malgre = options.malgre?.trim() ?? '';
  if (erreurs.length > 0 && malgre === '')
    return {
      enregistre: false,
      raison: 'controle',
      fautes: [
        `${String(erreurs.length)} erreur(s) nouvelle(s) du contrôle de cohérence: corrige, ou enregistre avec --malgre "raison"`,
      ],
      controle,
      ...avis,
      ms: ms(),
    };
  if (options.ecrire === false)
    return { enregistre: false, raison: 'essai', fautes: [], controle, ...avis, ms: ms() };

  // Les textes des logements d'abord: une faute de mise en forme n'a encore rien écrit.
  const textes = new Map<string, string>();
  for (const [fichier, doc] of traduction.logements)
    textes.set(fichier, await texteJson(paquet, fichier, doc));
  const logements = [...textes].flatMap(([fichier, texte]) =>
    readFileSync(path.join(paquet, fichier), 'utf8') === texte ? [] : [fichier],
  );
  const autres = new Map(
    logements.map((fichier) => [path.join(paquet, fichier), textes.get(fichier) ?? '']),
  );
  const source: string[] = [];
  let fabriques: string[] = [];
  const dossier = dossierPlan(traduction.lieu, paquet);
  const aEcrire = textesAEcrire(dossier, apres);
  // Juste avant d'écrire: une retouche faite ailleurs pendant la mise en forme serait effacée.
  const retouches = (): string[] => retouchesDepuis(lu, paquet);
  if (aEcrire.size > 0) {
    const sources = signerLesSources(traduction.lieu, paquet, aEcrire);
    let fabrication: Awaited<ReturnType<typeof fabriquer>>;
    try {
      fabrication = await fabriquer(apres, chargerContexte(traduction.lieu, paquet), paquet);
    } catch (error) {
      if (error instanceof ErreurPlan) return refus(error.fautes, controle);
      throw error;
    }
    if (fabrication.rapport.erreurs.length > 0)
      return refus(
        fabrication.rapport.erreurs.map((e) => `fabrication: ${e}`),
        controle,
      );
    const changes = retouches();
    if (changes.length > 0) return refus(changes, controle);
    const planDir = path.relative(paquet, dossier);
    const { changements, entiers } = livrer(traduction.lieu, paquet, fabrication.fichiers, true, {
      sources,
      plan: aEcrire,
      autres,
    });
    for (const chemin of aEcrire.keys())
      source.push(path.join(planDir, chemin).split(path.sep).join('/'));
    const chemins = (liste: typeof changements, racine: string): string[] =>
      liste.flatMap((c) =>
        c.etat === 'inchangé' ? [] : [`${racine}/lieux/${traduction.lieu}/${c.chemin}`],
      );
    fabriques = [...chemins(changements, 'donnees'), ...chemins(entiers, '.atelier')];
  } else {
    const changes = retouches();
    if (changes.length > 0) return refus(changes, controle);
    // Le plan ne change pas: les logements s'écrivent seuls, d'un bloc aussi.
    ecrireTout(autres);
  }
  return {
    enregistre: true,
    lieu: traduction.lieu,
    source,
    fabriques,
    logements,
    operations: { page: operations.length, plan: traduction.plan.length },
    controle,
    ...(malgre === '' ? {} : { malgre }),
    ...avis,
    ms: ms(),
  };
}
