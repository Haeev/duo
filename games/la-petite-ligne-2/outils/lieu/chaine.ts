/**
 * La chaîne d'un lieu, du plan en données aux fichiers que le jeu lit (ADR 0024):
 *   plan (donnees-src/lieux/<lieu>/plan/) -> validation -> plan composé (calculs)
 *   -> carte brute (plan-vers-lieu.ts, ADR 0022) -> carte.json et interieurs/*.json.
 * Déterministe: le même plan donne les mêmes octets. `fabriquer` ne touche à aucun fichier (les
 * tests et l'Atelier s'en servent ainsi); `appliquer` écrit ce qui a changé, ou le dit seulement.
 */
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import * as prettier from 'prettier';
import * as v from 'valibot';
import { installerCrochets } from '../analyse/crochets.ts';
import { stripNotes } from '../notes-de-production.ts';
import { planToMap, type Report } from '../plan-vers-lieu.ts';
import { assembler } from './assembler.ts';
import { ecrireTout, photographier, retouchesDepuis } from './ecriture.ts';
import {
  aSesLots,
  avecEmpreinte,
  direEntiers,
  dossierEntier,
  empreinteDeLaChaine,
  empreinteDesSources,
  lireEntiers,
} from './entiers.ts';
import { composer, textePlanCompose, type PlanCompose } from './composer.ts';
import { appliquerOperations } from './operations.ts';
import { ErreurPlan, idJeu, type PlanSource } from './schema.ts';
import {
  chargerContexte,
  dossierLieu,
  dossierPlan,
  lirePlan,
  PAQUET,
  textesAEcrire,
  type Contexte,
} from './source.ts';
import { formeVille } from './immeubles.ts';
import { validerPlan } from './valider.ts';
import { fautesRues, type ReglesRues } from './rues.ts';
import { fautesCarteVoies, type ReglesVoies } from './voies.ts';

export interface Fabrication {
  /** Texte de chaque fichier fabriqué, par chemin relatif au dossier du lieu (`donnees/lieux/<lieu>/`). */
  readonly fichiers: ReadonlyMap<string, string>;
  /** Proposition pour le champ `fishing` de `lieu.json` (texte de `peche-lieu.json`, documents du plan). */
  readonly peche: string;
  readonly planCompose: PlanCompose;
  readonly rapport: {
    readonly carte: Report;
    readonly deplaces: readonly string[];
    readonly manquants: ReadonlyMap<string, readonly string[]>;
    /** Immeubles dont le gabarit dessine moins de niveaux que le plan n'en déclare. */
    readonly plafonnes: readonly string[];
    /** Fautes qui font échouer la fabrication: verrou contourné, fuite vers une zone fermée, nœud coupé. */
    readonly erreurs: readonly string[];
  };
  /** Durée de chaque étape (ms). */
  readonly durees: Readonly<Record<string, number>>;
}

/** Dossier où Prettier cherche sa configuration: celle du dépôt vaut pour tout fichier du jeu. */
async function optionsPrettier(paquet: string): Promise<prettier.Options> {
  const file = path.join(paquet, 'donnees', 'fabrique.json');
  return { ...(await prettier.resolveConfig(file)), parser: 'json' };
}

type MiseEnForme = (texte: string) => Promise<string>;

export interface OptionsFabrique {
  /**
   * Rend les fichiers sans les passer par Prettier: les mêmes données, sur une ligne. Pour qui les
   * relit aussitôt (essais, simulateurs): la mise en forme prend neuf dixièmes de la fabrication.
   */
  readonly brut?: boolean;
}

async function miseEnForme(paquet: string, brut: boolean): Promise<MiseEnForme> {
  if (brut) return (texte) => Promise.resolve(texte);
  const options = await optionsPrettier(paquet);
  return (texte) => prettier.format(texte, options);
}

/**
 * La foule du lieu (ADR 0026): validée par son schéma et contre la carte fabriquée (nœuds,
 * portes, trottoirs hors des murs et des voies), puis mise en forme. Le jeu la relit au
 * chargement avec les mêmes contrôles.
 */
async function fabriquerFoule(
  source: unknown,
  carte: Readonly<Record<string, unknown>>,
  meubles: Contexte['meubles'],
  enForme: MiseEnForme,
): Promise<{ readonly texte: string | null; readonly erreurs: readonly string[] }> {
  const chemin = 'foule.json';
  // Le code du jeu s'écrit pour Vite (imports sans extension): sous Node, les crochets le lisent.
  if (process.env.VITEST === undefined) installerCrochets();
  const [{ CrowdSchema }, { MapSchema }, { crowdProblems }, { crowdSolids }] = await Promise.all([
    import('../../src/donnees/schemas/foule.ts'),
    import('../../src/donnees/schemas/lieu.ts'),
    import('../../src/donnees/valider-foule.ts'),
    import('../../src/simulation/foule/carte.ts'),
  ]);
  const crowd = v.safeParse(CrowdSchema, source);
  if (!crowd.success)
    return {
      texte: null,
      erreurs: crowd.issues.map(
        (issue) => `${chemin}: ${v.getDotPath(issue) ?? '(racine)'}: ${issue.message}`,
      ),
    };
  const map = v.safeParse(MapSchema, carte);
  // Les meubles solides de la carte (fiches de `commun/meubles`): les files les contournent.
  const erreurs = map.success
    ? crowdProblems(
        chemin,
        map.output,
        crowd.output,
        crowdSolids(map.output, (type) => meubles.get(type)),
      )
    : [`${chemin}: carte fabriquée illisible, foule non contrôlée`];
  return {
    texte: await enForme(`${JSON.stringify(source)}\n`),
    erreurs,
  };
}

const Case = v.object({ x: v.number(), y: v.number(), w: v.number(), h: v.number() });
const CarteDesVoies = v.object({
  width: v.number(),
  terrain: v.object({ legend: v.array(v.string()), runs: v.array(v.number()) }),
  locks: v.optional(
    v.record(
      v.string(),
      v.object({
        rects: v.array(Case),
      }),
    ),
  ),
});

/** La nature de chaque case de la carte, dépliée de ses suites. */
function solsDe(terrain: {
  readonly legend: readonly string[];
  readonly runs: readonly number[];
}): (string | undefined)[] {
  const sols: (string | undefined)[] = [];
  for (let i = 0; i + 1 < terrain.runs.length; i += 2) {
    const sol = terrain.legend[terrain.runs[i] ?? 0];
    for (let k = terrain.runs[i + 1] ?? 0; k > 0; k--) sols.push(sol);
  }
  return sols;
}

const CarteDesRuesSchema = v.object({
  width: v.number(),
  blocked: v.array(Case),
  terrain: v.object({ legend: v.array(v.string()), runs: v.array(v.number()) }),
  graph: v.object({
    nodes: v.record(v.string(), v.object({ x: v.number(), y: v.number() })),
    edges: v.array(v.object({ a: v.string(), b: v.string() })),
  }),
});

/** Trottoirs et passages piétons de la carte: ce qui y est posé laisse passer. */
function ruesDeLaCarte(
  src: PlanSource,
  carte: unknown,
  meubles: Contexte['meubles'],
  regles: ReglesRues,
): string[] {
  const { width, blocked, terrain, graph } = v.parse(CarteDesRuesSchema, carte);
  const pleines = new Set<number>();
  for (const r of blocked)
    for (let y = Math.floor(r.y); y < r.y + r.h; y++)
      for (let x = Math.floor(r.x); x < r.x + r.w; x++) pleines.add(y * width + x);
  const aretes = graph.edges.flatMap((e): [number, number, number, number][] => {
    const [a, b] = [graph.nodes[e.a], graph.nodes[e.b]];
    return a === undefined || b === undefined ? [] : [[a.x, a.y, b.x, b.y]];
  });
  return fautesRues(
    src.lieu.id,
    src,
    meubles,
    {
      largeur: width,
      sols: solsDe(terrain),
      plein: (x, y) => pleines.has(y * width + x),
      aretes,
    },
    regles,
  );
}

/** Les clôtures de lisière et les verrous de la carte, contrôlés contre l'emprise des voies. */
function voiesDeLaCarte(src: PlanSource, carte: unknown, regles: ReglesVoies): string[] {
  const { width, terrain, locks } = v.parse(CarteDesVoies, carte);
  const sols = solsDe(terrain);
  const verrous = new Map(Object.entries(locks ?? {}).map(([id, lock]) => [id, lock.rects]));
  return fautesCarteVoies(src, { largeur: width, sols, verrous }, regles);
}

/** Fabrique en mémoire les fichiers du lieu à partir de son plan. Lève `ErreurPlan` si le plan est fautif. */
export async function fabriquer(
  src: PlanSource,
  ctx: Contexte,
  paquet: string = PAQUET,
  { brut = false }: OptionsFabrique = {},
): Promise<Fabrication> {
  const durees: Record<string, number> = {};
  let t = performance.now();
  const etape = (nom: string): void => {
    const now = performance.now();
    durees[nom] = Math.round(now - t);
    t = now;
  };
  validerPlan(src, ctx);
  etape('valider');
  const planCompose = composer(src, ctx);
  etape('composer');
  const { map, report } = planToMap(planCompose, {
    place: idJeu(src.lieu.id),
    annex: src.lieu.annexe,
  });
  etape('carte brute');
  const assemblage = assembler(planCompose, src, map, ctx);
  etape('assembler');

  const enForme = await miseEnForme(paquet, brut);
  const fichiers = new Map<string, string>();
  const [plan, carte, ...pieces] = await Promise.all([
    enForme(textePlanCompose(planCompose)),
    enForme(`${JSON.stringify(assemblage.carte)}\n`),
    ...[...assemblage.interieurs.values()].map((room) =>
      // Indentée avant Prettier: il garde éclaté un objet qui l'était, d'où des pièces lisibles ligne à ligne.
      enForme(`${JSON.stringify(room, null, 1)}\n`),
    ),
  ]);
  fichiers.set('plan.json', plan);
  fichiers.set('carte.json', carte);
  const foule =
    ctx.foule === undefined
      ? null
      : await fabriquerFoule(ctx.foule, assemblage.carte, ctx.meubles, enForme);
  if (foule !== null && foule.texte !== null) fichiers.set('foule.json', foule.texte);
  [...assemblage.interieurs.keys()].forEach((id, i) =>
    fichiers.set(`interieurs/${id}.json`, pieces[i] ?? ''),
  );
  etape('mettre en forme');

  const erreurs = [
    ...assemblage.erreurs,
    ...(ctx.voies === undefined ? [] : voiesDeLaCarte(src, assemblage.carte, ctx.voies)),
    ...(ctx.rues === undefined ? [] : ruesDeLaCarte(src, assemblage.carte, ctx.meubles, ctx.rues)),
    ...(foule?.erreurs ?? []),
    ...Object.entries(report.leaks).map(
      ([zone, cases]) =>
        `fuite: ${cases} cases de la zone ${zone} s'atteignent depuis le quai, verrous fermés`,
    ),
    ...report.unreachableNodes.map((id) => `nœud ${id} coupé du quai, verrous ouverts`),
    ...report.badPassages,
    ...report.blockedNodes.map((id) => `nœud ${id} posé sur une case pleine`),
    ...report.blockedEdges.map((trajet) => `arête ${trajet}: elle ne se marche pas`),
    ...report.firstActCut.map((id) => `nœud ${id} du premier acte coupé du quai, verrous fermés`),
  ];
  const peche = `${JSON.stringify(
    {
      note: 'proposition du level design pour le champ `fishing` de lieu.json (poissons et poids à équilibrer par le game designer)',
      fishing: assemblage.peche,
    },
    null,
    1,
  )}\n`;
  return {
    fichiers,
    peche,
    planCompose,
    rapport: {
      carte: report,
      deplaces: assemblage.deplaces,
      manquants: assemblage.manquants,
      plafonnes: src.batiments.batiments.flatMap((b) => {
        const plafond = formeVille(b.gabarit)?.plafond ?? null;
        return plafond === null ? [] : [`${b.id}: ${plafond}`];
      }),
      erreurs,
    },
    durees,
  };
}

export type Etat = 'inchangé' | 'modifié' | 'créé' | 'supprimé';
export interface Changement {
  /** Chemin relatif au dossier du lieu. */
  readonly chemin: string;
  readonly etat: Etat;
}

/** Ce qui change entre des fichiers fabriqués et un dossier, et ce qu'il faut écrire et retirer pour l'y mettre. */
interface Comparaison {
  readonly changements: readonly Changement[];
  /** Textes à écrire, par chemin complet. */
  readonly textes: ReadonlyMap<string, string>;
  /** Intérieurs qui ne sont plus au plan, en chemins complets. */
  readonly retraits: readonly string[];
}

/** Compare les fichiers fabriqués à ceux d'un dossier. Un fichier intact ne se réécrit pas. */
function comparer(dossier: string, fichiers: ReadonlyMap<string, string>): Comparaison {
  const changements: Changement[] = [];
  const textes = new Map<string, string>();
  const retraits: string[] = [];
  for (const [chemin, texte] of fichiers) {
    const file = path.join(dossier, chemin);
    const avant = existsSync(file) ? readFileSync(file, 'utf8') : null;
    const etat: Etat = avant === null ? 'créé' : avant === texte ? 'inchangé' : 'modifié';
    changements.push({ chemin, etat });
    if (etat !== 'inchangé') textes.set(file, texte);
  }
  const interieurs = path.join(dossier, 'interieurs');
  if (existsSync(interieurs))
    for (const name of readdirSync(interieurs).sort()) {
      const chemin = `interieurs/${name}`;
      if (!name.endsWith('.json') || fichiers.has(chemin)) continue;
      changements.push({ chemin, etat: 'supprimé' });
      retraits.push(path.join(interieurs, name));
    }
  return { changements, textes, retraits };
}

/** Ce que le jeu ne lit qu'en partie: le plan (la carte du carnet), la carte et les pièces (sans « pourquoi »). */
const ALLEGES = /^(plan|carte|interieurs\/[^/]+)\.json$/;

export interface Livraison {
  readonly changements: readonly Changement[];
  /** Copie entière du studio (`entiers.ts`): ce qui change dans `dossierEntier`; vide sans lots. */
  readonly entiers: readonly Changement[];
  /** Copie absente: ce qu'il faut lancer (un clone neuf n'en a pas, ce n'est pas une faute). */
  readonly avis: string | null;
}

/** Code de la chaîne par paquet, tel que ce processus l'a chargé: c'est lui qui fabrique. */
const chargees = new Map([[PAQUET, empreinteDeLaChaine(PAQUET)]]);

/**
 * Empreinte des sources pour signer une fabrication de CE processus. Le code peut changer sur le
 * disque pendant qu'une session de l'Atelier reste ouverte: sa copie est alors dite périmée, et non
 * signée d'un code qui ne l'a pas fabriquée.
 */
export function signerLesSources(
  lieu: string,
  paquet: string,
  aVenir: ReadonlyMap<string, string> = new Map(),
): string {
  const chargee = chargees.get(paquet) ?? empreinteDeLaChaine(paquet);
  chargees.set(paquet, chargee);
  return empreinteDesSources(lieu, paquet, aVenir, chargee);
}

/** Le code de la fabrication a-t-il changé sur le disque depuis que ce processus l'a chargé ? */
export function chaineChangee(paquet: string): boolean {
  const chargee = chargees.get(paquet);
  return chargee !== undefined && chargee !== empreinteDeLaChaine(paquet);
}

export interface AvecLaLivraison {
  /** Empreinte des sources, prise avant de fabriquer (absente: celle du disque, maintenant). */
  readonly sources?: string;
  /** Textes du plan à écrire du même geste, par chemin relatif au plan. */
  readonly plan?: ReadonlyMap<string, string>;
  /** Autres textes du même enregistrement (logements), par chemin complet. */
  readonly autres?: ReadonlyMap<string, string>;
}

/**
 * Livre les fichiers fabriqués dans le dossier du lieu, d'un bloc avec le plan s'il change
 * (`ecriture.ts`). Un lieu à lots n'y reçoit de son plan, de sa carte et de ses pièces que ce que le
 * jeu lit (la règle de la fabrication, `notes-de-production.ts`), sur une ligne; les textes entiers
 * vont à côté, pour le studio. Sans `ecrire`, les deux dossiers sont comparés: un « pourquoi »
 * réécrit ne change que le second.
 */
export function livrer(
  lieu: string,
  paquet: string,
  fichiers: ReadonlyMap<string, string>,
  ecrire: boolean,
  { sources, plan = new Map(), autres = new Map() }: AvecLaLivraison = {},
): Livraison {
  const studio = dossierEntier(lieu, paquet);
  const lots = aSesLots(lieu, paquet);
  const livres = new Map(fichiers);
  const textes = new Map<string, string>();
  if (lots)
    for (const [chemin, texte] of fichiers) {
      if (!ALLEGES.test(chemin)) continue;
      textes.set(chemin, texte);
      const lu = stripNotes(`/donnees/lieux/${lieu}/${chemin}`, texte);
      livres.set(chemin, `${JSON.stringify(lu)}\n`);
    }
  const livre = comparer(dossierLieu(lieu, paquet), livres);
  const absente = lots && !ecrire && lireEntiers(lieu, paquet).etat === 'absente';
  const entiers =
    !lots || absente
      ? null
      : comparer(studio, avecEmpreinte(sources ?? signerLesSources(lieu, paquet, plan), textes));
  if (ecrire) {
    const dossier = dossierPlan(lieu, paquet);
    // L'empreinte est le dernier texte: coupée avant elle, l'écriture se voit.
    ecrireTout(
      new Map([
        ...[...plan].map(([chemin, texte]): [string, string] => [
          path.join(dossier, chemin),
          texte,
        ]),
        ...autres,
        ...livre.textes,
        ...(entiers?.textes ?? []),
      ]),
      [...livre.retraits, ...(entiers?.retraits ?? [])],
    );
    // Un lieu qui n'a plus de lots: sa copie d'avant ne doit plus rien masquer.
    if (!lots) rmSync(studio, { recursive: true, force: true });
  }
  return {
    changements: livre.changements,
    entiers: entiers?.changements ?? [],
    avis: absente ? direEntiers(lieu, 'absente') : null,
  };
}

export interface OptionsLieu {
  /** Vrai: rien n'est écrit, les changements sont seulement relevés (`--verifier`). */
  readonly verifier?: boolean;
  /** Paquet du jeu (par défaut: celui de cet outil). */
  readonly paquet?: string;
}

export interface ResultatLieu extends Livraison {
  readonly fabrication: Fabrication;
  /** Durée totale, lecture et écriture comprises (ms). */
  readonly ms: number;
}

/**
 * Refabrique un lieu depuis son dossier de plan. C'est la fonction que l'Atelier appelle après
 * un enregistrement, et celle de `pnpm lieu <id>` (qui lance en plus les contrôles du lieu).
 * Si le plan est fautif ou si la carte a une erreur, rien n'est écrit.
 */
export async function fabriquerLieu(
  lieu: string,
  options: OptionsLieu = {},
): Promise<ResultatLieu> {
  const started = performance.now();
  const paquet = options.paquet ?? PAQUET;
  const sources = signerLesSources(lieu, paquet);
  const src = lirePlan(dossierPlan(lieu, paquet));
  const fabrication = await fabriquer(src, chargerContexte(lieu, paquet), paquet);
  const ecrire = options.verifier !== true && fabrication.rapport.erreurs.length === 0;
  const livraison = livrer(lieu, paquet, fabrication.fichiers, ecrire, { sources });
  return { fabrication, ...livraison, ms: Math.round(performance.now() - started) };
}

export interface ResultatEnregistrement extends ResultatLieu {
  /** Fichiers du plan réécrits, par chemin relatif au dossier du plan. */
  readonly source: readonly string[];
}

/**
 * Applique des opérations de l'éditeur (`operations.ts`) au plan d'un lieu, l'enregistre et
 * refabrique le lieu. Tout ou rien: si une opération est refusée, si le plan obtenu est fautif ou
 * si la carte a une erreur, ni le plan ni les fichiers du jeu ne sont touchés.
 */
export async function enregistrer(
  lieu: string,
  operations: unknown,
  options: OptionsLieu = {},
): Promise<ResultatEnregistrement> {
  const started = performance.now();
  const paquet = options.paquet ?? PAQUET;
  const dossier = dossierPlan(lieu, paquet);
  const ctx = chargerContexte(lieu, paquet);
  const lu = photographier([dossier]);
  const plan = appliquerOperations(lirePlan(dossier), operations, ctx);
  const textes = textesAEcrire(dossier, plan);
  const sources = signerLesSources(lieu, paquet, textes);
  const fabrication = await fabriquer(plan, ctx, paquet);
  const ecrire = options.verifier !== true && fabrication.rapport.erreurs.length === 0;
  const retouches = ecrire ? retouchesDepuis(lu, paquet) : [];
  if (retouches.length > 0) throw new ErreurPlan(retouches);
  const livraison = livrer(lieu, paquet, fabrication.fichiers, ecrire, { sources, plan: textes });
  const source = ecrire ? [...textes.keys()] : [];
  return { fabrication, ...livraison, source, ms: Math.round(performance.now() - started) };
}
