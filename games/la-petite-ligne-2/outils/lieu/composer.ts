/**
 * Du plan en données au plan composé (`donnees/lieux/<lieu>/plan.json`, format `plan-de-lieu`):
 * les fichiers du plan réunis, plus tout ce qui se calcule: surfaces des zones, longueurs des
 * sentiers de quête, distances entre points clés, densité des points d'intérêt, lisières habillées,
 * gabarit des bâtiments, modèle des meubles. Le jeu (carte du carnet), `plan-vers-lieu.ts`, les
 * contrôles et les dessins lisent ce plan composé; personne ne le retouche.
 */
import { enLigne } from './format.ts';
import { formeRepere, formeVille } from './immeubles.ts';
import { aire, arrondi, dans, somme, type Point } from './geometrie.ts';
import { ErreurPlan, type Interieur, type MeubleDehors, type PlanSource } from './schema.ts';
import type { Contexte } from './source.ts';

export type PlanCompose = Readonly<Record<string, unknown>>;

/** Longueur d'un tronçon de lisière (m): le contour d'une zone est découpé à ce pas. */
const PAS_BORDURE = 4;
/** Pas d'échantillonnage du réseau pour la densité des points d'intérêt (m). */
const PAS_DENSITE = 5;

type Graphe = ReadonlyMap<string, readonly (readonly [string, number])[]>;

function plusCourts(
  graphe: Graphe,
  sources: readonly string[],
): { d: Map<string, number>; prev: Map<string, string> } {
  const d = new Map<string, number>(sources.map((s) => [s, 0]));
  const prev = new Map<string, string>();
  const queue: [number, string][] = sources.map((s) => [0, s]);
  while (queue.length > 0) {
    // Le plus proche d'abord; à distance égale, l'identifiant le plus petit (ordre d'un tas de couples).
    let best = 0;
    for (let i = 1; i < queue.length; i++) {
      const a = queue[i];
      const b = queue[best];
      if (a !== undefined && b !== undefined && (a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])))
        best = i;
    }
    const [entry] = queue.splice(best, 1);
    if (entry === undefined) break;
    const [du, u] = entry;
    if (du > (d.get(u) ?? Infinity)) continue;
    for (const [w, length] of graphe.get(u) ?? [])
      if (du + length < (d.get(w) ?? Infinity)) {
        d.set(w, du + length);
        prev.set(w, u);
        queue.push([du + length, w]);
      }
  }
  return { d, prev };
}

function chemin(graphe: Graphe, a: string, b: string): { m: number; noeuds: string[] } | null {
  const { d, prev } = plusCourts(graphe, [a]);
  const m = d.get(b);
  if (m === undefined) return null;
  const noeuds = [b];
  for (let at = b; at !== a;) {
    const before = prev.get(at);
    if (before === undefined) return null;
    noeuds.push(before);
    at = before;
  }
  return { m, noeuds: noeuds.reverse() };
}

function parcours(
  graphe: Graphe,
  etapes: readonly string[],
  quoi: string,
): { m: number; noeuds: string[] } {
  const [first] = etapes;
  const noeuds = first === undefined ? [] : [first];
  let m = 0;
  for (let i = 1; i < etapes.length; i++) {
    const a = etapes[i - 1] ?? '';
    const b = etapes[i] ?? '';
    const leg = chemin(graphe, a, b);
    if (leg === null)
      throw new ErreurPlan([`histoire.json: ${quoi}: aucun chemin de « ${a} » à « ${b} »`]);
    m += leg.m;
    noeuds.push(...leg.noeuds.slice(1));
  }
  return { m, noeuds };
}

export function facadeEtPlace(
  rect: readonly [number, number, number, number],
  porte: Point,
): { facade: string; position: number } {
  const [x, y, l, h] = rect;
  const [px, py] = porte;
  // position: de 0 à 1 depuis la gauche de la façade vue de dehors.
  if (Math.abs(px - x) < 1e-6) return { facade: 'ouest', position: (py - y) / h };
  if (Math.abs(px - x - l) < 1e-6) return { facade: 'est', position: (y + h - py) / h };
  if (Math.abs(py - y) < 1e-6) return { facade: 'nord', position: (x + l - px) / l };
  return { facade: 'sud', position: (px - x) / l };
}

function bordures(src: PlanSource): Record<string, unknown[]> {
  const zones = src.zones.zones;
  const { regle, defaut, exceptions } = src.zones.bordures;
  const { largeur, hauteur } = src.lieu.taille;
  const voisinDe = (zone: string, x: number, y: number): string => {
    if (!(x >= 0 && x <= largeur && y >= 0 && y <= hauteur)) return 'bord';
    for (const [id, other] of Object.entries(zones))
      if (id !== zone && dans(other.poly, x, y)) return id;
    return 'hors';
  };
  const out: Record<string, unknown[]> = {};
  for (const [zone, { poly }] of Object.entries(zones)) {
    const morceaux: { de: number[]; a: number[]; voisin: string; habillage: string }[] = [];
    for (let k = 0; k < poly.length; k++) {
      const [x1, y1] = poly[k] ?? [0, 0];
      const [x2, y2] = poly[(k + 1) % poly.length] ?? [0, 0];
      const length = Math.hypot(x2 - x1, y2 - y1);
      if (length < 1e-9) continue;
      const count = Math.max(1, Math.ceil(length / PAS_BORDURE));
      const nx = (y2 - y1) / length;
      const ny = -(x2 - x1) / length;
      // On ne fusionne deux tronçons qu'à l'intérieur d'un même côté du polygone.
      const debutCote = morceaux.length;
      for (let i = 0; i < count; i++) {
        const a = [x1 + ((x2 - x1) * i) / count, y1 + ((y2 - y1) * i) / count] as const;
        const b = [x1 + ((x2 - x1) * (i + 1)) / count, y1 + ((y2 - y1) * (i + 1)) / count] as const;
        const mx = (a[0] + b[0]) / 2;
        const my = (a[1] + b[1]) / 2;
        // Le côté extérieur est celui qui n'est pas dans la zone.
        const sign = dans(poly, mx + nx * 1.2, my + ny * 1.2) ? -1 : 1;
        const voisin = voisinDe(zone, mx + sign * nx * 1.5, my + sign * ny * 1.5);
        let habillage = regle[`${zone}|${voisin}`] ?? defaut;
        for (const e of exceptions)
          if (
            e.zone === zone &&
            e.voisin === voisin &&
            (e.x_min === undefined || mx > e.x_min) &&
            (e.x_max === undefined || mx < e.x_max) &&
            (e.y_min === undefined || my > e.y_min) &&
            (e.y_max === undefined || my < e.y_max)
          )
            habillage = e.habillage;
        const de = [arrondi(a[0], 2), arrondi(a[1], 2)];
        const vers = [arrondi(b[0], 2), arrondi(b[1], 2)];
        const last = morceaux.length > debutCote ? morceaux.at(-1) : undefined;
        if (
          last?.voisin === voisin &&
          last.habillage === habillage &&
          last.a[0] === de[0] &&
          last.a[1] === de[1]
        )
          last.a = vers;
        else morceaux.push({ de, a: vers, voisin, habillage });
      }
    }
    out[zone] = morceaux;
  }
  return out;
}

function modeleDe(
  meuble: { readonly id: string; readonly type: string | null; readonly modele?: string },
  ctx: Contexte,
  ou: string,
): string {
  const fiche = meuble.type === null ? undefined : ctx.meubles.get(meuble.type);
  const modele = meuble.modele ?? fiche?.model;
  if (modele === undefined)
    throw new ErreurPlan([
      `${ou}: « ${meuble.id} »: type inconnu « ${String(meuble.type)} » (aucune fiche donnees/commun/meubles/${String(meuble.type)}.json) et pas de « modele »`,
    ]);
  return modele;
}

function meubleDehors(m: MeubleDehors, src: PlanSource, ctx: Contexte): Record<string, unknown> {
  const nommee = m.quand === undefined ? undefined : src.conditions.conditions[m.quand];
  if (m.quand !== undefined && nommee === undefined)
    throw new ErreurPlan([
      `dehors/mobilier.json: « ${m.id} »: condition « ${m.quand} » absente de dehors/conditions.json`,
    ]);
  const when = m.when ?? nommee?.when;
  return {
    id: m.id,
    type: m.type,
    modele: modeleDe(m, ctx, 'dehors/mobilier.json'),
    x: m.x,
    y: m.y,
    rotation: m.rotation,
    ...(m.on === undefined ? {} : { on: m.on }),
    pourquoi: m.pourquoi,
    regarde: m.regarde ?? null,
    acte: m.acte,
    ...(m.vue === undefined ? {} : { vue: m.vue }),
    ...(when === undefined ? {} : { when }),
    ...(m.fete === undefined ? {} : { fete: m.fete }),
  };
}

function interieur(it: Interieur, ctx: Contexte): Record<string, unknown> {
  return {
    id: it.id,
    batiment: it.batiment,
    nom: it.nom,
    largeur: it.largeur,
    hauteur: it.hauteur,
    surface_m2: it.largeur * it.hauteur,
    niveau: it.niveau,
    pieces: it.pieces,
    // Le plan composé garde des rectangles nus (les contrôles en Python les lisent ainsi); les
    // maçonneries y sont redites à part.
    cloisons: it.cloisons.map(([x, y, w, h]) => [x, y, w, h]),
    ...(it.cloisons.some((c) => c[4] === 'massif')
      ? {
          massifs: it.cloisons.filter((c) => c[4] === 'massif').map(([x, y, w, h]) => [x, y, w, h]),
        }
      : {}),
    meubles: it.meubles.map((m) => ({
      id: m.id,
      type: m.type,
      modele: modeleDe(m, ctx, `interieurs/${it.id}.json`),
      x: m.x,
      y: m.y,
      rotation: m.rotation,
      ...(m.on === undefined ? {} : { on: m.on }),
      ...(m.when === undefined ? {} : { when: m.when }),
      pourquoi: m.pourquoi,
    })),
    points: it.points,
    porte: it.porte === null ? null : [it.porte.x, it.porte.y, it.porte.regard],
    escaliers: it.escaliers.map((e) => ({ x: e.x, y: e.y, vers: e.vers, regard: e.regard })),
    ...(it.passages === undefined ? {} : { passages: it.passages }),
    note: it.note,
  };
}

/** Compose le plan. Le plan doit avoir passé `validerPlan` (références et types connus). */
export function composer(src: PlanSource, ctx: Contexte): PlanCompose {
  const { noeuds, aretes, verrous } = src.chemins;
  const lieuDe = (id: string): { x: number; y: number } => {
    const n = noeuds[id];
    if (n === undefined) throw new ErreurPlan([`dehors/chemins.json: nœud inconnu « ${id} »`]);
    return n;
  };
  const dist = (a: string, b: string): number => {
    const p = lieuDe(a);
    const q = lieuDe(b);
    return Math.hypot(p.x - q.x, p.y - q.y);
  };
  // Le graphe du lieu entier, tous verrous levés.
  const voisins = new Map<string, [string, number][]>(Object.keys(noeuds).map((id) => [id, []]));
  for (const ar of aretes) {
    const d = dist(ar.a, ar.b);
    voisins.get(ar.a)?.push([ar.b, d]);
    voisins.get(ar.b)?.push([ar.a, d]);
  }

  const quetes = src.histoire.quetes.map((q) => {
    const aller = parcours(
      voisins,
      q.etapes.map(([n]) => n),
      `quête ${q.id}`,
    );
    const retour =
      q.retour.length > 0
        ? parcours(
            voisins,
            q.retour.map(([n]) => n),
            `quête ${q.id} (retour)`,
          )
        : { m: 0, noeuds: [] };
    return {
      ...q,
      aller_m: arrondi(aller.m, 1),
      aller_noeuds: aller.noeuds,
      retour_m: arrondi(retour.m, 1),
      retour_noeuds: retour.noeuds,
    };
  });

  const noms = new Map(src.histoire.points_cles.map((p) => [p.noeud, p.nom]));
  const distances = src.histoire.paires.map(([de, a]) => {
    const leg = chemin(voisins, de, a);
    if (leg === null)
      throw new ErreurPlan([`histoire.json: paires: aucun chemin de « ${de} » à « ${a} »`]);
    return { de, a, de_nom: noms.get(de), a_nom: noms.get(a), m: arrondi(leg.m) };
  });

  // Densité: distance de réseau au point d'intérêt (ou au bâtiment) le plus proche, tous les 5 m.
  const points = src.reperes.points_interet.length + src.batiments.batiments.length;
  const sources = [
    ...new Set([
      ...src.reperes.points_interet.map((p) => p.noeud),
      ...src.batiments.batiments.map((b) => b.noeud),
    ]),
  ].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const proche = plusCourts(voisins, sources).d;
  let pire = 0;
  let total = 0;
  let count = 0;
  let ou: [string, string] | null = null;
  for (const ar of aretes) {
    const length = dist(ar.a, ar.b);
    for (let t = 0; t <= length; t += PAS_DENSITE) {
      const value = Math.min(
        (proche.get(ar.a) ?? Infinity) + t,
        (proche.get(ar.b) ?? Infinity) + length - t,
      );
      total += value;
      count += 1;
      if (value > pire) {
        pire = value;
        ou = [ar.a, ar.b];
      }
    }
  }
  const longueur = somme(aretes.map((ar) => dist(ar.a, ar.b)));
  const densite = {
    pire_m: arrondi(pire, 1),
    pire_arete: ou ?? [],
    moyenne_m: count === 0 ? 0 : arrondi(total / count, 1),
    longueur_reseau_m: arrondi(longueur),
    points,
    metres_par_point: points === 0 ? 0 : arrondi(longueur / points, 1),
  };

  const batiments = src.batiments.batiments.map((b) => {
    const [, , l, h] = b.rect;
    const fiche = b.id.replaceAll('_', '-');
    if (b.gabarit.base === 'fiche' && !ctx.fichesBatiments.has(fiche))
      throw new ErreurPlan([
        `dehors/batiments.json: « ${b.id} »: gabarit « fiche » sans fiche donnees/lieux/${src.lieu.id}/batiments/${fiche}.json`,
      ]);
    const porte = b.porte === null ? null : facadeEtPlace(b.rect, b.porte);
    // États et fumée: la condition nommée devient la condition du jeu (`when`), comme pour un meuble.
    const nommee = (quand: string): readonly unknown[] => {
      const when = src.conditions.conditions[quand]?.when;
      if (when === undefined)
        throw new ErreurPlan([
          `dehors/batiments.json: « ${b.id} »: condition « ${quand} » absente de dehors/conditions.json`,
        ]);
      return when;
    };
    const etats = b.etats?.map((e) => ({ ...e, when: nommee(e.quand) }));
    const fumee =
      b.fumee === undefined
        ? undefined
        : {
            ...b.fumee,
            ...(b.fumee.quand === undefined ? {} : { when: nommee(b.fumee.quand) }),
          };
    const ville = formeVille(b.gabarit)?.forme ?? formeRepere(b.gabarit);
    const gabarit = {
      ...b.gabarit,
      ...(b.gabarit.base === 'fiche' ? { base: `batiments/${fiche}.json` } : {}),
      // Immeuble de ville ou repère (ADR 0027): la forme que la carte reçoit, défauts compris.
      ...(ville === null ? {} : { ville }),
      largeur: l,
      profondeur: h,
      ...(porte === null
        ? {}
        : {
            portes: [{ facade: porte.facade, position: arrondi(porte.position, 3) }],
            facade_porte: porte.facade,
          }),
    };
    return {
      ...b,
      gabarit,
      ...(etats === undefined ? {} : { etats }),
      ...(fumee === undefined ? {} : { fumee }),
    };
  });

  return {
    format: 'plan-de-lieu',
    version: 1,
    revision: src.lieu.revision,
    statut: src.lieu.statut,
    id: src.lieu.id,
    nom: src.lieu.nom,
    echelle: src.lieu.echelle,
    taille: src.lieu.taille,
    vitesses: src.lieu.vitesses,
    ...(src.lieu.lampes_de_porte === undefined
      ? {}
      : { lampes_de_porte: src.lieu.lampes_de_porte }),
    ...src.lieu.annotations,
    zones: Object.fromEntries(
      Object.entries(src.zones.zones).map(([id, z]) => [
        id,
        { ...z, surface_m2: arrondi(aire(z.poly)) },
      ]),
    ),
    eaux: src.eauRail.eaux,
    plans_eau: src.eauRail.plans_eau,
    rails: src.eauRail.rails,
    noeuds,
    aretes,
    ...(src.chemins.liaisons === undefined ? {} : { liaisons: src.chemins.liaisons }),
    verrous,
    ouvrages: src.eauRail.ouvrages,
    batiments,
    reperes: src.reperes.reperes,
    points_interet: src.reperes.points_interet,
    ...(src.etages === undefined ? {} : { etages: src.etages }),
    parcelles: src.sols.parcelles,
    quetes,
    points_cles: src.histoire.points_cles,
    distances,
    densite,
    habillages: src.zones.bordures.habillages,
    ...(src.zones.bordures.rendus === undefined
      ? {}
      : { habillages_rendus: src.zones.bordures.rendus }),
    bordures: bordures(src),
    sols: {
      par_zone: src.sols.par_zone,
      par_chemin: src.sols.par_chemin,
      par_parcelle: src.sols.par_parcelle,
      rects: src.sols.rects,
    },
    mobilier: src.mobilier.meubles.map((m) => meubleDehors(m, src, ctx)),
    vegetation: src.nature.vegetation,
    arbres: src.nature.arbres,
    ressources: src.nature.ressources,
    type_ressource: src.nature.type_ressource,
    points_nommes: src.reperes.points_nommes,
    interieurs: Object.values(src.interieurs).map((it) => interieur(it, ctx)),
    ordre_histoire: src.histoire.ordre_histoire,
    antichambres: src.histoire.antichambres,
    peche_lieu: src.nature.peche_lieu,
    manques: src.histoire.manques,
  };
}

/** Tables du plan composé écrites une entrée par ligne (avant Prettier). */
const TABLES = new Set(['noeuds', 'zones', 'verrous', 'bordures', 'sols', 'antichambres']);

/**
 * Le texte du plan composé avant Prettier: une clé par ligne, un élément par ligne dans les listes
 * d'objets. Prettier garde éclaté un objet qui l'était: cette disposition fixe donc celle du fichier.
 */
export function textePlanCompose(plan: PlanCompose): string {
  const lines = ['{'];
  const keys = Object.keys(plan);
  keys.forEach((key, index) => {
    const value = plan[key];
    const end = index < keys.length - 1 ? ',' : '';
    const [first] = Array.isArray(value) ? (value as unknown[]) : [];
    if (typeof first === 'object' && first !== null && !Array.isArray(first)) {
      const items = value as unknown[];
      lines.push(` ${JSON.stringify(key)}: [`);
      items.forEach((item, i) =>
        lines.push(`  ${enLigne(item)}${i < items.length - 1 ? ',' : ''}`),
      );
      lines.push(` ]${end}`);
    } else if (TABLES.has(key) && typeof value === 'object' && value !== null) {
      const entries = Object.entries(value);
      lines.push(` ${JSON.stringify(key)}: {`);
      entries.forEach(([name, item], i) =>
        lines.push(
          `  ${JSON.stringify(name)}: ${enLigne(item)}${i < entries.length - 1 ? ',' : ''}`,
        ),
      );
      lines.push(` }${end}`);
    } else lines.push(` ${JSON.stringify(key)}: ${enLigne(value)}${end}`);
  });
  lines.push('}');
  return `${lines.join('\n')}\n`;
}
