/**
 * Du plan composé et de la carte brute (`plan-vers-lieu.ts`, ADR 0022) aux fichiers du lieu:
 * `carte.json` (sols détaillés, meubles du dehors dont le type existe, points nommés, portes,
 * nœuds des portes et des intérieurs dans le graphe) et `interieurs/<id>.json`. Reprend
 * l'ancien `assembler_lieu.py`, moins sa mémoire des retouches à la main: tout champ du jeu
 * (`when`, `opens`, `says`, `style`, `rugs`, `windows`...) vient maintenant du plan (`jeu`).
 */
import * as v from 'valibot';
import { lockPieces } from '../plan-vers-lieu.ts';
import { galeriesDuPlan, PAS_DE_PORTE } from './bouches.ts';
import { dans, debut } from './geometrie.ts';
import { fautesLargeurs, type Solide } from './largeurs.ts';
import { ErreurPlan, ID_MAX, idJeu, nomsDuPassage, type PlanSource } from './schema.ts';
import type { Contexte } from './source.ts';
import { restesDe, VERROU_TYPE } from './verrous.ts';

const Num = v.number();
const Xy = v.looseObject({ x: Num, y: Num });
const RectCases = v.object({ x: Num, y: Num, w: Num, h: Num });

/** Ce que l'assembleur lit et complète de la carte brute. */
const CarteBrute = v.looseObject({
  width: Num,
  height: Num,
  blocked: v.array(RectCases),
  points: v.record(v.string(), Xy),
  terrain: v.looseObject({ legend: v.array(v.string()), runs: v.array(Num) }),
  locks: v.record(
    v.string(),
    v.looseObject({
      rects: v.array(RectCases),
      look: v.looseObject({
        sites: v.array(
          v.looseObject({
            x: Num,
            y: Num,
            rotation: Num,
            width: Num,
            depth: Num,
            object: v.optional(v.string()),
          }),
        ),
      }),
    }),
  ),
  interests: v.record(v.string(), v.unknown()),
  graph: v.looseObject({
    nodes: v.record(v.string(), Xy),
    edges: v.array(v.looseObject({ a: v.string(), b: v.string() })),
  }),
  buildings: v.record(v.string(), v.looseObject({})),
});

/** La carte ou une pièce, avec ses portes: de quoi mesurer les passages larges. */
const CarteDesPortes = v.object({
  width: Num,
  height: Num,
  blocked: v.array(RectCases),
  doors: v.record(
    v.string(),
    v.object({
      x: Num,
      y: Num,
      facing: v.picklist([0, 1, 2, 3]),
      width: v.exactOptional(Num),
    }),
  ),
});

/** Ce que l'assembleur lit du plan composé. */
const PlanLu = v.looseObject({
  taille: v.looseObject({ hauteur: Num }),
  zones: v.record(v.string(), v.looseObject({ poly: v.array(v.tuple([Num, Num])) })),
  noeuds: v.record(
    v.string(),
    v.looseObject({ x: Num, y: Num, zone: v.string(), dans: v.optional(v.string()) }),
  ),
  aretes: v.array(v.looseObject({ a: v.string(), b: v.string(), verrou: v.nullable(v.string()) })),
  liaisons: v.optional(
    v.array(v.looseObject({ a: v.string(), b: v.string(), verrou: v.nullable(v.string()) })),
  ),
  verrous: v.record(
    v.string(),
    v.looseObject({
      acte: Num,
      sens: v.optional(v.string()),
      obstacle: v.string(),
      modele: v.nullable(v.string()),
      modele_ouvert: v.optional(v.nullable(v.string())),
      sous: v.optional(v.string()),
      pas_encore: v.string(),
    }),
  ),
  batiments: v.array(
    v.looseObject({
      id: v.string(),
      porte: v.nullable(v.tuple([Num, Num])),
      noeud: v.string(),
      gabarit: v.looseObject({ facade_porte: v.optional(v.string()) }),
    }),
  ),
  parcelles: v.array(v.looseObject({ nature: v.optional(v.string()) })),
  ouvrages: v.array(v.looseObject({ tablier: v.optional(v.string()), x: Num, y: Num, r: Num })),
  sols: v.looseObject({
    par_zone: v.record(v.string(), v.string()),
    rects: v.array(v.looseObject({ sol: v.string(), rect: v.tuple([Num, Num, Num, Num]) })),
    taches: v.optional(
      v.array(v.looseObject({ sol: v.string(), poly: v.array(v.tuple([Num, Num])) })),
    ),
  }),
  mobilier: v.array(v.looseObject({ id: v.string() })),
  arbres: v.array(
    v.looseObject({ id: v.string(), type: v.string(), x: Num, y: Num, pourquoi: v.string() }),
  ),
  ressources: v.array(
    v.looseObject({
      id: v.string(),
      nature: v.string(),
      x: v.optional(Num),
      y: v.optional(Num),
      pourquoi: v.string(),
      fiche: v.optional(v.string()),
    }),
  ),
  type_ressource: v.record(v.string(), v.string()),
  peche_lieu: v.array(
    v.looseObject({
      id: v.string(),
      ressource: v.string(),
      ombres: Num,
      table: v.record(v.string(), Num),
    }),
  ),
  points_nommes: v.array(v.looseObject({ id: v.string(), x: Num, y: Num })),
  points_interet: v.array(
    v.looseObject({
      id: v.string(),
      nom: v.string(),
      type: v.string(),
      noeud: v.string(),
      x: Num,
      y: Num,
    }),
  ),
});

const MeubleCompose = v.looseObject({
  id: v.string(),
  type: v.nullable(v.string()),
  modele: v.string(),
  x: Num,
  y: Num,
  rotation: Num,
  on: v.optional(v.string()),
  when: v.optional(v.array(v.unknown())),
  pourquoi: v.optional(v.string()),
});
interface Objet {
  id: string;
  type: string;
  x: number;
  y: number;
  rotation: number;
  [champ: string]: unknown;
}
interface Position {
  x: number;
  y: number;
}
type Piece = Record<string, unknown> & {
  id: string;
  width: number;
  height: number;
  at: Position;
  blocked: { x: number; y: number; w: number; h: number }[];
  points: Record<string, Position>;
  objects: Objet[];
};

export interface Assemblage {
  readonly carte: Readonly<Record<string, unknown>>;
  /** Les pièces, par identifiant du jeu. */
  readonly interieurs: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
  /** Proposition pour le champ `fishing` de `lieu.json`: un rectangle d'eau par coin de pêche. */
  readonly peche: readonly unknown[];
  /** Points déplacés sur la case libre la plus proche (« id (où) »). */
  readonly deplaces: readonly string[];
  /** Modèles à créer: les objets du plan sans type de meuble, absents de la carte. */
  readonly manquants: ReadonlyMap<string, readonly string[]>;
  /** Verrous qui se contournent à pied sur la grille. */
  readonly erreurs: readonly string[];
}

const SENS_DEHORS: Readonly<Record<string, number>> = { sud: 0, est: 1, nord: 2, ouest: 3 };
/** Les premiers codes de la légende sont ceux de `plan-vers-lieu.ts`; les sols s'ajoutent après. */
const CODES_DE_BASE = 14;
/** Longueur maximale d'une note `pourquoi` dans les fichiers du jeu. */
const NOTE_MAX = 400;

/** Ce qu'un meuble du plan donne à l'objet du jeu, quel que soit son fichier. */
interface Pose {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly on?: string | undefined;
  readonly when?: readonly unknown[] | undefined;
}

function objet(m: Pose, type: string, plus: Readonly<Record<string, unknown>>): Objet {
  return {
    id: m.id,
    type,
    x: m.x,
    y: m.y,
    rotation: m.rotation,
    ...(m.on === undefined ? {} : { on: m.on }),
    ...(m.when === undefined ? {} : { when: m.when }),
    ...plus,
  };
}

export function assembler(
  planCompose: unknown,
  src: PlanSource,
  carteBrute: unknown,
  ctx: Contexte,
): Assemblage {
  const plan = v.parse(PlanLu, planCompose);
  // La carte brute est complétée sur place: copie profonde, sans rien de partagé avec l'appelant.
  const carteLibre = JSON.parse(JSON.stringify(carteBrute)) as Record<string, unknown>;
  v.parse(CarteBrute, carteLibre);
  // La copie vient de passer le schéma, qui ne transforme rien.
  const carte = carteLibre as v.InferOutput<typeof CarteBrute>;
  const W = carte.width;
  const H = plan.taille.hauteur;
  const manquants = new Map<string, string[]>();
  // Un meuble écarté ne l'est que si son modèle reste à créer: livré au catalogue, il ne lui
  // manque qu'un type, et l'écarter en silence viderait le lieu (constat C76).
  const oublies: string[] = [];
  const manque = (ou: string, type: string | null, modele: string, id: string): void => {
    if (ctx.decors?.has(modele) !== true) {
      manquants.set(modele, [...(manquants.get(modele) ?? []), id]);
      return;
    }
    const fiches = [...ctx.meubles].filter(([, f]) => f.model === modele).map(([nom]) => nom);
    const ecrit = type === null ? 'sans type' : `type « ${type} » sans fiche`;
    const remede =
      fiches.length === 0
        ? 'aucune fiche ne l’emploie, crée-la dans donnees/commun/meubles/'
        : `donne-lui l’un de ces types: ${fiches.map((nom) => `« ${nom} »`).join(', ')}`;
    oublies.push(
      `${ou}: « ${id} »: ${ecrit}, alors que son modèle « ${modele} » est livré au catalogue des décors; ${remede}`,
    );
  };
  const typeConnu = (type: string | null): type is string => type !== null && ctx.meubles.has(type);

  // ---- sols: codes ajoutés au bout de la légende
  const legende = carte.terrain.legend;
  const codes: number[] = [];
  for (let i = 0; i + 1 < carte.terrain.runs.length; i += 2) {
    const code = carte.terrain.runs[i] ?? 0;
    for (let k = carte.terrain.runs[i + 1] ?? 0; k > 0; k--) codes.push(code);
  }
  const code = (nom: string): number => {
    if (!legende.includes(nom)) legende.push(nom);
    return legende.indexOf(nom);
  };
  const herbe = legende.indexOf('herbe');
  const champ = legende.indexOf('champ');
  const zones = Object.entries(plan.zones);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (codes[i] !== herbe) continue;
      for (const [id, zone] of zones)
        if (dans(zone.poly, x + 0.5, y + 0.5)) {
          const sol = plan.sols.par_zone[id];
          if (sol === undefined)
            throw new ErreurPlan([`dehors/sols.json: par_zone: aucun sol pour la zone « ${id} »`]);
          codes[i] = code(sol);
          break;
        }
    }
  // Les parcelles gardent la nature que l'outil leur donne (place, cimetière, labour...): le rendu
  // en tire leur aspect. Seules l'herbe des zones et les surfaces particulières reçoivent un sol.
  const natures = new Set(
    plan.parcelles.flatMap((p) => (p.nature === undefined ? [] : [idJeu(p.nature)])),
  );
  const modifiables = new Set([
    herbe,
    champ,
    ...legende
      .slice(CODES_DE_BASE)
      .filter((sol) => !natures.has(sol))
      .map((sol) => legende.indexOf(sol)),
  ]);
  // Une lisière repeinte reste un mur: il lui faut quelque chose à voir (palissade, portail, grille).
  const effacees = new Set<number>();
  const occupees = new Set<number>();
  const peindre = (
    sol: string,
    [rx, ry, rw, rh]: readonly [number, number, number, number],
    dedans: (x: number, y: number) => boolean = () => true,
  ): void => {
    for (let y = Math.max(0, Math.trunc(ry)); y < Math.min(H, Math.trunc(ry + rh + 0.999)); y++)
      for (let x = Math.max(0, Math.trunc(rx)); x < Math.min(W, Math.trunc(rx + rw + 0.999)); x++)
        if (
          rx <= x + 0.5 &&
          x + 0.5 < rx + rw &&
          ry <= y + 0.5 &&
          y + 0.5 < ry + rh &&
          dedans(x + 0.5, y + 0.5) &&
          modifiables.has(codes[y * W + x] ?? -1)
        ) {
          if (legende[codes[y * W + x] ?? -1]?.startsWith('lisiere-') === true)
            effacees.add(y * W + x);
          codes[y * W + x] = code(sol);
        }
  };
  for (const { sol, rect } of plan.sols.rects) peindre(sol, rect);
  for (const { sol, poly } of plan.sols.taches ?? []) {
    const [xs, ys] = [poly.map(([x]) => x), poly.map(([, y]) => y)];
    const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
    const cadre = [x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0] as const;
    peindre(sol, cadre, (x, y) => dans(poly, x, y));
  }
  for (const m of src.mobilier.meubles) {
    const fiche = m.type === null ? undefined : ctx.meubles.get(m.type);
    // Un meuble qui part à certaines heures laisse le mur nu.
    if (fiche?.solid !== true || m.quand !== undefined) continue;
    const [w, h] = m.rotation % 2 === 1 ? [fiche.h, fiche.w] : [fiche.w, fiche.h];
    for (let y = Math.floor(m.y - h / 2 + 0.5); y + 0.5 <= m.y + h / 2; y++)
      for (let x = Math.floor(m.x - w / 2 + 0.5); x + 0.5 <= m.x + w / 2; x++)
        occupees.add(y * W + x);
  }
  // Seules comptent celles que l'on touche à pied: pas le fond d'une cour fermée.
  if (effacees.size > 0) {
    const pleines = new Set(occupees);
    for (const r of carte.blocked)
      for (let y = r.y; y < r.y + r.h; y++)
        for (let x = r.x; x < r.x + r.w; x++) pleines.add(y * W + x);
    const atteintes = new Set<number>();
    const pile = Object.values(plan.noeuds)
      .filter((n) => n.dans === undefined)
      .map((n) => Math.floor(n.y) * W + Math.floor(n.x))
      .filter((i) => !pleines.has(i));
    const touchees = new Set<number>();
    for (let i = pile.pop(); i !== undefined; i = pile.pop()) {
      if (atteintes.has(i)) continue;
      atteintes.add(i);
      const x = i % W;
      for (const k of [x > 0 ? i - 1 : i, x < W - 1 ? i + 1 : i, i - W, i + W]) {
        if (effacees.has(k)) touchees.add(k);
        if (k >= 0 && k < W * H && !pleines.has(k) && !atteintes.has(k)) pile.push(k);
      }
    }
    for (const i of effacees) if (occupees.has(i) || !touchees.has(i)) effacees.delete(i);
  }
  const nues = [...effacees].map((i) => `(${String(i % W)}; ${String(Math.floor(i / W))})`);
  const lisieresNues =
    nues.length === 0
      ? []
      : [
          `dehors/sols.json: ${String(nues.length)} case(s) de lisière repeintes par « rects » sans rien de posé dessus: un mur que l'on ne voit pas, dont ${nues.slice(0, 4).join(', ')}`,
        ];
  // Tablier des ouvrages (`tablier` du plan): leurs cases d'eau franchissables, que l'outil du
  // plan peint en `ouvrage` (des planches), prennent la nature choisie (le gué de dalles). Seule
  // la nature du sol change: la marche et les collisions restent celles de l'outil.
  const planches = legende.indexOf('ouvrage');
  for (const o of plan.ouvrages) {
    if (o.tablier === undefined || planches < 0) continue;
    const tablier = code(idJeu(o.tablier));
    for (
      let y = Math.max(0, Math.floor(o.y - o.r));
      y <= Math.min(H - 1, Math.ceil(o.y + o.r));
      y++
    )
      for (
        let x = Math.max(0, Math.floor(o.x - o.r));
        x <= Math.min(W - 1, Math.ceil(o.x + o.r));
        x++
      )
        if (Math.hypot(x + 0.5 - o.x, y + 0.5 - o.y) <= o.r && codes[y * W + x] === planches)
          codes[y * W + x] = tablier;
  }
  // Sous l'obstacle d'un verrou posé sur un ouvrage (`sous` du verrou): le tablier cède la place
  // à ce que le modèle ne montre pas (l'eau vive du gué emporté, le vide sous les poutres). Seule
  // la nature du sol change, comme pour le tablier. Tant que le modèle fermé ou celui des restes
  // attend l'artiste, le tablier reste: la barrière de repli le barre, et une fois levé on
  // marche sur un tablier dessiné, pas sur l'eau. Un verrou sans modèle (le gué emporté) n'a
  // rien à attendre: sa nature (`gue-emporte`) dessine elle-même la brèche, et la refermera.
  const livre = (modele: string | null): boolean =>
    modele !== null && (ctx.decors === undefined || ctx.decors.has(modele));
  const tabliers = new Set(
    [
      planches,
      ...plan.ouvrages.map((o) => (o.tablier === undefined ? -1 : code(idJeu(o.tablier)))),
    ].filter((c) => c >= 0),
  );
  for (const [id, verrou] of Object.entries(plan.verrous)) {
    if (verrou.sous === undefined) continue;
    // Sans modèle (`modele: null`), l'obstacle est le sol lui-même: sa nature se pose toujours.
    if (verrou.modele !== null) {
      const ouvert =
        verrou.modele_ouvert === undefined ? restesDe(verrou.modele) : verrou.modele_ouvert;
      if (!livre(verrou.modele) || !livre(ouvert)) continue;
    }
    const sous = code(idJeu(verrou.sous));
    for (const r of carte.locks[idJeu(id)]?.rects ?? [])
      for (let y = Math.max(0, r.y); y < Math.min(H, r.y + r.h); y++)
        for (let x = Math.max(0, r.x); x < Math.min(W, r.x + r.w); x++)
          if (tabliers.has(codes[y * W + x] ?? -1)) codes[y * W + x] = sous;
  }
  const runs: number[] = [];
  for (const c of codes) {
    if (runs.length > 0 && runs.at(-2) === c) runs[runs.length - 1] = (runs.at(-1) ?? 0) + 1;
    else runs.push(c, 1);
  }
  carte.terrain.runs = runs;

  // ---- objets du dehors (types existants seulement)
  const jeuDehors = new Map(src.mobilier.meubles.map((m) => [m.id, m.jeu ?? {}]));
  const objets: Objet[] = [];
  for (const brut of plan.mobilier) {
    const m = v.parse(MeubleCompose, brut);
    if (typeConnu(m.type))
      objets.push(
        objet(m, m.type, {
          pourquoi: debut(m.pourquoi ?? '', NOTE_MAX),
          ...jeuDehors.get(m.id),
        }),
      );
    else manque('dehors/mobilier.json', m.type, m.modele, m.id);
  }
  for (const a of plan.arbres) {
    if (typeConnu(a.type))
      objets.push({
        id: a.id,
        type: a.type,
        x: a.x,
        y: a.y,
        rotation: 0,
        pourquoi: debut(a.pourquoi, NOTE_MAX),
      });
    else manque('dehors/nature.json', a.type, a.type, a.id);
  }
  for (const r of plan.ressources) {
    const type = plan.type_ressource[r.nature];
    if (type === undefined || !typeConnu(type) || r.x === undefined || r.y === undefined) continue;
    objets.push({
      id: idJeu(r.id),
      type,
      x: r.x,
      y: r.y,
      rotation: 0,
      // Un coin qui a sa fiche de ressource la porte: sa table remplace celle du type.
      ...(r.fiche === undefined ? {} : { resource: r.fiche }),
      pourquoi: debut(r.pourquoi, NOTE_MAX),
    });
  }
  if (Object.keys(plan.verrous).length > 0 && !ctx.meubles.has(VERROU_TYPE))
    throw new ErreurPlan([
      `fiche de meuble « ${VERROU_TYPE} » introuvable (donnees/commun/meubles/)`,
    ]);
  for (const [id, verrou] of Object.entries(plan.verrous)) {
    const lock = carte.locks[idJeu(id)];
    if (lock === undefined) throw new ErreurPlan([`verrou « ${id} » absent de la carte brute`]);
    // L'obstacle visible: les tronçons nommés par la carte brute (`lockPieces`), objets à brique
    // `passage` (la touche d'action y dit « pas encore »), visés de n'importe quel bout.
    for (const piece of lockPieces(idJeu(id), lock.look.sites))
      objets.push({
        id: piece.id,
        type: VERROU_TYPE,
        x: piece.x,
        y: piece.y,
        rotation: piece.rotation,
        pourquoi: debut(
          `${verrou.obstacle}: en travers du passage, fermé jusqu'à l'acte ${String(verrou.acte)}`,
          NOTE_MAX,
        ),
      });
    // La phrase « pas encore » montrée par la touche d'action tant que le verrou est fermé.
    lock.says = verrou.pas_encore;
  }
  carte.objects = objets;

  // ---- coins de pêche: le plus grand rectangle d'eau (8 x 5 au plus) près de chaque coin
  const eau = legende.indexOf('eau');
  const peche: unknown[] = [];
  for (const coin of plan.peche_lieu) {
    const r = plan.ressources.find((item) => item.id === coin.ressource);
    if (r?.x === undefined || r.y === undefined)
      throw new ErreurPlan([
        `dehors/nature.json: coin de pêche « ${coin.id} »: ressource « ${coin.ressource} » sans position`,
      ]);
    let best: { aire: number; d: number; area: Record<string, number> } | null = null;
    for (let w = 8; w > 2; w--)
      for (let h = 5; h > 1; h--)
        for (let y0 = Math.trunc(r.y) - 7; y0 < Math.trunc(r.y) + 3; y0++)
          for (let x0 = Math.trunc(r.x) - 7; x0 < Math.trunc(r.x) + 3; x0++) {
            if (x0 < 0 || y0 < 0 || x0 + w > W || y0 + h > H) continue;
            let plein = true;
            for (let j = 0; j < h && plein; j++)
              for (let i = 0; i < w && plein; i++)
                if (codes[(y0 + j) * W + x0 + i] !== eau) plein = false;
            if (!plein) continue;
            const d = Math.abs(x0 + w / 2 - r.x) + Math.abs(y0 + h / 2 - r.y);
            if (best === null || w * h > best.aire || (w * h === best.aire && d < best.d))
              best = { aire: w * h, d, area: { x: x0, y: y0, w, h } };
          }
    if (best === null)
      throw new ErreurPlan([
        `dehors/nature.json: coin de pêche « ${coin.id} »: aucune eau près de (${r.x}, ${r.y})`,
      ]);
    peche.push({
      id: coin.id,
      area: best.area,
      shadows: coin.ombres,
      table: Object.entries(coin.table).map(([prise, poids]) => ({ catch: prise, weight: poids })),
    });
  }

  // ---- points nommés et coins de ressources
  const pts = carte.points;
  for (const p of plan.points_nommes) pts[p.id] = { x: p.x, y: p.y };
  for (const r of plan.ressources)
    if (r.x !== undefined && r.y !== undefined) pts[idJeu(r.id)] = { x: r.x, y: r.y };

  // ---- intérieurs, portes, graphe
  const noeuds = carte.graph.nodes;
  const aretes = carte.graph.edges;
  const arete = (a: string, b: string, kind: string): void => {
    aretes.push({ a, b, kind, lock: null });
  };
  const portes: Record<string, unknown> = {};
  const pieces = new Map<string, Piece>();
  for (const it of Object.values(src.interieurs)) {
    const iid = idJeu(it.id);
    const at = { x: it.annexe.x, y: it.annexe.y };
    const { style, ...autres } = it.jeu ?? {};
    const room: Piece = {
      schema: 1,
      id: iid,
      name: it.nom.slice(0, 1).toUpperCase() + it.nom.slice(1),
      ...(style === undefined ? {} : { style }),
      width: it.largeur,
      height: it.hauteur,
      // De plain-pied par défaut: seul un étage ou une cave l'écrit (baies allumées au rendu).
      ...(it.niveau === 0 ? {} : { level: it.niveau }),
      at,
      blocked: it.cloisons.map(([x, y, w, h]) => ({ x, y, w, h })),
      // Les cloisons maçonnées: pleines comme les autres pour la simulation, dessinées en massif.
      ...(it.cloisons.some((c) => c[4] === 'massif')
        ? {
            masonry: it.cloisons
              .filter((c) => c[4] === 'massif')
              .map(([x, y, w, h]) => ({ x, y, w, h })),
          }
        : {}),
      points: {},
      objects: [],
      doors: {},
      pourquoi: debut(it.note, NOTE_MAX),
      ...autres,
    };
    const doors: Record<string, unknown> = {};
    room.doors = doors;
    for (const m of it.meubles) {
      // Comme au dehors, l'objet fabriqué garde sa note de placement (le moteur l'ignore, `pnpm pourquoi` la lit).
      if (typeConnu(m.type))
        room.objects.push(objet(m, m.type, { pourquoi: debut(m.pourquoi, NOTE_MAX), ...m.jeu }));
      else manque(`interieurs/${it.id}.json`, m.type, m.modele ?? String(m.type), m.id);
    }
    let entree: string | null = null;
    if (it.porte !== null) {
      const b = plan.batiments.find((item) => item.id === it.batiment);
      const facade = b?.gabarit.facade_porte;
      const pas = facade === undefined ? undefined : PAS_DE_PORTE[facade];
      if (b === undefined || b.porte === null || facade === undefined || pas === undefined)
        throw new ErreurPlan([
          `interieurs/${it.id}.json: porte vers le dehors, mais le bâtiment « ${it.batiment} » n'a pas de porte`,
        ]);
      const dehors = {
        x: Math.trunc(b.porte[0] + pas[0]) + 0.5,
        y: Math.trunc(b.porte[1] + pas[1]) + 0.5,
      };
      const propre = it.niveau === 0 && iid === idJeu(b.id);
      const idDehors = `porte-${idJeu(b.id)}${propre ? '' : `-${iid}`}`.slice(0, ID_MAX);
      const idDedans = `${iid}-porte`;
      portes[idDehors] = {
        ...dehors,
        facing: SENS_DEHORS[facade],
        to: idDedans,
        ...it.porte.jeu_dehors,
      };
      doors[idDedans] = {
        x: it.porte.x,
        y: it.porte.y,
        facing: it.porte.regard,
        to: idDehors,
        ...it.porte.jeu,
      };
      noeuds[idDehors] = { ...dehors };
      noeuds[idDedans] = { x: at.x + it.porte.x, y: at.y + it.porte.y };
      arete(idJeu(b.noeud), idDehors, 'chemin');
      arete(idDehors, idDedans, 'porte');
      entree = idDedans;
    }
    for (const e of it.escaliers) {
      const vers = idJeu(e.vers);
      const ici = `${iid}-esc-${vers}`.slice(0, ID_MAX);
      const autre = `${vers}-esc-${iid}`.slice(0, ID_MAX);
      doors[ici] = { x: e.x, y: e.y, facing: e.regard, to: autre, ...e.jeu };
      noeuds[ici] = { x: at.x + e.x, y: at.y + e.y };
      if (entree === null) entree = ici;
      else if (ici !== entree) arete(entree, ici, 'interieur');
      // Chaque escalier relie deux niveaux: l'arête s'écrit une fois, depuis le premier des deux.
      if (iid < vers) arete(ici, autre, 'porte');
    }
    for (const p of it.passages ?? []) {
      const { ici, dehors } = nomsDuPassage(iid, p.id);
      const verrou = p.verrou === undefined ? undefined : plan.verrous[p.verrou];
      const commun = {
        ...(p.largeur === undefined ? {} : { width: p.largeur }),
        // Fermé, il l'est des deux côtés: une galerie se prend dans les deux sens.
        ...(p.verrou === undefined || verrou === undefined
          ? {}
          : {
              opens: [
                {
                  type: 'remembered',
                  key: `${src.lieu.id}.verrou.${idJeu(p.verrou)}`,
                  equals: true,
                },
              ],
              says: p.refus ?? verrou.pas_encore,
            }),
      };
      portes[dehors] = {
        x: p.dehors.x,
        y: p.dehors.y,
        facing: p.dehors.regard,
        to: ici,
        ...commun,
      };
      doors[ici] = {
        x: p.x,
        y: p.y,
        facing: p.regard,
        to: dehors,
        ...(p.objet === undefined ? {} : { object: p.objet }),
        ...commun,
      };
      noeuds[dehors] = { x: p.dehors.x, y: p.dehors.y };
      noeuds[ici] = { x: at.x + p.x, y: at.y + p.y };
      const lock = p.verrou === undefined ? null : idJeu(p.verrou);
      arete(idJeu(p.noeud), dehors, 'chemin');
      aretes.push({ a: dehors, b: ici, kind: 'porte', lock });
      if (entree === null) entree = ici;
      else arete(entree, ici, 'interieur');
    }
    for (const p of it.points) {
      room.points[p.id] = { x: p.x, y: p.y };
      noeuds[p.id] = { x: at.x + p.x, y: at.y + p.y };
      if (entree !== null) arete(entree, p.id, 'interieur');
    }
    pieces.set(iid, room);
  }
  if (oublies.length > 0) throw new ErreurPlan(oublies);
  carte.doors = portes;
  if (src.zones.musique !== undefined)
    carte.musicZones = src.zones.musique.map(({ nom, poly }) => ({ name: nom, polygon: poly }));
  // Les points d'intérêt des nœuds souterrains: leur place sur la colline, leur nœud dans la pièce.
  for (const p of plan.points_interet)
    if (plan.noeuds[p.noeud]?.dans !== undefined)
      carte.interests[idJeu(p.id)] = {
        name: p.nom,
        kind: idJeu(p.type),
        node: idJeu(p.noeud),
        x: p.x,
        y: p.y,
      };
  // Le bâtiment nomme son intérieur de plain-pied.
  for (const it of Object.values(src.interieurs))
    if (it.niveau === 0 && it.batiment !== null) {
      const building = carte.buildings[idJeu(it.batiment)];
      if (building !== undefined) building.interior = idJeu(it.id);
    }

  // ---- un point se tient sur une case libre: le siège devant le banc, le pêcheur sur la berge
  const occupation = (
    w: number,
    h: number,
    rects: readonly { x: number; y: number; w: number; h: number }[],
    objs: readonly Objet[],
  ): Uint8Array => {
    const occ = new Uint8Array(w * h);
    for (const r of rects)
      for (let y = Math.max(0, r.y); y < Math.min(h, r.y + r.h); y++)
        for (let x = Math.max(0, r.x); x < Math.min(w, r.x + r.w); x++) occ[y * w + x] = 1;
    for (const o of objs) {
      const fiche = ctx.meubles.get(o.type);
      if (fiche?.solid !== true) continue;
      const tourne = o.rotation === 1 || o.rotation === 3;
      const ow = tourne ? fiche.h : fiche.w;
      const oh = tourne ? fiche.w : fiche.h;
      for (let y = Math.trunc(o.y - oh / 2 + 0.01); y <= Math.trunc(o.y + oh / 2 - 0.01); y++)
        for (let x = Math.trunc(o.x - ow / 2 + 0.01); x <= Math.trunc(o.x + ow / 2 - 0.01); x++)
          if (x >= 0 && x < w && y >= 0 && y < h) occ[y * w + x] = 1;
    }
    return occ;
  };
  const deplaces: string[] = [];
  const degager = (
    points: Record<string, Position>,
    occ: Uint8Array,
    w: number,
    h: number,
    ou: string,
  ): void => {
    for (const [id, p] of Object.entries(points)) {
      const cx = Math.trunc(p.x);
      const cy = Math.trunc(p.y);
      if (cx >= 0 && cx < w && cy >= 0 && cy < h && occ[cy * w + cx] === 0) continue;
      let best: { d: number; x: number; y: number } | null = null;
      for (let r = 1; r < 7 && best === null; r++)
        for (let y = cy - r; y <= cy + r; y++)
          for (let x = cx - r; x <= cx + r; x++) {
            if (x < 0 || x >= w || y < 0 || y >= h || occ[y * w + x] !== 0) continue;
            const d = (x + 0.5 - p.x) ** 2 + (y + 0.5 - p.y) ** 2;
            if (best === null || d < best.d) best = { d, x, y };
          }
      if (best === null)
        throw new ErreurPlan([`point « ${id} » (${ou}): aucune case libre à moins de 6 m`]);
      p.x = best.x + 0.5;
      p.y = best.y + 0.5;
      deplaces.push(`${id} (${ou})`);
    }
  };
  degager(pts, occupation(W, carte.height, carte.blocked, objets), W, H, 'dehors');
  const tries = [...pieces.values()].sort((a, b) =>
    `${a.id}.json` < `${b.id}.json` ? -1 : `${a.id}.json` > `${b.id}.json` ? 1 : 0,
  );
  for (const room of tries) {
    degager(
      room.points,
      occupation(room.width, room.height, room.blocked, room.objects),
      room.width,
      room.height,
      room.id,
    );
    for (const [id, p] of Object.entries(room.points))
      noeuds[id] = { x: room.at.x + p.x, y: room.at.y + p.y };
  }
  for (const [id, p] of Object.entries(pts))
    if (Object.hasOwn(noeuds, id)) noeuds[id] = { x: p.x, y: p.y };

  return {
    carte: carteLibre,
    interieurs: pieces,
    peche,
    deplaces,
    manquants,
    erreurs: [
      ...lisieresNues,
      ...galeriesGardees(src, plan),
      ...eprouverVerrous(src, plan, carte),
      ...fautesLargeurs('carte.json', {
        ...v.parse(CarteDesPortes, carte),
        solids: solides(objets, ctx),
      }),
      ...tries.flatMap((room) =>
        fautesLargeurs(`interieurs/${room.id}.json`, {
          ...v.parse(CarteDesPortes, room),
          solids: solides(room.objects, ctx),
        }),
      ),
    ],
  };
}

/** Emprises au sol des meubles que l'on ne traverse pas. */
function solides(objets: readonly Objet[], ctx: Contexte): Solide[] {
  return objets.flatMap((o) => {
    const fiche = ctx.meubles.get(o.type);
    if (fiche?.solid !== true) return [];
    const [w, h] = o.rotation % 2 === 1 ? [fiche.h, fiche.w] : [fiche.w, fiche.h];
    return [{ id: o.id, x: o.x - w / 2, y: o.y - h / 2, w, h }];
  });
}

/** Conditions qui reviennent chaque jour ou chaque semaine: fermée à une heure, ouverte à une autre. */
const HORAIRES = new Set(['time_is', 'weekday_is']);

function estUnHoraire(condition: unknown): boolean {
  if (typeof condition !== 'object' || condition === null || !('type' in condition)) return false;
  if ('conditions' in condition && Array.isArray(condition.conditions))
    return condition.conditions.every(estUnHoraire);
  if ('condition' in condition) return estUnHoraire(condition.condition);
  return typeof condition.type === 'string' && HORAIRES.has(condition.type);
}

/**
 * Les galeries à deux sorties qu'une condition d'histoire (`opens` d'un escalier ou d'une porte) peut
 * tenir fermées: les contrôles d'accès, qui ne lisent que le `verrou` des passages, les croiraient
 * ouvertes. Des heures écrites (`time_is`, `weekday_is`) ne la ferment pas pour de bon: acceptées. Un
 * commerce (`shop`) est refusé: il reste fermé jour et nuit tant que son commerçant n'est pas arrivé.
 */
function galeriesGardees(
  src: PlanSource,
  plan: Pick<v.InferOutput<typeof PlanLu>, 'batiments'>,
): string[] {
  const garde = (jeu: Readonly<Record<string, unknown>> | undefined): boolean => {
    const opens = jeu?.opens;
    return opens !== undefined && !(Array.isArray(opens) && opens.every(estUnHoraire));
  };
  return galeriesDuPlan(Object.values(src.interieurs), plan.batiments).flatMap(({ pieces }) =>
    pieces.flatMap((id) => {
      const it = src.interieurs[id];
      if (it === undefined) return [];
      const fautes: string[] = [];
      const lire = (quoi: string, jeu: Readonly<Record<string, unknown>> | undefined): void => {
        const ou = `interieurs/${id}.json: ${quoi}`;
        const galerie = `dans une galerie à deux sorties (${pieces.join(', ')})`;
        if (garde(jeu))
          fautes.push(
            `${ou} attend un fait d'histoire (« opens ») ${galerie}: les contrôles d'accès ne le lisent pas; retire « opens » et mets un « verrou » sur le passage à fermer`,
          );
        if (jeu?.shop !== undefined)
          fautes.push(
            `${ou} suit un commerce (« shop ») ${galerie}: il reste fermé tant que son commerçant n'est pas arrivé; écris ses heures en « opens » (« time_is », « weekday_is »), ou retire l'autre sortie`,
          );
      };
      for (const e of it.escaliers) lire(`l'escalier vers « ${e.vers} »`, e.jeu);
      lire('la porte, du dedans,', it.porte?.jeu);
      lire('la porte, du dehors,', it.porte?.jeu_dehors);
      return fautes;
    }),
  );
}

/**
 * Pour chaque verrou fermé (avec ceux des actes suivants et les raccourcis): le graphe dit quels
 * nœuds restent fermés; la marche sur la grille ne doit pas les atteindre depuis le quai. Les
 * liaisons (le tram) comptent des deux côtés: elles mènent d'un arrêt atteint à l'autre.
 */
function eprouverVerrous(
  src: PlanSource,
  plan: v.InferOutput<typeof PlanLu>,
  carte: v.InferOutput<typeof CarteBrute>,
): string[] {
  const W = carte.width;
  const H = plan.taille.hauteur;
  const quai = plan.noeuds.quai;
  if (quai === undefined) return [];
  const plein = new Uint8Array(W * H);
  for (const r of carte.blocked)
    for (let y = r.y; y < Math.min(H, r.y + r.h); y++)
      for (let x = r.x; x < r.x + r.w; x++) plein[y * W + x] = 1;
  const erreurs: string[] = [];
  const passees = galeriesDuPlan(Object.values(src.interieurs), plan.batiments);
  for (const [id, verrou] of Object.entries(plan.verrous)) {
    const fermes = new Set(
      Object.entries(plan.verrous)
        .filter(([k, w]) => k === id || w.acte > verrou.acte || w.sens === 'raccourci')
        .map(([k]) => k),
    );
    const voisins = new Map<string, string[]>(Object.keys(plan.noeuds).map((k) => [k, []]));
    for (const a of plan.aretes) {
      if (a.verrou !== null && fermes.has(a.verrou)) continue;
      voisins.get(a.a)?.push(a.b);
      voisins.get(a.b)?.push(a.a);
    }
    const liaisons = (plan.liaisons ?? []).filter(
      (l) => l.verrou === null || !fermes.has(l.verrou),
    );
    for (const l of liaisons) {
      voisins.get(l.a)?.push(l.b);
      voisins.get(l.b)?.push(l.a);
    }
    const vus = new Set(['quai']);
    const pile = ['quai'];
    for (let u = pile.pop(); u !== undefined; u = pile.pop())
      for (const w of voisins.get(u) ?? [])
        if (!vus.has(w)) {
          vus.add(w);
          pile.push(w);
        }
    const bloque = Uint8Array.from(plein);
    for (const k of fermes)
      for (const r of carte.locks[idJeu(k)]?.rects ?? [])
        for (let y = Math.max(0, r.y); y < Math.min(H, r.y + r.h); y++)
          for (let x = Math.max(0, r.x); x < Math.min(W, r.x + r.w); x++) bloque[y * W + x] = 1;
    const caseDe = (id: string): number => {
      const n = plan.noeuds[id];
      return n === undefined ? -1 : Math.trunc(n.y) * W + Math.trunc(n.x);
    };
    const atteint = new Uint8Array(W * H);
    const marcher = (depart: number): void => {
      atteint[depart] = 1;
      const cases = [depart];
      for (let i = cases.pop(); i !== undefined; i = cases.pop()) {
        const x = i % W;
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W])
          if (j >= 0 && j < W * H && atteint[j] === 0 && bloque[j] === 0) {
            atteint[j] = 1;
            cases.push(j);
          }
      }
    };
    marcher(caseDe('quai'));
    // Les bouches d'un même groupe de pièces se rejoignent: en atteindre une mène aux autres.
    const galeries = passees.map(({ bouches }) =>
      bouches
        .filter((b) => b.verrou === null || !fermes.has(b.verrou))
        .map((b) => Math.trunc(b.y) * W + Math.trunc(b.x)),
    );
    // Le tram mène d'un arrêt atteint à l'autre: la grille repart de là, jusqu'à stabilité.
    for (let gagne = true; gagne;) {
      gagne = false;
      for (const l of liaisons) {
        const [a, b] = [caseDe(l.a), caseDe(l.b)];
        if (atteint[a] === atteint[b]) continue;
        const autre = atteint[a] === 1 ? b : a;
        if (bloque[autre] === 1) continue;
        marcher(autre);
        gagne = true;
      }
      for (const cases of galeries) {
        if (!cases.some((i) => atteint[i] === 1)) continue;
        for (const i of cases)
          if (atteint[i] === 0 && bloque[i] === 0) {
            marcher(i);
            gagne = true;
          }
      }
    }
    for (const [k, n] of Object.entries(plan.noeuds))
      if (
        n.dans === undefined &&
        !vus.has(k) &&
        atteint[Math.trunc(n.y) * W + Math.trunc(n.x)] === 1
      )
        erreurs.push(
          `verrou ${id} fermé: le nœud ${k} (zone ${n.zone}) est atteint à pied par la grille, le verrou se contourne`,
        );
  }
  return erreurs;
}
