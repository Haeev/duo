/**
 * Le contrôle de cohérence d'un intérieur ou d'une zone du dehors (outil C1 de l'Atelier): un
 * meuble « valide » parce qu'il ne chevauche rien peut encore être posé n'importe comment. Chaque
 * fiche dit comment elle se pose (`placement`, résolu par `pose.ts`), chaque pièce dit sa fonction
 * (`fonctions` de l'intérieur), et ce module rend des diagnostics: règle, gravité, sujet, message
 * court, et quand elle se calcule la pose correcte la plus proche (avec les opérations de
 * l'éditeur qui y mènent). Chaque règle se règle ou se coupe dans `donnees-src/pose/regles.json`;
 * un diagnostic s'accepte dans le plan, avec sa raison (`exceptions` de l'intérieur).
 *
 * Module pur: ni fichier ni horloge. Il sert sous Node (`pnpm coherence`) et dans la page de
 * l'Atelier. Aucun meuble n'est nommé ici: tout vient des fiches et des données de règles.
 *
 * Repère: 1 m, x vers l'est, y vers le sud. Quart de tour: 0 façade au sud, 1 à l'est, 2 au nord,
 * 3 à l'ouest. Un meuble de présence conditionnelle est tenu pour présent (le pire cas), sauf
 * face à un autre meuble dont la condition diffère: ils peuvent ne jamais se croiser.
 */
import type { PlacementSide } from '../../src/donnees/schemas/placement.ts';
import {
  resoudrePose,
  type DonneesPose,
  type FichePose,
  type Gravite,
  type PoseResolue,
  type Regle,
} from './pose.ts';
import type { ExceptionCoherence, Interieur, PlanSource } from './schema.ts';

type Quart = 0 | 1 | 2 | 3;

export interface Boite {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Côté d'une pièce, et place le long de ce mur depuis son coin nord ou ouest (m). */
export interface Fenetre {
  readonly cote: 'nord' | 'est' | 'sud' | 'ouest';
  readonly de: number;
  readonly a: number;
}

/** Une pièce où le joueur pose ses meubles: son sol (repère de l'intérieur) et ce qu'elle débloque. */
export interface ZoneJoueur {
  readonly id: string;
  readonly nom: string;
  /** x, y, largeur, hauteur. */
  readonly rect: readonly [number, number, number, number];
  /** Fonctions débloquées (clés de `place_libre.gabarits` de `regles.json`). */
  readonly fonctions: readonly string[];
}

/** Un meuble à contrôler qui ne vient pas du plan (posé d'office chez le joueur). */
export interface MeublePose {
  readonly id: string;
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: Quart;
}

/** Ce que le plan ne dit pas et que l'appelant fournit. */
export interface Complements {
  /** Fenêtres de la pièce; absentes: celles que l'intérieur déclare (`jeu.windows`). */
  readonly fenetres?: readonly Fenetre[];
  readonly zonesJoueur?: readonly ZoneJoueur[];
  /** Meubles des joueurs déjà posés à l'arrivée (`furnished` d'un logement). */
  readonly posesJoueur?: readonly MeublePose[];
}

/** Une opération de l'éditeur (`operations.ts`) qui applique une proposition. */
export type OperationProposee =
  | {
      readonly op: 'deplacer';
      readonly dans: string;
      readonly id: string;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly op: 'tourner';
      readonly dans: string;
      readonly id: string;
      readonly rotation: Quart;
    };

export interface Proposition {
  /** Le meuble à déplacer: le sujet du diagnostic, ou celui qui le gêne. */
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: Quart;
  /** À envoyer à `enregistrer`; vide pour un meuble qui n'est pas au plan. */
  readonly operations: readonly OperationProposee[];
}

export interface Diagnostic {
  readonly regle: Regle;
  readonly gravite: Gravite;
  /** Ce que le diagnostic vise d'abord: un meuble, un point, une pièce, `porte`, `escalier:<vers>`. */
  readonly sujet: string;
  /** Tous les meubles en cause, le sujet d'abord. */
  readonly ids: readonly string[];
  /** Nom de la pièce, s'il y en a une. */
  readonly piece: string | null;
  readonly message: string;
  readonly proposition?: Proposition;
  /** Raison écrite au plan: le diagnostic est accepté. */
  readonly accepte?: string;
}

/** Occupation d'une pièce ou d'une zone du joueur, en cases de 1 m. */
export interface Mesure {
  readonly nom: string;
  readonly fonctions: readonly string[];
  readonly cases: number;
  /** Cases sans cloison ni meuble au sol, hors seuils et dégagements des portes. */
  readonly libres: number;
}

export interface Rapport {
  readonly id: string;
  readonly nom: string;
  /** Les diagnostics à traiter: erreurs d'abord, puis alertes, dans l'ordre des règles. */
  readonly diagnostics: readonly Diagnostic[];
  /** Les diagnostics acceptés au plan, avec leur raison. */
  readonly acceptes: readonly Diagnostic[];
  readonly pieces: readonly Mesure[];
  readonly zonesJoueur: readonly Mesure[];
}

// ---- Géométrie

const EPS = 1e-6;

/** Pas d'un quart de tour: 0 sud, 1 est, 2 nord, 3 ouest. */
const AVANT: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
const COTES_MONDE = ['sud', 'est', 'nord', 'ouest'] as const;
const NOM_COTE: Readonly<Record<PlacementSide, string>> = {
  front: 'devant',
  back: 'derrière',
  left: 'à gauche',
  right: 'à droite',
};
const COTES: readonly PlacementSide[] = ['front', 'back', 'left', 'right'];
/** Recouvrement le long d'un côté à partir duquel deux meubles sont en vis-à-vis (m). */
const VIS_A_VIS = 0.2;

function quart(n: number): Quart {
  return (((Math.round(n) % 4) + 4) % 4) as Quart;
}

/** Direction du monde d'un côté du meuble: la droite est celle de qui s'y assoit, tourné vers la façade. */
function direction(rotation: Quart, cote: PlacementSide): Quart {
  const tour = cote === 'front' ? 0 : cote === 'left' ? 1 : cote === 'back' ? 2 : 3;
  return quart(rotation + tour);
}

export function boite(x: number, y: number, w: number, h: number, rotation: Quart): Boite {
  const tourne = rotation === 1 || rotation === 3;
  const lw = tourne ? h : w;
  const lh = tourne ? w : h;
  return { x0: x - lw / 2, y0: y - lh / 2, x1: x + lw / 2, y1: y + lh / 2 };
}

/** Un rectangle du plan; une cloison peut porter un cinquième terme (`"massif"`), sans effet ici. */
function rectBoite([x, y, w, h]: readonly [number, number, number, number, ...unknown[]]): Boite {
  return { x0: x, y0: y, x1: x + w, y1: y + h };
}

export function aire(a: Boite, b: Boite): number {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w > EPS && h > EPS ? w * h : 0;
}

export function chevauche(a: Boite, b: Boite): boolean {
  return aire(a, b) > 0;
}

function contient(dehors: Boite, dedans: Boite): boolean {
  return (
    dedans.x0 >= dehors.x0 - EPS &&
    dedans.y0 >= dehors.y0 - EPS &&
    dedans.x1 <= dehors.x1 + EPS &&
    dedans.y1 <= dehors.y1 + EPS
  );
}

function pointDans(b: Boite, x: number, y: number): boolean {
  return x >= b.x0 - EPS && x <= b.x1 + EPS && y >= b.y0 - EPS && y <= b.y1 + EPS;
}

/** Bande de profondeur `d` le long d'un côté de la boîte, dehors. */
export function bande(b: Boite, dir: Quart, d: number): Boite {
  switch (dir) {
    case 0:
      return { x0: b.x0, y0: b.y1, x1: b.x1, y1: b.y1 + d };
    case 1:
      return { x0: b.x1, y0: b.y0, x1: b.x1 + d, y1: b.y1 };
    case 2:
      return { x0: b.x0, y0: b.y0 - d, x1: b.x1, y1: b.y0 };
    case 3:
      return { x0: b.x0 - d, y0: b.y0, x1: b.x0, y1: b.y1 };
  }
}

/** Écart bord à bord entre deux boîtes (0 si elles se touchent ou se chevauchent). */
function ecart(a: Boite, b: Boite): number {
  const dx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1);
  const dy = Math.max(0, a.y0 - b.y1, b.y0 - a.y1);
  return Math.max(dx, dy);
}

function fr(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

function arrondi(n: number): number {
  return Math.round(n * 1000) / 1000;
}

// ---- L'espace contrôlé

/** `plafond`: pendu au plafond (appui `ceiling`); son emprise au sol est celle de son encombrement. */
type Couche = 'sol' | 'tapis' | 'mur' | 'surface' | 'plafond';

interface PieceEspace {
  readonly nom: string;
  readonly boite: Boite;
  /** `null`: la pièce ne déclare pas sa fonction. */
  readonly fonctions: readonly string[] | null;
}

interface Porte {
  readonly id: string;
  readonly dit: string;
  readonly x: number;
  readonly y: number;
  readonly regard: Quart;
  /** Largeur du passage (m), en travers du regard; absente: une case. */
  readonly largeur?: number;
}

interface Element {
  readonly id: string;
  readonly type: string | null;
  readonly x: number;
  readonly y: number;
  readonly rotation: Quart;
  readonly on: string | null;
  /** Clé de sa condition de présence; `null`: toujours là. */
  readonly condition: string | null;
  readonly origine: 'plan' | 'joueur';
  readonly fiche: FichePose;
  readonly pose: PoseResolue;
  readonly couche: Couche;
  readonly boite: Boite;
  /** Il bloque la marche. */
  readonly plein: boolean;
  readonly regarde: readonly [number, number] | null;
}

interface SansFiche {
  readonly id: string;
  readonly modele: string;
  readonly x: number;
  readonly y: number;
}

interface Espace {
  readonly id: string;
  readonly nom: string;
  /** `dans` des opérations de l'éditeur. */
  readonly dans: string;
  readonly largeur: number;
  readonly hauteur: number;
  /** Entouré de murs (un intérieur); sinon une zone du dehors, sans marche ni appui au mur. */
  readonly clos: boolean;
  /** Hauteur sous plafond (m); `null`: pas de plafond (le dehors) ou hauteurs inconnues. */
  readonly plafond: number | null;
  readonly cloisons: readonly Boite[];
  readonly pieces: readonly PieceEspace[];
  readonly portes: readonly Porte[];
  /** Ouvertures des cloisons entre deux pièces: on y passe, on n'y pose rien. */
  readonly passages: readonly Boite[];
  readonly points: readonly {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly role: string;
  }[];
  readonly fenetres: readonly Fenetre[];
  readonly elements: readonly Element[];
  readonly sansFiche: readonly SansFiche[];
  readonly zones: readonly ZoneJoueur[];
  readonly exceptions: readonly ExceptionCoherence[];
}

function coucheDe(pose: PoseResolue, on: string | null): Couche {
  if (on !== null) return 'surface';
  if (pose.appui === 'wall') return 'mur';
  if (pose.appui === 'rug') return 'tapis';
  if (pose.appui === 'ceiling') return 'plafond';
  return 'sol';
}

function boiteElement(
  fiche: FichePose,
  pose: PoseResolue,
  couche: Couche,
  at: { readonly x: number; readonly y: number; readonly rotation: Quart },
): Boite {
  if (couche === 'surface' || couche === 'plafond')
    return boite(at.x, at.y, pose.encombrement, pose.profondeur, at.rotation);
  return boite(at.x, at.y, fiche.w, fiche.h, at.rotation);
}

interface Brut {
  readonly id: string;
  readonly type: string | null;
  readonly modele?: string | undefined;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly on?: string | undefined;
  readonly condition: string | null;
  readonly origine: 'plan' | 'joueur';
  readonly regarde?: readonly [number, number] | undefined;
}

function elements(
  bruts: readonly Brut[],
  donnees: DonneesPose,
): { elements: Element[]; sansFiche: SansFiche[] } {
  const out: Element[] = [];
  const sansFiche: SansFiche[] = [];
  const poses = new Map<string, PoseResolue>();
  for (const m of bruts) {
    const fiche = m.type === null ? undefined : donnees.fiches.get(m.type);
    if (fiche === undefined) {
      sansFiche.push({ id: m.id, modele: m.modele ?? String(m.type), x: m.x, y: m.y });
      continue;
    }
    let pose = poses.get(fiche.id);
    if (pose === undefined) {
      pose = resoudrePose(fiche, donnees.familles);
      poses.set(fiche.id, pose);
    }
    const rotation = quart(m.rotation);
    const on = m.on ?? null;
    const couche = coucheDe(pose, on);
    out.push({
      id: m.id,
      type: fiche.id,
      x: m.x,
      y: m.y,
      rotation,
      on,
      condition: m.condition,
      origine: m.origine,
      fiche,
      pose,
      couche,
      boite: boiteElement(fiche, pose, couche, { x: m.x, y: m.y, rotation }),
      plein: fiche.solid && couche === 'sol',
      regarde: m.regarde ?? null,
    });
  }
  return { elements: out, sansFiche };
}

function cleCondition(...conditions: readonly unknown[]): string | null {
  const dites = conditions.filter((c) => c !== undefined && c !== null);
  return dites.length === 0 ? null : JSON.stringify(dites);
}

function fenetresDeclarees(it: Interieur, largeur: number): Fenetre[] {
  const windows = it.jeu?.windows;
  if (!Array.isArray(windows)) return [];
  const out: Fenetre[] = [];
  for (const w of windows as readonly unknown[]) {
    if (typeof w !== 'object' || w === null) continue;
    const { side, at, width } = w as { side?: unknown; at?: unknown; width?: unknown };
    if (typeof at !== 'number') continue;
    if (side !== 'nord' && side !== 'est' && side !== 'sud' && side !== 'ouest') continue;
    const demi = (typeof width === 'number' ? width : largeur) / 2;
    out.push({ cote: side, de: at - demi, a: at + demi });
  }
  return out;
}

/**
 * Les ouvertures des cloisons: dans la ligne d'une cloison, une suite de cases libres d'au plus
 * `max` cases, fermée à ses deux bouts (cloison ou mur) et ouverte des deux côtés.
 */
function passagesDe(
  largeur: number,
  hauteur: number,
  cloisons: readonly Boite[],
  max: number,
): Boite[] {
  const plein = (x: number, y: number): boolean =>
    cloisons.some((c) => x >= c.x0 && x < c.x1 && y >= c.y0 && y < c.y1);
  const dedans = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < largeur && y < hauteur;
  const libre = (x: number, y: number): boolean => dedans(x, y) && !plein(x, y);
  /** Longueur de la cloison qui passe par la case, le long de l'axe (dx, dy). */
  const longueur = (x: number, y: number, dx: number, dy: number): number => {
    let n = 1;
    for (let i = 1; plein(x + i * dx, y + i * dy) && dedans(x + i * dx, y + i * dy); i++) n += 1;
    for (let i = 1; plein(x - i * dx, y - i * dy) && dedans(x - i * dx, y - i * dy); i++) n += 1;
    return n;
  };
  /** La case est le bout d'une cloison qui court le long de l'axe (dx, dy). */
  const bout = (x: number, y: number, dx: number, dy: number): boolean =>
    dedans(x, y) && plein(x, y) && longueur(x, y, dx, dy) >= longueur(x, y, dy, dx);
  const out: Boite[] = [];
  const suivre = (dx: number, dy: number): void => {
    const lignes = dx === 1 ? hauteur : largeur;
    const cases = dx === 1 ? largeur : hauteur;
    for (let l = 0; l < lignes; l++) {
      let debut = -1;
      for (let i = 0; i <= cases; i++) {
        const x = dx === 1 ? i : l;
        const y = dx === 1 ? l : i;
        if (i < cases && !plein(x, y)) {
          if (debut < 0) debut = i;
          continue;
        }
        if (debut < 0) continue;
        const n = i - debut;
        const ax = dx === 1 ? debut : l;
        const ay = dx === 1 ? l : debut;
        const ferme = bout(ax - dx, ay - dy, dx, dy) || bout(x, y, dx, dy);
        let ouvert = true;
        for (let j = 0; j < n; j++)
          ouvert &&=
            libre(ax + j * dx - dy, ay + j * dy - dx) && libre(ax + j * dx + dy, ay + j * dy + dx);
        if (ferme && ouvert && n <= max)
          out.push({ x0: ax, y0: ay, x1: ax + (dx === 1 ? n : 1), y1: ay + (dy === 1 ? n : 1) });
        debut = -1;
      }
    }
  };
  suivre(1, 0);
  suivre(0, 1);
  return out;
}

/** La hauteur sous plafond d'un intérieur: celle du style qu'il nomme (`jeu.style`), comme au rendu. */
function plafondDe(it: Interieur, donnees: DonneesPose): number | null {
  const h = donnees.hauteurs;
  if (h === undefined) return null;
  const style = it.jeu?.style;
  const nom =
    typeof style === 'string' && Object.hasOwn(h.plafonds, style) ? style : h.styleParDefaut;
  return h.plafonds[nom] ?? null;
}

function espaceInterieur(it: Interieur, donnees: DonneesPose, c: Complements): Espace {
  const bruts: Brut[] = [
    ...it.meubles.map((m): Brut => ({
      id: m.id,
      type: m.type,
      modele: m.modele,
      x: m.x,
      y: m.y,
      rotation: m.rotation,
      on: m.on,
      condition: cleCondition(m.when, m.jeu?.when),
      origine: 'plan',
    })),
    ...(c.posesJoueur ?? []).map((m): Brut => ({
      ...m,
      condition: null,
      origine: 'joueur' as const,
    })),
  ];
  const portes: Porte[] = [];
  if (it.porte !== null)
    portes.push({
      id: 'porte',
      dit: 'la porte',
      x: it.porte.x,
      y: it.porte.y,
      regard: it.porte.regard,
    });
  for (const e of it.escaliers)
    portes.push({
      id: `escalier:${e.vers}`,
      dit: `l'escalier vers « ${e.vers} »`,
      x: e.x,
      y: e.y,
      regard: e.regard,
    });
  for (const p of it.passages ?? [])
    portes.push({
      id: `passage:${p.id}`,
      dit: `l'ouverture « ${p.id} »`,
      x: p.x,
      y: p.y,
      regard: p.regard,
      ...(p.largeur === undefined ? {} : { largeur: p.largeur }),
    });
  return {
    id: it.id,
    nom: it.nom,
    dans: it.id,
    largeur: it.largeur,
    hauteur: it.hauteur,
    clos: true,
    plafond: plafondDe(it, donnees),
    cloisons: it.cloisons.map(rectBoite),
    pieces: it.pieces.map(([nom, rect]) => ({
      nom,
      boite: rectBoite(rect),
      fonctions:
        it.fonctions !== undefined && Object.hasOwn(it.fonctions, nom)
          ? (it.fonctions[nom] ?? null)
          : null,
    })),
    portes,
    passages: passagesDe(
      it.largeur,
      it.hauteur,
      it.cloisons.map(rectBoite),
      donnees.regles.portes.passage,
    ),
    points: it.points,
    fenetres: c.fenetres ?? fenetresDeclarees(it, donnees.regles.fenetres.largeur),
    ...elements(bruts, donnees),
    zones: c.zonesJoueur ?? [],
    exceptions: it.exceptions ?? [],
  };
}

// ---- La marche: grille fine, marcheur de la largeur d'un passage

interface Marche {
  /** Colonnes et rangées de la grille fine. */
  readonly n: number;
  readonly m: number;
  readonly pas: number;
  /** Côté du marcheur, en cases fines. */
  readonly k: number;
  /** Composante de chaque position du marcheur (coin nord-ouest), -1: il n'y tient pas. */
  readonly comp: Int32Array;
}

function grillePleine(esp: Espace, pas: number, pleins: readonly Boite[]): Uint8Array {
  const n = Math.round(esp.largeur / pas);
  const m = Math.round(esp.hauteur / pas);
  const plein = new Uint8Array(n * m);
  const remplir = (b: Boite): void => {
    const i0 = Math.max(0, Math.floor(b.x0 / pas + 0.5 - EPS));
    const i1 = Math.min(n, Math.ceil(b.x1 / pas - 0.5 + EPS));
    const j0 = Math.max(0, Math.floor(b.y0 / pas + 0.5 - EPS));
    const j1 = Math.min(m, Math.ceil(b.y1 / pas - 0.5 + EPS));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) plein[j * n + i] = 1;
  };
  for (const c of esp.cloisons) remplir(c);
  for (const b of pleins) remplir(b);
  return plein;
}

function marcher(esp: Espace, pas: number, k: number, pleins: readonly Boite[]): Marche {
  const n = Math.round(esp.largeur / pas);
  const m = Math.round(esp.hauteur / pas);
  const plein = grillePleine(esp, pas, pleins);
  // Somme cumulée: le marcheur tient là où son carré ne couvre aucune case pleine.
  const somme = new Int32Array((n + 1) * (m + 1));
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++)
      somme[(j + 1) * (n + 1) + i + 1] =
        (plein[j * n + i] ?? 0) +
        (somme[j * (n + 1) + i + 1] ?? 0) +
        (somme[(j + 1) * (n + 1) + i] ?? 0) -
        (somme[j * (n + 1) + i] ?? 0);
  const comp = new Int32Array(n * m).fill(-1);
  const tient = new Uint8Array(n * m);
  for (let j = 0; j + k <= m; j++)
    for (let i = 0; i + k <= n; i++) {
      const total =
        (somme[(j + k) * (n + 1) + i + k] ?? 0) -
        (somme[j * (n + 1) + i + k] ?? 0) -
        (somme[(j + k) * (n + 1) + i] ?? 0) +
        (somme[j * (n + 1) + i] ?? 0);
      if (total === 0) tient[j * n + i] = 1;
    }
  let suivante = 0;
  const pile: number[] = [];
  for (let depart = 0; depart < tient.length; depart++) {
    if (tient[depart] !== 1 || comp[depart] !== -1) continue;
    comp[depart] = suivante;
    pile.push(depart);
    for (let pos = pile.pop(); pos !== undefined; pos = pile.pop()) {
      const i = pos % n;
      const voisins = [i > 0 ? pos - 1 : -1, i < n - 1 ? pos + 1 : -1, pos - n, pos + n];
      for (const v of voisins)
        if (v >= 0 && v < tient.length && tient[v] === 1 && comp[v] === -1) {
          comp[v] = suivante;
          pile.push(v);
        }
    }
    suivante += 1;
  }
  return { n, m, pas, k, comp };
}

/** Composantes des positions où le marcheur touche la boîte (`dedans`: où il tient tout entier dedans). */
function composantes(marche: Marche, b: Boite, dedans: boolean): Set<number> {
  const { n, m, pas, k, comp } = marche;
  const i0 = Math.round(b.x0 / pas);
  const i1 = Math.round(b.x1 / pas);
  const j0 = Math.round(b.y0 / pas);
  const j1 = Math.round(b.y1 / pas);
  const out = new Set<number>();
  const [ia, ib, ja, jb] = dedans
    ? [i0, i1 - k, j0, j1 - k]
    : [i0 - k + 1, i1 - 1, j0 - k + 1, j1 - 1];
  for (let j = Math.max(0, ja); j <= Math.min(m - 1, jb); j++)
    for (let i = Math.max(0, ia); i <= Math.min(n - 1, ib); i++) {
      const c = comp[j * n + i] ?? -1;
      if (c >= 0) out.add(c);
    }
  return out;
}

function partage(a: ReadonlySet<number>, b: ReadonlySet<number>): boolean {
  for (const c of a) if (b.has(c)) return true;
  return false;
}

// ---- Le contrôle

interface Reglages {
  readonly donnees: DonneesPose;
  readonly tolerance: number;
  readonly couverture: number;
}

/** Part d'un côté de la boîte qui touche un mur ou une cloison (0 à 1). */
function couvertureMur(esp: Espace, r: Reglages, b: Boite, dir: Quart): number {
  const horizontal = dir === 0 || dir === 2;
  const ligne = dir === 0 ? b.y1 : dir === 2 ? b.y0 : dir === 1 ? b.x1 : b.x0;
  const a0 = horizontal ? b.x0 : b.y0;
  const a1 = horizontal ? b.x1 : b.y1;
  if (a1 - a0 <= EPS) return 0;
  if (esp.clos) {
    const bord = dir === 0 ? esp.hauteur : dir === 1 ? esp.largeur : 0;
    if (Math.abs(ligne - bord) <= r.tolerance) return 1;
  }
  let couvert = 0;
  for (const c of esp.cloisons) {
    const face = dir === 0 ? c.y0 : dir === 2 ? c.y1 : dir === 1 ? c.x0 : c.x1;
    if (Math.abs(ligne - face) > r.tolerance) continue;
    const c0 = horizontal ? c.x0 : c.y0;
    const c1 = horizontal ? c.x1 : c.y1;
    couvert += Math.max(0, Math.min(a1, c1) - Math.max(a0, c0));
  }
  return Math.min(1, couvert / (a1 - a0));
}

function exclusifs(a: Element, b: Element): boolean {
  return a.condition !== null && b.condition !== null && a.condition !== b.condition;
}

/** Les côtés par où un appui est tenu; `null`: l'appui ne dépend pas d'un mur. */
function cotesAppui(pose: PoseResolue): readonly PlacementSide[] | null {
  if (pose.appui === 'back' || pose.appui === 'wall') return ['back'];
  if (pose.appui === 'side') return ['back', 'left', 'right'];
  if (pose.appui === 'against') return COTES;
  return null;
}

interface Essai {
  readonly x: number;
  readonly y: number;
  readonly rotation: Quart;
}

/** L'élément tel qu'il serait à une autre place. */
function deplace(el: Element, essai: Essai): Element {
  return {
    ...el,
    x: essai.x,
    y: essai.y,
    rotation: essai.rotation,
    boite: boiteElement(el.fiche, el.pose, el.couche, essai),
  };
}

function appuiTenu(esp: Espace, r: Reglages, el: Element, autres: readonly Element[]): boolean {
  const { pose } = el;
  if (pose.appui === 'centre') {
    if (!esp.clos) return true;
    const d = r.donnees.regles.appui.ecart_centre;
    return (
      el.boite.x0 >= d - EPS &&
      el.boite.y0 >= d - EPS &&
      el.boite.x1 <= esp.largeur - d + EPS &&
      el.boite.y1 <= esp.hauteur - d + EPS
    );
  }
  const cotes = cotesAppui(pose);
  if (cotes === null) return true;
  for (const cote of cotes)
    if (couvertureMur(esp, r, el.boite, direction(el.rotation, cote)) >= r.couverture - EPS)
      return true;
  if (pose.appui !== 'against') return false;
  // Contre un meuble plein: un côté qui le touche.
  return autres.some(
    (o) =>
      o.id !== el.id &&
      o.plein &&
      !exclusifs(o, el) &&
      COTES.some((cote) => chevauche(bande(el.boite, direction(el.rotation, cote), 0.1), o.boite)),
  );
}

type Tourne = 'sans-objet' | 'face' | 'dos' | 'loin';

/** Ce vers quoi le meuble se tourne: en face, à côté sans lui faire face, ou trop loin devant. */
function tourneVers(
  r: Reglages,
  el: Element,
  autres: readonly Element[],
): { etat: Tourne; cible: Element | null; cote: PlacementSide | null; ecart: number } {
  const { tourne } = el.pose;
  const rien = { etat: 'sans-objet' as const, cible: null, cote: null, ecart: 0 };
  if (tourne === null || el.couche !== 'sol') return rien;
  const cibles = autres.filter(
    (o) =>
      o.id !== el.id &&
      o.couche === 'sol' &&
      o.pose.famille !== null &&
      tourne.familles.includes(o.pose.famille) &&
      !exclusifs(o, el),
  );
  if (cibles.length === 0) return rien;
  const portee = tourne.portee + r.tolerance;
  // Il faut un vrai vis-à-vis: un recouvrement le long du côté, pas un coin qui se touche.
  const touche = (cote: PlacementSide, d: number, cible: Element): boolean => {
    const dir = direction(el.rotation, cote);
    const zone = bande(el.boite, dir, d);
    const lx = Math.min(zone.x1, cible.boite.x1) - Math.max(zone.x0, cible.boite.x0);
    const ly = Math.min(zone.y1, cible.boite.y1) - Math.max(zone.y0, cible.boite.y0);
    const [long, travers] = dir === 0 || dir === 2 ? [lx, ly] : [ly, lx];
    return long >= VIS_A_VIS && travers > EPS;
  };
  const enFace = cibles.find((c) => touche('front', portee, c));
  if (enFace !== undefined) return { etat: 'face', cible: enFace, cote: 'front', ecart: 0 };
  for (const cote of ['back', 'left', 'right'] as const) {
    const voisine = cibles.find((c) => touche(cote, portee, c));
    if (voisine !== undefined) return { etat: 'dos', cible: voisine, cote, ecart: 0 };
  }
  const loin = r.donnees.regles.tourne.loin;
  const devant = cibles.find((c) => touche('front', loin, c));
  if (devant !== undefined)
    return { etat: 'loin', cible: devant, cote: 'front', ecart: ecart(el.boite, devant.boite) };
  return rien;
}

function boitePorte(p: Porte): Boite {
  const cx = Math.floor(p.x);
  const cy = Math.floor(p.y);
  // Une ouverture plus large qu'une case se garde libre sur toute sa largeur.
  const plus = Math.max(0, ((p.largeur ?? 1) - 1) / 2);
  const [dx, dy] = p.regard === 0 || p.regard === 2 ? [plus, 0] : [0, plus];
  return { x0: cx - dx, y0: cy - dy, x1: cx + 1 + dx, y1: cy + 1 + dy };
}

/** La case où l'on se tient en arrivant par une porte, et la bande à garder libre devant elle. */
function seuil(esp: Espace, r: Reglages, p: Porte): { depart: Boite; devant: Boite } {
  const sa = boitePorte(p);
  const [dx, dy] = AVANT[p.regard] ?? [0, 0];
  // Une porte percée dans une cloison: on arrive sur la case d'après.
  const dansCloison = esp.cloisons.some((c) => chevauche(c, sa));
  const depart = dansCloison
    ? { x0: sa.x0 + dx, y0: sa.y0 + dy, x1: sa.x1 + dx, y1: sa.y1 + dy }
    : sa;
  return { depart, devant: bande(depart, p.regard, r.donnees.regles.portes.degagement) };
}

function masqueFenetre(esp: Espace, r: Reglages, el: Element): Fenetre | null {
  const { profondeur, marge } = r.donnees.regles.fenetres;
  const mural = el.couche === 'mur';
  if (!mural && !(el.couche === 'sol' && el.pose.haut)) return null;
  const b = el.boite;
  const dos = direction(el.rotation, 'back');
  for (const f of esp.fenetres) {
    const dir: Quart = f.cote === 'sud' ? 0 : f.cote === 'est' ? 1 : f.cote === 'nord' ? 2 : 3;
    if (mural && dos !== dir) continue;
    const horizontal = dir === 0 || dir === 2;
    const recul =
      dir === 0 ? esp.hauteur - b.y1 : dir === 1 ? esp.largeur - b.x1 : dir === 2 ? b.y0 : b.x0;
    if (recul > (mural ? r.tolerance : profondeur)) continue;
    // Un objet mural ne masque que sur sa largeur réelle, pas sur toute sa case.
    const milieu = horizontal ? el.x : el.y;
    const demi = mural ? el.pose.encombrement / 2 : (horizontal ? b.x1 - b.x0 : b.y1 - b.y0) / 2;
    if (Math.min(milieu + demi, f.a) - Math.max(milieu - demi, f.de) > marge) return f;
  }
  return null;
}

/** Les deux meubles partagent-ils une place qu'un seul peut tenir ? */
function seGenent(a: Element, b: Element, r: Reglages): boolean {
  if (a.id === b.id || exclusifs(a, b)) return false;
  if (a.couche === 'sol' && b.couche === 'sol') return chevauche(a.boite, b.boite);
  if (a.couche === 'mur' && b.couche === 'mur')
    return a.rotation === b.rotation && chevauche(a.boite, b.boite);
  if (a.couche === 'surface' && b.couche === 'surface')
    return a.on === b.on && Math.hypot(a.x - b.x, a.y - b.y) < r.donnees.regles.plateau.ecart - EPS;
  // Un objet mural derrière un meuble haut ne se voit plus.
  const [mur, sol] = a.couche === 'mur' ? [a, b] : [b, a];
  return (
    mur.couche === 'mur' && sol.couche === 'sol' && sol.pose.haut && chevauche(mur.boite, sol.boite)
  );
}

/** Le plateau d'un porteur, dans le repère de la pièce. */
function plateauDe(porteur: Element): Boite | null {
  const p = porteur.pose.plateau;
  if (p === null) return null;
  const [dx, dy] = AVANT[porteur.rotation] ?? [0, 0];
  return boite(
    porteur.x + dx * p.decalage,
    porteur.y + dy * p.decalage,
    p.largeur,
    p.profondeur,
    porteur.rotation,
  );
}

/** État de la marche d'un espace: qui rejoint quoi, pour comparer avant et après une pose. */
interface Acces {
  readonly marche: Marche;
  /** Composantes des portes, dans l'ordre de `esp.portes`. */
  readonly portes: readonly ReadonlySet<number>[];
  readonly depuisPortes: ReadonlySet<number>;
}

function acces(esp: Espace, r: Reglages, els: readonly Element[], k: number): Acces {
  const { pas } = r.donnees.regles.grille;
  const marche = marcher(
    esp,
    pas,
    k,
    els.filter((e) => e.plein).map((e) => e.boite),
  );
  const portes = esp.portes.map((p) => composantes(marche, seuil(esp, r, p).depart, true));
  const depuisPortes = new Set<number>();
  for (const set of portes) for (const c of set) depuisPortes.add(c);
  return { marche, portes, depuisPortes };
}

/** Côtés d'usage qu'on atteint depuis une porte. */
function cotesAtteints(a: Acces, el: Element): PlacementSide[] {
  const usage = el.pose.usage;
  if (usage === null) return [];
  return usage.cotes.filter((cote) =>
    partage(
      composantes(a.marche, bande(el.boite, direction(el.rotation, cote), a.marche.pas), false),
      a.depuisPortes,
    ),
  );
}

function utilisable(a: Acces, el: Element): boolean {
  const usage = el.pose.usage;
  if (usage === null) return true;
  const atteints = cotesAtteints(a, el);
  return usage.tous ? atteints.length === usage.cotes.length : atteints.length > 0;
}

function pointAtteint(a: Acces, p: { readonly x: number; readonly y: number }): boolean {
  const cx = Math.floor(p.x);
  const cy = Math.floor(p.y);
  return partage(
    composantes(a.marche, { x0: cx, y0: cy, x1: cx + 1, y1: cy + 1 }, false),
    a.depuisPortes,
  );
}

function portesReliees(a: Acces): boolean {
  const premiere = a.portes[0];
  if (premiere === undefined) return true;
  return a.portes.every((set) => partage(set, premiere));
}

class Controle {
  private readonly esp: Espace;
  private readonly r: Reglages;
  private readonly sortie: Diagnostic[] = [];
  private readonly large: Acces | null;
  private readonly fin: Acces | null;
  private readonly parId: ReadonlyMap<string, Element>;
  /** Ce qu'on atteignait avant toute proposition: une pose proposée ne doit rien couper. */
  private readonly utilisables: ReadonlySet<string>;
  private readonly pointsAtteints: ReadonlySet<string>;
  /** Côtés déjà signalés sans dégagement, par meuble: l'accès ne redit pas la même cause. */
  private readonly genes = new Map<string, Set<PlacementSide>>();

  constructor(esp: Espace, donnees: DonneesPose) {
    this.esp = esp;
    this.r = {
      donnees,
      tolerance: donnees.regles.appui.tolerance,
      couverture: donnees.regles.appui.couverture,
    };
    this.parId = new Map(esp.elements.map((e) => [e.id, e]));
    const { pas, passage } = donnees.regles.grille;
    const marchable = esp.clos && esp.portes.length > 0;
    this.large = marchable
      ? acces(esp, this.r, esp.elements, Math.max(1, Math.round(passage / pas)))
      : null;
    this.fin = marchable ? acces(esp, this.r, esp.elements, 1) : null;
    const large = this.large;
    this.utilisables = new Set(
      large === null
        ? []
        : esp.elements.filter((e) => e.couche === 'sol' && utilisable(large, e)).map((e) => e.id),
    );
    this.pointsAtteints = new Set(
      large === null ? [] : esp.points.filter((p) => pointAtteint(large, p)).map((p) => p.id),
    );
  }

  // ---- Sortie

  private pieceDe(x: number, y: number): PieceEspace | null {
    return this.esp.pieces.find((p) => pointDans(p.boite, x, y)) ?? null;
  }

  private dire(
    regle: Regle,
    sujet: string,
    ids: readonly string[],
    piece: string | null,
    message: string,
    options: { readonly gravite?: Gravite; readonly proposition?: Proposition | null } = {},
  ): void {
    const reglage = this.r.donnees.regles.regles[regle];
    if (!reglage.active) return;
    this.sortie.push({
      regle,
      gravite: options.gravite ?? reglage.gravite,
      sujet,
      ids,
      piece,
      message,
      ...(options.proposition === undefined || options.proposition === null
        ? {}
        : { proposition: options.proposition }),
    });
  }

  private direMeuble(
    regle: Regle,
    el: Element,
    message: string,
    options: {
      readonly autres?: readonly string[];
      readonly gravite?: Gravite;
      readonly proposer?: boolean;
      readonly proposition?: Proposition | null;
    } = {},
  ): void {
    if (!this.r.donnees.regles.regles[regle].active) return;
    const proposition =
      options.proposition !== undefined
        ? options.proposition
        : options.proposer === false
          ? null
          : this.proposer(el);
    this.dire(
      regle,
      el.id,
      [el.id, ...(options.autres ?? [])],
      this.pieceDe(el.x, el.y)?.nom ?? null,
      `${this.nommer(el)}: ${message}`,
      { ...(options.gravite === undefined ? {} : { gravite: options.gravite }), proposition },
    );
  }

  private nommer(el: Element): string {
    const origine = el.origine === 'joueur' ? ', posé d’office chez le joueur' : '';
    const condition = el.condition === null ? '' : ', présent sous condition';
    return `« ${el.id} » (${String(el.type)}${origine}${condition})`;
  }

  // ---- Propositions

  private proposition(el: Element, essai: Essai): Proposition {
    const operations: OperationProposee[] = [];
    if (el.origine === 'plan') {
      const { dans } = this.esp;
      if (essai.x !== el.x || essai.y !== el.y)
        operations.push({ op: 'deplacer', dans, id: el.id, x: essai.x, y: essai.y });
      if (essai.rotation !== el.rotation)
        operations.push({ op: 'tourner', dans, id: el.id, rotation: essai.rotation });
    }
    return { id: el.id, x: essai.x, y: essai.y, rotation: essai.rotation, operations };
  }

  /** Ce qui se juge sans refaire la marche: murs, voisins, appui, dégagements, portes, fenêtres. */
  private admisSansMarche(el: Element, zone: Boite | null): boolean {
    const { esp, r } = this;
    const b = el.boite;
    if (esp.clos && !contient({ x0: 0, y0: 0, x1: esp.largeur, y1: esp.hauteur }, b)) return false;
    if (esp.cloisons.some((c) => chevauche(c, b))) return false;
    if (zone !== null && !contient(zone, b)) return false;
    if (
      zone === null &&
      esp.pieces.length > 0 &&
      el.couche === 'sol' &&
      !esp.pieces.some((p) => contient(p.boite, b))
    )
      return false;
    const autres = esp.elements.filter((o) => o.id !== el.id && o.on !== el.id);
    if (autres.some((o) => seGenent(el, o, r))) return false;
    if (!appuiTenu(esp, r, el, autres)) return false;
    if (masqueFenetre(esp, r, el) !== null) return false;
    for (const p of esp.portes) {
      const { depart, devant } = seuil(esp, r, p);
      if (el.couche === 'sol' && (chevauche(b, depart) || chevauche(b, devant))) return false;
      if (el.couche === 'mur' && chevauche(b, boitePorte(p)) && el.rotation === p.regard)
        return false;
    }
    if (el.couche !== 'sol') return true;
    if (esp.passages.some((passage) => chevauche(b, passage))) return false;
    for (const cote of COTES) {
      const d = el.pose.degagement[cote];
      if (d > 0 && this.encombrants(el, cote, d, autres) !== null) return false;
    }
    // Ne pas se mettre dans le dégagement d'un autre.
    for (const o of autres) {
      if (o.couche !== 'sol' || exclusifs(o, el)) continue;
      if (el.pose.famille !== null && o.pose.tourne?.familles.includes(el.pose.famille) === true)
        continue;
      for (const cote of COTES) {
        const d = o.pose.degagement[cote];
        if (d > 0 && chevauche(bande(o.boite, direction(o.rotation, cote), d), b)) return false;
      }
    }
    const tourne = tourneVers(r, el, autres);
    if (tourne.etat === 'dos' || tourne.etat === 'loin') return false;
    if (
      el.pose.tourne !== null &&
      tourne.etat !== 'face' &&
      couvertureMur(esp, r, b, el.rotation) >= r.couverture - EPS
    )
      return false;
    return true;
  }

  /** La pose ne coupe rien: portes reliées, le meuble utilisable, les autres et les points encore atteints. */
  private admisAvecMarche(el: Element): boolean {
    const { esp, r, large } = this;
    if (large === null || !el.plein) {
      if (large === null) return true;
      return utilisable(large, el);
    }
    const apres = acces(
      esp,
      r,
      [...esp.elements.filter((o) => o.id !== el.id), el],
      large.marche.k,
    );
    if (portesReliees(large) && !portesReliees(apres)) return false;
    if (!utilisable(apres, el)) return false;
    for (const o of esp.elements)
      if (o.id !== el.id && this.utilisables.has(o.id) && !utilisable(apres, o)) return false;
    for (const p of esp.points)
      if (this.pointsAtteints.has(p.id) && !pointAtteint(apres, p)) return false;
    return true;
  }

  /** Les poses à essayer, de la plus proche à la plus lointaine. */
  private *essais(el: Element, zone: Boite | null): Generator<Essai> {
    const { esp, r } = this;
    const pas = r.donnees.regles.grille.pose;
    // Au dehors, on ne cherche pas sur toute la carte: autour du meuble seulement.
    const rayon = r.donnees.regles.grille.rayon;
    const dans =
      zone ??
      (esp.clos
        ? { x0: 0, y0: 0, x1: esp.largeur, y1: esp.hauteur }
        : {
            x0: Math.max(0, Math.floor(el.x - rayon)),
            y0: Math.max(0, Math.floor(el.y - rayon)),
            x1: Math.min(esp.largeur, Math.ceil(el.x + rayon)),
            y1: Math.min(esp.hauteur, Math.ceil(el.y + rayon)),
          });
    const piece = this.pieceDe(el.x, el.y);
    const liste: { essai: Essai; cout: number }[] = [];
    for (const rotation of [0, 1, 2, 3] as const) {
      const b = boite(0, 0, el.fiche.w, el.fiche.h, rotation);
      const w = b.x1 - b.x0;
      const h = b.y1 - b.y0;
      const tours = Math.min(quart(rotation - el.rotation), quart(el.rotation - rotation));
      for (let y0 = dans.y0; y0 + h <= dans.y1 + EPS; y0 += pas)
        for (let x0 = dans.x0; x0 + w <= dans.x1 + EPS; x0 += pas) {
          const x = arrondi(x0 + w / 2);
          const y = arrondi(y0 + h / 2);
          if (x === el.x && y === el.y && rotation === el.rotation) continue;
          // Une proposition ne change pas un meuble de pièce: ce choix-là revient à qui dessine.
          if (zone === null && piece !== null && !pointDans(piece.boite, x, y)) continue;
          // À distance égale, une pose calée sur le mètre.
          const cale = Number.isInteger(x0) && Number.isInteger(y0) ? 0 : 0.05;
          liste.push({
            essai: { x, y, rotation },
            cout: Math.hypot(x - el.x, y - el.y) + 0.25 * tours + cale,
          });
        }
    }
    liste.sort((a, b) => a.cout - b.cout);
    for (const { essai } of liste) yield essai;
  }

  /** La pose correcte la plus proche de celle du meuble; `null` s'il n'y en a pas. */
  private chercher(el: Element, zone: Boite | null, limite: number): Essai | null {
    let marches = 0;
    for (const essai of this.essais(el, zone)) {
      const ici = deplace(el, essai);
      if (!this.admisSansMarche(ici, zone)) continue;
      if (this.admisAvecMarche(ici)) return essai;
      marches += 1;
      if (marches >= limite) return null;
    }
    return null;
  }

  private proposer(el: Element): Proposition | null {
    if (el.couche === 'surface') return this.proposerSurPlateau(el);
    if (el.couche !== 'sol' && el.couche !== 'mur') return null;
    const essai = this.chercher(el, null, 60);
    return essai === null ? null : this.proposition(el, essai);
  }

  private proposerSurPlateau(el: Element): Proposition | null {
    const porteur = el.on === null ? undefined : this.parId.get(el.on);
    const plateau = porteur === undefined ? null : plateauDe(porteur);
    if (plateau === null) return null;
    const demiX = (el.boite.x1 - el.boite.x0) / 2;
    const demiY = (el.boite.y1 - el.boite.y0) / 2;
    const borne = (v: number, a: number, b: number): number =>
      a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v));
    const x = Math.round(borne(el.x, plateau.x0 + demiX, plateau.x1 - demiX) * 100) / 100;
    const y = Math.round(borne(el.y, plateau.y0 + demiY, plateau.y1 - demiY) * 100) / 100;
    return x === el.x && y === el.y ? null : this.proposition(el, { x, y, rotation: el.rotation });
  }

  // ---- Règles

  /** Ce qui encombre la bande d'un côté: `mur`, ou les meubles au sol qui s'y trouvent. */
  private encombrants(
    el: Element,
    cote: PlacementSide,
    d: number,
    autres: readonly Element[],
  ): { mur: boolean; meubles: Element[] } | null {
    const { esp } = this;
    const zone = bande(el.boite, direction(el.rotation, cote), d);
    const mur =
      (esp.clos && !contient({ x0: 0, y0: 0, x1: esp.largeur, y1: esp.hauteur }, zone)) ||
      esp.cloisons.some((c) => chevauche(c, zone));
    const meubles = autres.filter(
      (o) =>
        o.id !== el.id &&
        o.couche === 'sol' &&
        !exclusifs(o, el) &&
        chevauche(o.boite, zone) &&
        !(o.pose.famille !== null && el.pose.tourne?.familles.includes(o.pose.famille) === true),
    );
    return mur || meubles.length > 0 ? { mur, meubles } : null;
  }

  private sansRegle(): void {
    for (const m of this.esp.sansFiche)
      this.dire(
        'sans-regle',
        m.id,
        [m.id],
        this.pieceDe(m.x, m.y)?.nom ?? null,
        `« ${m.id} »: pas de fiche de meuble (modèle « ${m.modele} » à créer): emprise inconnue, il n'est pas contrôlé`,
      );
    const vus = new Set<string>();
    for (const el of this.esp.elements) {
      if (el.pose.famille !== null || vus.has(el.fiche.id)) continue;
      vus.add(el.fiche.id);
      this.direMeuble(
        'sans-regle',
        el,
        `la fiche « ${el.fiche.id} » n'a pas de règle de pose (champ « placement »): elle est jugée « libre »`,
        { proposer: false },
      );
    }
  }

  private dansLesMurs(): void {
    const { esp, r } = this;
    const murs = { x0: 0, y0: 0, x1: esp.largeur, y1: esp.hauteur };
    const sauf = r.donnees.regles.hors_piece.sauf;
    for (const el of esp.elements) {
      if (el.couche === 'surface') continue;
      if (esp.clos && !contient(murs, el.boite)) {
        this.direMeuble('hors-piece', el, 'il dépasse des murs');
        continue;
      }
      const cloison = esp.cloisons.find((c) => chevauche(c, el.boite));
      if (cloison !== undefined) {
        this.direMeuble(
          'cloison',
          el,
          `il est à cheval sur la cloison (${fr(cloison.x0)}; ${fr(cloison.y0)})`,
        );
        continue;
      }
      if (esp.pieces.length === 0 || el.couche === 'mur' || sauf.includes(el.pose.appui)) continue;
      const sienne = this.pieceDe(el.x, el.y);
      if (sienne === null) {
        this.direMeuble('hors-piece', el, "son centre n'est dans aucune pièce (un passage ?)", {
          gravite: 'alerte',
        });
        continue;
      }
      if (contient(sienne.boite, el.boite)) continue;
      const voisine = esp.pieces.find((p) => p !== sienne && chevauche(p.boite, el.boite));
      if (voisine !== undefined)
        this.direMeuble(
          'hors-piece',
          el,
          `il est à cheval sur deux pièces (« ${sienne.nom} » et « ${voisine.nom} »)`,
          { gravite: 'alerte' },
        );
    }
  }

  private chevauchements(): void {
    const { elements: els } = this.esp;
    for (const [i, a] of els.entries())
      for (const b of els.slice(i + 1)) {
        if (!seGenent(a, b, this.r)) continue;
        if (a.couche !== b.couche) {
          const [mur, haut] = a.couche === 'mur' ? [a, b] : [b, a];
          this.direMeuble(
            'chevauchement',
            mur,
            `il est masqué par « ${haut.id} » (${String(haut.type)}), un meuble haut posé devant lui`,
            { autres: [haut.id] },
          );
          continue;
        }
        // Le sujet: le meuble du joueur s'il y en a un, sinon le dernier posé des deux.
        const [sujet, autre] = a.origine === 'joueur' && b.origine === 'plan' ? [a, b] : [b, a];
        this.direMeuble(
          'chevauchement',
          sujet,
          sujet.couche === 'surface'
            ? `il est posé au même endroit que « ${autre.id} » sur « ${String(sujet.on)} »`
            : `il chevauche « ${autre.id} » (${String(autre.type)})`,
          // Deux choses qu'on enjambe: un désordre, pas un obstacle.
          {
            autres: [autre.id],
            ...(sujet.couche === 'sol' && !sujet.plein && !autre.plein
              ? { gravite: 'alerte' as const }
              : {}),
          },
        );
      }
  }

  private appuis(): void {
    const { esp, r } = this;
    const alertes = r.donnees.regles.appui.alertes;
    const dits: Readonly<Record<string, string>> = {
      back: 'son dos ne touche aucun mur (il se pose dos au mur)',
      side: 'ni son dos ni un flanc ne touche un mur',
      against: "il n'est posé contre rien (ni mur ni meuble): il traîne dans le passage",
      centre: `il est à moins de ${fr(r.donnees.regles.appui.ecart_centre)} m d'un mur (il se pose au milieu)`,
      wall: "il n'est accroché à aucun mur: son dos ne touche ni mur ni cloison",
    };
    for (const el of esp.elements) {
      if (el.couche === 'surface' || !esp.clos) continue;
      if (appuiTenu(esp, r, el, esp.elements)) continue;
      this.direMeuble('appui', el, dits[el.pose.appui] ?? 'appui non tenu', {
        ...(alertes.includes(el.pose.appui) ? { gravite: 'alerte' as const } : {}),
      });
    }
  }

  /**
   * Un objet pendu au plafond: son emprise au sol est libre de meubles (un lit d'abord: on ne dort
   * pas sous une corde), il ne pend ni sur le seuil d'une porte ni devant elle ni dans le passage
   * d'une cloison, il tient sous le plafond, et s'il sert (une brique) son bas est à portée de main.
   */
  private suspendus(): void {
    const { esp, r } = this;
    const portee = r.donnees.regles.suspendu.main;
    for (const el of esp.elements) {
      if (el.couche !== 'plafond') continue;
      const dire = (message: string, autres: readonly string[] = []): void => {
        this.direMeuble('suspendu', el, message, { autres, proposer: false });
      };
      for (const o of esp.elements) {
        if (o.id === el.id || exclusifs(o, el) || !chevauche(o.boite, el.boite)) continue;
        if (o.couche === 'sol')
          dire(
            o.pose.famille === 'lit'
              ? `il pend au-dessus du lit « ${o.id} »`
              : `il pend au-dessus de « ${o.id} » (${String(o.type)}): son emprise au sol reste libre de meubles`,
            [o.id],
          );
        else if (o.couche === 'plafond' && o.id > el.id)
          dire(`il pend au même endroit que « ${o.id} » (${String(o.type)})`, [o.id]);
      }
      if (esp.clos)
        for (const p of esp.portes) {
          const { depart, devant } = seuil(esp, r, p);
          if (chevauche(el.boite, depart)) dire(`il pend sur le seuil de ${p.dit}`);
          else if (chevauche(el.boite, devant))
            dire(
              `il pend devant ${p.dit}, à moins de ${fr(r.donnees.regles.portes.degagement)} m du seuil: on s'y cogne en entrant`,
            );
        }
      for (const passage of esp.passages)
        if (chevauche(el.boite, passage))
          dire(
            `il pend dans le passage entre deux pièces, à l'ouverture de la cloison vers (${fr(passage.x0)}; ${fr(passage.y0)})`,
          );
      const longueur = r.donnees.hauteurs?.longueurs.get(el.fiche.id);
      if (esp.plafond === null || longueur === undefined) continue;
      const bas = esp.plafond - longueur;
      if (bas < 0)
        dire(
          `son modèle pend sur ${fr(longueur)} m pour un plafond à ${fr(esp.plafond)} m: il traîne au sol`,
        );
      else if (el.fiche.briques.length > 0 && (bas < portee[0] - EPS || bas > portee[1] + EPS))
        dire(
          `on s'en sert, mais son bas est à ${fr(bas)} m du sol (plafond à ${fr(esp.plafond)} m, modèle de ${fr(longueur)} m): hors de portée de main (de ${fr(portee[0])} à ${fr(portee[1])} m)`,
        );
    }
  }

  private plateaux(): void {
    const { esp, r } = this;
    const tolerance = r.donnees.regles.plateau.tolerance;
    for (const el of esp.elements) {
      if (el.on === null) {
        if (el.pose.appui === 'surface')
          this.direMeuble(
            'sur-plateau',
            el,
            'il se pose sur un meuble (champ « on »), pas au sol',
            { proposer: false },
          );
        continue;
      }
      const porteur = this.parId.get(el.on);
      if (porteur === undefined) {
        this.direMeuble('sur-plateau', el, `son porteur « ${el.on} » n'a pas de fiche`, {
          proposer: false,
        });
        continue;
      }
      const plateau = plateauDe(porteur);
      if (plateau === null) {
        this.direMeuble(
          'sur-plateau',
          el,
          `« ${porteur.id} » (${String(porteur.type)}) n'a pas de plateau (champ « top » de sa fiche)`,
          { autres: [porteur.id], proposer: false },
        );
        continue;
      }
      if (el.pose.appui !== 'surface')
        this.direMeuble(
          'sur-plateau',
          el,
          `il est posé sur « ${porteur.id} », mais sa règle de pose ne le prévoit pas (appui « ${el.pose.appui} »)`,
          { autres: [porteur.id], gravite: 'alerte', proposer: false },
        );
      // La tolérance rogne l'objet: un pied qui affleure le bord ne compte pas.
      const pose = {
        x0: Math.min(el.x, el.boite.x0 + tolerance),
        y0: Math.min(el.y, el.boite.y0 + tolerance),
        x1: Math.max(el.x, el.boite.x1 - tolerance),
        y1: Math.max(el.y, el.boite.y1 - tolerance),
      };
      if (contient(plateau, pose)) continue;
      const hors = !pointDans(plateau, el.x, el.y);
      this.direMeuble(
        'sur-plateau',
        el,
        hors
          ? `son centre est hors du plateau de « ${porteur.id} » (${fr(plateau.x1 - plateau.x0)} x ${fr(plateau.y1 - plateau.y0)} m): il flotte`
          : `il dépasse du plateau de « ${porteur.id} » (${fr(plateau.x1 - plateau.x0)} x ${fr(plateau.y1 - plateau.y0)} m)`,
        { autres: [porteur.id] },
      );
    }
  }

  private degagements(): void {
    const { esp } = this;
    for (const el of esp.elements) {
      if (el.couche !== 'sol') continue;
      for (const cote of COTES) {
        const d = el.pose.degagement[cote];
        if (d <= 0) continue;
        const gene = this.encombrants(el, cote, d, esp.elements);
        if (gene === null) continue;
        const pleins = gene.meubles.filter((o) => o.plein);
        const quoi = [
          ...(gene.mur ? ['un mur'] : []),
          ...gene.meubles.map((o) => `« ${o.id} »`),
        ].join(', ');
        const dur = gene.mur || pleins.length > 0;
        if (dur && this.r.donnees.regles.regles.degagement.active) {
          const cotes = this.genes.get(el.id) ?? new Set<PlacementSide>();
          this.genes.set(el.id, cotes.add(cote));
        }
        const regle = dur ? 'degagement' : 'degagement-encombre';
        if (!this.r.donnees.regles.regles[regle].active) continue;
        // Ce qui traîne se déplace avant le meuble; un meuble plein qui gêne, à défaut de mieux.
        let proposition = dur ? this.proposer(el) : null;
        for (const o of gene.meubles) proposition ??= this.proposer(o);
        this.direMeuble(
          regle,
          el,
          `il lui faut ${fr(d)} m libres ${NOM_COTE[cote]}; il y a ${quoi}`,
          {
            autres: gene.meubles.map((o) => o.id),
            proposition,
          },
        );
      }
    }
  }

  private portes(): void {
    const { esp, r } = this;
    for (const p of esp.portes) {
      const { depart, devant } = seuil(esp, r, p);
      for (const el of esp.elements) {
        if (el.couche === 'mur') {
          if (chevauche(el.boite, boitePorte(p)) && el.rotation === p.regard)
            this.direMeuble('portes', el, `il est accroché sur ${p.dit}`);
          continue;
        }
        if (el.couche !== 'sol') continue;
        const surSeuil = chevauche(el.boite, depart);
        if (!surSeuil && !chevauche(el.boite, devant)) continue;
        this.direMeuble(
          el.plein ? 'portes' : 'porte-encombree',
          el,
          surSeuil
            ? `il est sur le seuil de ${p.dit}`
            : `il est devant ${p.dit}, à moins de ${fr(r.donnees.regles.portes.degagement)} m du seuil`,
        );
      }
    }
    for (const passage of esp.passages)
      for (const el of esp.elements)
        if (el.couche === 'sol' && chevauche(el.boite, passage))
          this.direMeuble(
            el.plein ? 'portes' : 'porte-encombree',
            el,
            `il est dans le passage entre deux pièces, à l'ouverture de la cloison vers (${fr(passage.x0)}; ${fr(passage.y0)})`,
          );
  }

  private marche(): void {
    const { esp, large, fin } = this;
    if (large === null || fin === null) return;
    const passage = fr(this.r.donnees.regles.grille.passage);
    const premiere = esp.portes[0];
    for (const [i, p] of esp.portes.entries()) {
      const ici = large.portes[i] ?? new Set<number>();
      if (ici.size === 0) {
        this.dire(
          'portes-reliees',
          p.id,
          [],
          null,
          `${p.dit}: son seuil est pris, on n'y tient pas debout`,
        );
        continue;
      }
      const depart = large.portes[0] ?? new Set<number>();
      if (i === 0 || premiere === undefined || partage(ici, depart)) continue;
      const etroit = partage(fin.portes[i] ?? new Set(), fin.portes[0] ?? new Set());
      this.dire(
        etroit ? 'passage-etroit' : 'portes-reliees',
        p.id,
        [],
        null,
        etroit
          ? `de ${premiere.dit} à ${p.dit}, le passage fait moins de ${passage} m`
          : `on ne va pas à pied de ${premiere.dit} à ${p.dit}`,
      );
    }
    for (const el of esp.elements) {
      const usage = el.pose.usage;
      if (el.couche !== 'sol' || usage === null || utilisable(large, el)) continue;
      const atteints = cotesAtteints(large, el);
      const manquants = usage.cotes.filter((cote) => !atteints.includes(cote));
      const dits = this.genes.get(el.id);
      if (dits !== undefined && manquants.every((cote) => dits.has(cote))) continue;
      const cotes = manquants.map((cote) => NOM_COTE[cote]).join(usage.tous ? ' et ' : ' ou ');
      const etroit = utilisable(fin, el);
      this.direMeuble(
        etroit ? 'passage-etroit' : 'acces',
        el,
        etroit
          ? `on ne l'atteint (${cotes}) que par un passage de moins de ${passage} m`
          : usage.tous
            ? `il doit s'atteindre de chaque côté d'usage; on ne l'atteint pas ${cotes}`
            : `on ne peut pas s'en servir: on ne l'atteint pas ${cotes}`,
      );
    }
    for (const p of esp.points) {
      const cx = Math.floor(p.x);
      const cy = Math.floor(p.y);
      const sa = { x0: cx, y0: cy, x1: cx + 1, y1: cy + 1 };
      const cloison = esp.cloisons.some((c) => chevauche(c, sa));
      const meuble = esp.elements.find((e) => e.plein && chevauche(e.boite, sa));
      const piece = this.pieceDe(p.x, p.y)?.nom ?? null;
      const { sur_meuble: surMeuble } = this.r.donnees.regles.points;
      const briques = Object.hasOwn(surMeuble, p.role) ? (surMeuble[p.role] ?? []) : [];
      // Un siège se pointe sur la chaise même: c'est elle qu'il faut pouvoir atteindre.
      if (!cloison && meuble?.fiche.briques.some((b) => briques.includes(b)) === true) {
        if (!utilisable(large, meuble))
          this.dire(
            'point',
            p.id,
            [meuble.id],
            piece,
            `le point « ${p.id} » est sur « ${meuble.id} », qu'on n'atteint pas`,
          );
        continue;
      }
      if (cloison || meuble !== undefined)
        this.dire(
          'point',
          p.id,
          meuble === undefined ? [] : [meuble.id],
          piece,
          `le point « ${p.id} » est sur une case pleine (${meuble === undefined ? 'cloison' : `« ${meuble.id} »`}): la chaîne le déplacera`,
        );
      else if (!pointAtteint(large, p))
        this.dire(
          'point',
          p.id,
          [],
          piece,
          `le point « ${p.id} » ne s'atteint pas depuis une porte`,
        );
    }
    this.recoins(large);
  }

  /** Cases libres où l'on ne va pas: un recoin coupé du reste. */
  private recoins(large: Acces): void {
    const { esp } = this;
    const W = esp.largeur;
    const H = esp.hauteur;
    const coupe = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const sa = { x0: x, y0: y, x1: x + 1, y1: y + 1 };
        if (esp.cloisons.some((c) => chevauche(c, sa))) continue;
        if (esp.elements.some((e) => e.plein && chevauche(e.boite, sa))) continue;
        if (!partage(composantes(large.marche, sa, false), large.depuisPortes))
          coupe[y * W + x] = 1;
      }
    const vues = new Uint8Array(W * H);
    for (let depart = 0; depart < coupe.length; depart++) {
      if (coupe[depart] !== 1 || vues[depart] === 1) continue;
      const cases: number[] = [];
      const pile = [depart];
      vues[depart] = 1;
      for (let c = pile.pop(); c !== undefined; c = pile.pop()) {
        cases.push(c);
        const x = c % W;
        for (const v of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c - W, c + W])
          if (v >= 0 && v < coupe.length && coupe[v] === 1 && vues[v] !== 1) {
            vues[v] = 1;
            pile.push(v);
          }
      }
      const premiere = Math.min(...cases);
      const x = premiere % W;
      const y = (premiere - x) / W;
      this.dire(
        'recoin',
        `case:${String(x)},${String(y)}`,
        [],
        this.pieceDe(x + 0.5, y + 0.5)?.nom ?? null,
        `${String(cases.length)} case(s) libre(s) où l'on ne va pas, vers (${String(x)}; ${String(y)}): un recoin coupé des portes`,
      );
    }
  }

  private tournes(): void {
    const { esp, r } = this;
    for (const el of esp.elements) {
      if (el.regarde !== null) {
        const dx = el.regarde[0] - el.x;
        const dy = el.regarde[1] - el.y;
        const voulu: Quart = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 0 : 2;
        if (voulu !== el.rotation)
          this.direMeuble(
            'regarde',
            el,
            `sa façade est au ${COTES_MONDE[el.rotation]}, ce qu'il regarde (${fr(el.regarde[0])}; ${fr(el.regarde[1])}) est au ${COTES_MONDE[voulu]}`,
            { proposition: this.proposition(el, { x: el.x, y: el.y, rotation: voulu }) },
          );
      }
      if (el.pose.tourne === null || el.couche !== 'sol') continue;
      const t = tourneVers(r, el, esp.elements);
      if (t.etat === 'dos' && t.cible !== null && t.cote !== null)
        this.direMeuble(
          'tourne',
          el,
          `« ${t.cible.id} » (${String(t.cible.type)}) est ${NOM_COTE[t.cote]} lui: il ne lui fait pas face`,
          { autres: [t.cible.id] },
        );
      else if (t.etat === 'loin' && t.cible !== null)
        this.direMeuble(
          'tourne-loin',
          el,
          `il regarde « ${t.cible.id} » (${String(t.cible.type)}) de ${fr(t.ecart)} m: trop loin pour s'en servir`,
          { autres: [t.cible.id] },
        );
      else if (
        t.etat === 'sans-objet' &&
        esp.clos &&
        couvertureMur(esp, r, el.boite, el.rotation) >= r.couverture - EPS
      )
        this.direMeuble(
          'face-au-mur',
          el,
          'sa façade est contre un mur: qui s’y assoit regarde le mur',
        );
    }
  }

  private voisinages(): void {
    const { esp } = this;
    for (const el of esp.elements) {
      const { aupres } = el.pose;
      if (aupres === null || el.couche !== 'sol') continue;
      const pres = esp.elements.some(
        (o) =>
          o.id !== el.id &&
          o.couche === 'sol' &&
          o.pose.famille !== null &&
          aupres.familles.includes(o.pose.famille) &&
          ecart(el.boite, o.boite) <= aupres.portee + EPS,
      );
      if (!pres)
        this.direMeuble(
          'aupres',
          el,
          `il se pose près d'un meuble de la famille ${aupres.familles.join(' ou ')} (à ${fr(aupres.portee)} m au plus): il n'y en a pas`,
          { proposer: false },
        );
    }
  }

  private fenetres(): void {
    const { esp, r } = this;
    for (const el of esp.elements) {
      const f = masqueFenetre(esp, r, el);
      if (f !== null)
        this.direMeuble(
          'fenetre',
          el,
          `${el.couche === 'mur' ? 'il est accroché sur' : 'meuble haut devant'} la fenêtre du mur ${f.cote} (de ${fr(f.de)} à ${fr(f.a)} m)`,
        );
    }
  }

  private fonctions(): void {
    const { esp, r } = this;
    const { fonctions } = r.donnees.fonctions;
    for (const piece of esp.pieces) {
      const dedans = esp.elements.filter((e) => pointDans(piece.boite, e.x, e.y));
      if (piece.fonctions === null) {
        this.dire(
          'fonction',
          piece.nom,
          [],
          piece.nom,
          `la pièce « ${piece.nom} » ne déclare pas sa fonction (champ « fonctions » de l'intérieur)`,
        );
        continue;
      }
      const sansFiche = esp.sansFiche.filter((m) => pointDans(piece.boite, m.x, m.y));
      for (const id of piece.fonctions) {
        const fonction = Object.hasOwn(fonctions, id) ? fonctions[id] : undefined;
        if (fonction === undefined) {
          this.dire(
            'fonction',
            piece.nom,
            [],
            piece.nom,
            `la pièce « ${piece.nom} » déclare une fonction inconnue « ${id} » (donnees-src/pose/fonctions.json)`,
            { gravite: 'erreur' },
          );
          continue;
        }
        for (const attente of fonction.attend) {
          const trouves = dedans.filter(
            (e) =>
              (e.pose.famille !== null && (attente.familles ?? []).includes(e.pose.famille)) ||
              (attente.types ?? []).includes(e.fiche.id),
          );
          const voulus = attente.nombre ?? 1;
          if (trouves.length >= voulus) continue;
          const reste =
            sansFiche.length === 0
              ? ''
              : ` (non comptés, sans fiche: ${sansFiche.map((m) => `« ${m.id} »`).join(', ')})`;
          this.dire(
            'fonction',
            piece.nom,
            [],
            piece.nom,
            `« ${piece.nom} » (${fonction.nom}): il manque ${attente.dit}${voulus > 1 ? ` (${String(trouves.length)} sur ${String(voulus)})` : ''}${reste}`,
          );
        }
      }
      for (const el of dedans) {
        if (el.pose.pieces.length === 0 || piece.fonctions.length === 0) continue;
        if (el.pose.pieces.some((f) => piece.fonctions?.includes(f) === true)) continue;
        this.direMeuble(
          'piece-adaptee',
          el,
          `il n'a pas sa place dans « ${piece.nom} » (${piece.fonctions.join(', ')}): il va dans ${el.pose.pieces.join(', ')}`,
          { proposer: false },
        );
      }
      const parType = new Map<string, Element[]>();
      for (const el of esp.clos ? dedans : []) {
        if (el.pose.max === null || el.condition !== null || el.origine !== 'plan') continue;
        const liste = parType.get(el.fiche.id);
        if (liste === undefined) parType.set(el.fiche.id, [el]);
        else liste.push(el);
      }
      for (const [type, liste] of parType) {
        const max = liste[0]?.pose.max ?? null;
        const dernier = liste.at(-1);
        if (max === null || dernier === undefined || liste.length <= max) continue;
        this.direMeuble(
          'doublon',
          dernier,
          `${String(liste.length)} « ${type} » dans « ${piece.nom} » (${liste.map((e) => e.id).join(', ')}): ${String(max)} au plus`,
          { autres: liste.slice(0, -1).map((e) => e.id), proposer: false },
        );
      }
    }
  }

  private casesLibres(zone: Boite): { cases: number; libres: number } {
    const { esp, r } = this;
    const seuils = esp.portes.map((p) => seuil(esp, r, p));
    let cases = 0;
    let libres = 0;
    for (let y = Math.floor(zone.y0); y < Math.ceil(zone.y1); y++)
      for (let x = Math.floor(zone.x0); x < Math.ceil(zone.x1); x++) {
        const sa = { x0: x, y0: y, x1: x + 1, y1: y + 1 };
        if (esp.cloisons.some((c) => chevauche(c, sa))) continue;
        cases += 1;
        if (esp.elements.some((e) => e.couche === 'sol' && chevauche(e.boite, sa))) continue;
        if (seuils.some((s) => chevauche(s.depart, sa) || chevauche(s.devant, sa))) continue;
        if (esp.passages.some((passage) => chevauche(passage, sa))) continue;
        libres += 1;
      }
    return { cases, libres };
  }

  private mesures(): { pieces: Mesure[]; zones: Mesure[] } {
    return {
      pieces: this.esp.pieces.map((p) => ({
        nom: p.nom,
        fonctions: p.fonctions ?? [],
        ...this.casesLibres(p.boite),
      })),
      zones: this.esp.zones.map((z) => ({
        nom: z.nom,
        fonctions: z.fonctions,
        ...this.casesLibres(rectBoite(z.rect)),
      })),
    };
  }

  /** Dans une pièce où le joueur pose: il reste des cases, et de quoi poser ce qu'elle débloque. */
  private placeLibre(): void {
    const { esp, r } = this;
    const { cases: voulues, part, gabarits } = r.donnees.regles.place_libre;
    for (const zone of esp.zones) {
      const sa = rectBoite(zone.rect);
      const { cases, libres } = this.casesLibres(sa);
      const dedans = esp.elements.filter((e) => e.couche === 'sol' && pointDans(sa, e.x, e.y));
      const sujet = `zone:${zone.id}`;
      const manques: string[] = [];
      for (const fonction of zone.fonctions) {
        const type = Object.hasOwn(gabarits, fonction) ? gabarits[fonction] : undefined;
        const fiche = type === undefined ? undefined : r.donnees.fiches.get(type);
        if (fiche === undefined) continue;
        const pose = resoudrePose(fiche, r.donnees.familles);
        // La pièce l'a déjà: un meuble de la même famille y est posé.
        if (dedans.some((e) => e.pose.famille !== null && e.pose.famille === pose.famille))
          continue;
        const gabarit: Element = {
          id: `(gabarit ${fiche.id})`,
          type: fiche.id,
          x: -100,
          y: -100,
          rotation: 0,
          on: null,
          condition: null,
          origine: 'joueur',
          fiche,
          pose,
          couche: 'sol',
          boite: boite(-100, -100, fiche.w, fiche.h, 0),
          plein: fiche.solid,
          regarde: null,
        };
        if (this.chercher(gabarit, sa, 4000) === null)
          manques.push(`${fonction}: aucune pose correcte pour un « ${fiche.id} »`);
      }
      const minimum = Math.min(cases, Math.max(voulues, Math.ceil(cases * part - EPS)));
      if (libres < minimum)
        this.dire(
          'place-libre',
          sujet,
          dedans.map((e) => e.id),
          zone.nom,
          `« ${zone.nom} », où le joueur pose ses meubles: ${String(libres)} case(s) libre(s) sur ${String(cases)} (il en faut ${String(minimum)}), ${String(dedans.length)} meuble(s) déjà au sol`,
        );
      if (manques.length > 0)
        this.dire(
          'place-libre',
          `${sujet}:gabarits`,
          [],
          zone.nom,
          `« ${zone.nom} » débloque des meubles qu'on ne peut plus y poser correctement (${manques.join('; ')})`,
        );
    }
  }

  controler(): Rapport {
    const { esp } = this;
    this.sansRegle();
    this.dansLesMurs();
    this.chevauchements();
    this.appuis();
    this.suspendus();
    this.plateaux();
    this.degagements();
    this.portes();
    if (esp.clos) this.marche();
    this.tournes();
    this.voisinages();
    this.fenetres();
    this.fonctions();
    this.placeLibre();

    const ordre = Object.keys(this.r.donnees.regles.regles);
    const rang = (d: Diagnostic): number =>
      (d.gravite === 'erreur' ? 0 : 1000) + ordre.indexOf(d.regle);
    const servies = new Set<ExceptionCoherence>();
    const diagnostics: Diagnostic[] = [];
    const acceptes: Diagnostic[] = [];
    for (const d of this.sortie) {
      const exception = esp.exceptions.find((e) => e.regle === d.regle && e.sujet === d.sujet);
      if (exception === undefined) diagnostics.push(d);
      else {
        servies.add(exception);
        acceptes.push({ ...d, accepte: exception.raison });
      }
    }
    for (const e of esp.exceptions) {
      if (servies.has(e)) continue;
      const reglage = this.r.donnees.regles.regles['exception-inutile'];
      if (reglage.active)
        diagnostics.push({
          regle: 'exception-inutile',
          gravite: reglage.gravite,
          sujet: e.sujet,
          ids: [],
          piece: null,
          message: `l'exception « ${e.regle} » sur « ${e.sujet} » ne sert plus: aucun diagnostic ne lui répond, retire-la du plan`,
        });
    }
    diagnostics.sort((a, b) => rang(a) - rang(b));
    const { pieces, zones } = this.mesures();
    return { id: esp.id, nom: esp.nom, diagnostics, acceptes, pieces, zonesJoueur: zones };
  }
}

/** Contrôle la cohérence d'un intérieur du plan. */
export function controlerInterieur(
  interieur: Interieur,
  donnees: DonneesPose,
  complements: Complements = {},
): Rapport {
  return new Controle(espaceInterieur(interieur, donnees, complements), donnees).controler();
}

function dansPolygone(poly: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let dedans = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] ?? [0, 0];
    const [xj, yj] = poly[j] ?? [0, 0];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

/**
 * Contrôle la cohérence du mobilier d'une zone du dehors: ce qui se juge sans murs ni portes
 * (chevauchements, objets sur leur plateau, sièges tournés vers leur table ou vers ce qu'ils
 * regardent, meubles qui n'ont rien à faire dehors). Les portes des bâtiments se jugent sur la carte:
 * `coherence-portes.ts`. Rend `null` si la zone n'existe pas.
 */
export function controlerDehors(
  plan: PlanSource,
  zone: string,
  donnees: DonneesPose,
): Rapport | null {
  const def = Object.hasOwn(plan.zones.zones, zone) ? plan.zones.zones[zone] : undefined;
  if (def === undefined) return null;
  const bruts = plan.mobilier.meubles
    .filter((m) => dansPolygone(def.poly, m.x, m.y))
    .map((m): Brut => ({
      id: m.id,
      type: m.type,
      modele: m.modele,
      x: m.x,
      y: m.y,
      rotation: m.rotation,
      on: m.on,
      condition: cleCondition(m.quand, m.when, m.jeu?.when),
      origine: 'plan',
      regarde: m.regarde,
    }));
  const esp: Espace = {
    id: zone,
    nom: def.nom,
    dans: 'dehors',
    largeur: plan.lieu.taille.largeur,
    hauteur: plan.lieu.taille.hauteur,
    clos: false,
    plafond: null,
    cloisons: [],
    pieces: [
      {
        nom: def.nom,
        boite: { x0: 0, y0: 0, x1: plan.lieu.taille.largeur, y1: plan.lieu.taille.hauteur },
        fonctions: ['dehors'],
      },
    ],
    // Au dehors, seuls les passages sans bâtiment: une façade garde déjà le devant de sa porte.
    portes: Object.values(plan.interieurs).flatMap((it) =>
      (it.passages ?? [])
        .filter((p) => dansPolygone(def.poly, p.dehors.x, p.dehors.y))
        .map((p): Porte => ({
          id: `passage:${it.id}:${p.id}`,
          dit: `l'ouverture « ${p.id} » de « ${it.id} »`,
          x: p.dehors.x,
          y: p.dehors.y,
          regard: p.dehors.regard,
          ...(p.largeur === undefined ? {} : { largeur: p.largeur }),
        })),
    ),
    passages: [],
    points: [],
    fenetres: [],
    ...elements(bruts, donnees),
    zones: [],
    exceptions: [],
  };
  return new Controle(esp, donnees).controler();
}

/** Nombre de diagnostics par règle et par gravité, dans l'ordre des règles. */
export function compter(
  rapports: readonly Rapport[],
): { regle: Regle; erreurs: number; alertes: number }[] {
  const comptes = new Map<Regle, { erreurs: number; alertes: number }>();
  for (const rapport of rapports)
    for (const d of rapport.diagnostics) {
      const c = comptes.get(d.regle) ?? { erreurs: 0, alertes: 0 };
      if (d.gravite === 'erreur') c.erreurs += 1;
      else c.alertes += 1;
      comptes.set(d.regle, c);
    }
  return [...comptes].map(([regle, c]) => ({ regle, ...c }));
}
