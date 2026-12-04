/**
 * Atelier, outil C2: le catalogue des meubles dans la page. Les entrées (fiches mesurées et
 * contrôlées sous Node, `outils/atelier/catalogue.ts`) sont posées dans une salle d'exposition
 * éphémère (un lieu de données fabriqué en mémoire, jamais écrit), puis chaque meuble est rendu par
 * le vrai moteur encré, à la même échelle que ses voisins de planche, avec ses repères tracés par
 * la même projection que la caméra: emprise déclarée, boîte du modèle, façade, assise, plateau,
 * côtés d'usage, dégagement, règles graduées. Ici: la salle, la mise en page, l'échelle et le
 * tracé (sans DOM ni moteur); `main.ts` enchaîne les vues.
 */
import type { CatalogueEntry, CatalogueSide, Point } from './types';
import type { Projection } from './vue';

/** Réglages du catalogue (aucun ne touche au jeu). */
export const CATALOGUE = {
  /** Lieu éphémère: un identifiant qu'aucun lieu du jeu ne porte. */
  place: 'atelier-catalogue',
  /**
   * Les meubles s'exposent sur une seule rangée est-ouest (un voisin du nord monterait dans le
   * cadre), écartés de `spacing` m au moins, plus deux fois la largeur du plus grand: aucun voisin
   * n'entre dans le cadre d'un autre, même à la petite échelle des arbres.
   */
  spacing: 14,
  margin: 12,
  /**
   * Sol de la salle (`GROUND_LOOKS` du rendu): le pavé clair du quai, neutre et sans motif fort,
   * sur lequel le bois et l'encre des meubles se détachent.
   */
  floor: 'cour',
  /** Vue des planches de famille: un peu de biais et de haut, pour voir le dessus et le flanc. */
  view: { yaw: 18, pitch: 24 },
  /** Mise en page d'une planche (points). */
  sheet: { columns: 4, cell: 380, render: 330, caption: 104, header: 86, gap: 0 },
  /** Mise en page d'une fiche (points). */
  card: { width: 1560, height: 1040 },
  /** Échelles admises (points par mètre), de la plus grande à la plus petite: des valeurs rondes. */
  ladder: [240, 200, 160, 140, 120, 100, 80, 64, 50, 40, 32, 25, 20, 16],
  /** Le témoin debout se tient à cette distance du bord du meuble (m). */
  witnessGap: 0.45,
  /** Place de la règle verticale, à gauche du meuble (m), et de ses étiquettes au-delà (m). */
  rulerGap: 0.3,
  labels: 1.0,
  /** Hauteur cadrée au moins: le témoin debout (m). */
  minHeight: 1.85,
} as const;

/** Le type de la copie d'une fiche montrée dans la salle. */
export function showType(type: string): string {
  return `vitrine-${type}`.slice(0, 40);
}

/** Un meuble posé dans la salle d'exposition (carte du lieu éphémère). */
export interface ShowSlot {
  readonly entry: CatalogueEntry;
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

/**
 * Briques gardées dans la copie des fiches montrée dans la salle: celles des témoins. Les autres
 * renvoient souvent à un élément d'un lieu précis (le commerce d'un comptoir, le chantier d'une
 * ardoise) que la salle n'a pas, et ne changent rien au modèle dessiné.
 */
const SHOWN_BRICKS: readonly string[] = ['sit', 'sleep'];

/**
 * Les fichiers de données du lieu éphémère et la place de chaque meuble (façade au sud). `files`:
 * les données en vigueur, d'où viennent les fiches à adapter à la salle.
 */
export function showroom(
  entries: readonly CatalogueEntry[],
  files: Readonly<Record<string, unknown>>,
): {
  readonly files: Readonly<Record<string, unknown>>;
  readonly slots: readonly ShowSlot[];
} {
  const largest = Math.max(
    0,
    ...entries.map((entry) => Math.max(extentOf(entry).w, extentOf(entry).d)),
  );
  const spacing = Math.ceil(Math.max(CATALOGUE.spacing, 2 * largest + 4));
  const margin = Math.ceil(CATALOGUE.margin + largest);
  const width = Math.max(16, margin * 2 + (entries.length - 1) * spacing);
  const height = Math.max(16, margin * 2);
  const slots = entries.map((entry, index): ShowSlot => {
    // Centre sur la grille du meuble: demi-case quand son emprise est impaire.
    const cx = margin + index * spacing + (entry.emprise.l % 2 === 1 ? 0.5 : 0);
    const cy = margin + (entry.emprise.p % 2 === 1 ? 0.5 : 0);
    return { entry, id: `catalogue-${String(index)}-${entry.type}`, x: cx, y: cy };
  });
  const root = `lieux/${CATALOGUE.place}`;
  // Chaque meuble exposé est une copie de sa fiche sous un autre nom: les autres lieux gardent
  // la fiche entière (un guichet du jeu cite le coffre de la halte par sa brique `store`).
  const sheets: Record<string, unknown> = {};
  for (const slot of slots) {
    const sheet = files[`commun/meubles/${slot.entry.type}.json`] as
      { bricks?: { brick?: unknown }[] } | undefined;
    if (sheet === undefined) continue;
    sheets[`commun/meubles/${showType(slot.entry.type)}.json`] = {
      ...sheet,
      id: showType(slot.entry.type),
      bricks: (sheet.bricks ?? []).filter((b) => SHOWN_BRICKS.includes(String(b.brick))),
    };
  }
  return {
    slots,
    files: {
      ...sheets,
      [`${root}/lieu.json`]: {
        schema: 1,
        id: CATALOGUE.place,
        name: 'Catalogue des meubles',
        station: { arrival: 'arrivee', platform: 'arrivee', platformRadius: 1 },
        links: [],
        activities: [],
        music: null,
      },
      [`${root}/carte.json`]: {
        schema: 1,
        width,
        height,
        blocked: [],
        floor: { nature: CATALOGUE.floor },
        points: { arrivee: { x: 1.5, y: 1.5 } },
        objects: slots.map((slot) => ({
          id: slot.id,
          type: showType(slot.entry.type),
          x: slot.x,
          y: slot.y,
          rotation: 0,
        })),
      },
    },
  };
}

/** Ce qu'il faut cadrer autour d'un meuble: largeur et profondeur au sol (m), hauteur (m). */
export function extentOf(entry: CatalogueEntry): { w: number; d: number; h: number } {
  return {
    w: Math.max(entry.dims?.l ?? 0, entry.emprise.l),
    d: Math.max(entry.dims?.p ?? 0, entry.emprise.p),
    h: Math.max(entry.dims?.h ?? 0.9, entry.assise?.hauteur ?? 0, entry.plateau?.hauteur ?? 0),
  };
}

/** Hauteur cadrée: le meuble, ou le témoin debout s'il est plus grand. */
function framedHeight(entry: CatalogueEntry, human: number): number {
  return Math.max(extentOf(entry).h, human + 0.15, CATALOGUE.minHeight);
}

/**
 * Largeur au sol (m) d'une case de planche: la règle à gauche, le meuble, le témoin debout à
 * droite (épaules de 0,5 m).
 */
function framedWidth(entry: CatalogueEntry): number {
  return CATALOGUE.rulerGap + CATALOGUE.labels + extentOf(entry).w + CATALOGUE.witnessGap + 0.7;
}

/** La plus grande échelle ronde où chaque meuble tient dans sa case, à la vue donnée. */
export function commonScale(
  entries: readonly CatalogueEntry[],
  cell: { readonly w: number; readonly h: number },
  pitchDeg: number,
  human: number,
): number {
  const p = (pitchDeg * Math.PI) / 180;
  let best = Number.POSITIVE_INFINITY;
  for (const entry of entries) {
    const e = extentOf(entry);
    const tall = framedHeight(entry, human) * Math.cos(p) + (e.d + 1.2) * Math.sin(p) + 0.35;
    best = Math.min(best, cell.w / framedWidth(entry), cell.h / tall);
  }
  return CATALOGUE.ladder.find((step) => step <= best) ?? CATALOGUE.ladder.at(-1) ?? 16;
}

/**
 * Point visé et hauteur de visée pour une case: le milieu de ce qui est cadré (règle, meuble,
 * témoin) au milieu de l'image. `slot`: le meuble sur la carte du lieu éphémère.
 */
export function cellAim(
  entry: CatalogueEntry,
  slot: Point,
  human: number,
  yawDeg: number,
): { target: Point; focus: number } {
  const e = extentOf(entry);
  const left = CATALOGUE.rulerGap + CATALOGUE.labels;
  const right = CATALOGUE.witnessGap + 0.7;
  // Décalage le long de l'axe droit de l'écran: le témoin à droite pèse plus que la règle à gauche.
  const shift = (right - left) / 2;
  const yaw = (yawDeg * Math.PI) / 180;
  return {
    target: { x: slot.x + Math.cos(yaw) * shift, y: slot.y + Math.sin(yaw) * shift + e.d * 0.1 },
    focus: framedHeight(entry, human) / 2,
  };
}

/** Où se tient le témoin debout: à droite (est) du meuble, tourné vers le sud. */
export function standingSpot(entry: CatalogueEntry, slot: Point): Point {
  return { x: slot.x + extentOf(entry).w / 2 + CATALOGUE.witnessGap, y: slot.y };
}

// ---------------------------------------------------------------------------------------------
// Tracé des repères

export const COLORS = {
  footprint: '#ffb347',
  model: '#ffffff',
  front: '#ffe66d',
  seat: '#55efc4',
  top: '#ffd32a',
  use: '#74b9ff',
  clearance: 'rgba(255, 99, 72, 0.32)',
  clearanceEdge: '#ff6348',
  ruler: '#f3ead8',
  ink: 'rgba(18, 22, 36, 0.92)',
  bad: '#ff8f80',
  good: '#8fe3b0',
  paper: '#f3ead8',
  dark: '#161a28',
} as const;

const FONT = '600 11px system-ui, "DejaVu Sans", sans-serif';

interface Box2 {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function poly(
  g: CanvasRenderingContext2D,
  proj: Projection,
  points: readonly (readonly [number, number])[],
  h = 0,
): void {
  g.beginPath();
  points.forEach(([x, y], i) => {
    const p = proj.toScreen(x, y, h);
    if (i === 0) g.moveTo(p.x, p.y);
    else g.lineTo(p.x, p.y);
  });
  g.closePath();
}

function rectAt(g: CanvasRenderingContext2D, proj: Projection, b: Box2, h = 0): void {
  poly(
    g,
    proj,
    [
      [b.x0, b.y0],
      [b.x1, b.y0],
      [b.x1, b.y1],
      [b.x0, b.y1],
    ],
    h,
  );
}

function arrowAt(
  g: CanvasRenderingContext2D,
  proj: Projection,
  from: Point,
  to: Point,
  h = 0,
): void {
  const a = proj.toScreen(from.x, from.y, h);
  const b = proj.toScreen(to.x, to.y, h);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 3) return;
  const ux = (b.x - a.x) / length;
  const uy = (b.y - a.y) / length;
  const head = Math.min(9, length * 0.5);
  const color = g.strokeStyle;
  const width = g.lineWidth;
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  g.strokeStyle = COLORS.ink;
  g.lineWidth = width + 2.6;
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
  g.beginPath();
  g.moveTo(b.x, b.y);
  g.lineTo(b.x - ux * head - uy * head * 0.55, b.y - uy * head + ux * head * 0.55);
  g.lineTo(b.x - ux * head + uy * head * 0.55, b.y - uy * head - ux * head * 0.55);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = COLORS.ink;
  g.lineWidth = 1;
  g.stroke();
}

/** Étiquette claire à liseré sombre; rend sa boîte, ou `null` si elle en couvrirait une autre. */
function tag(
  g: CanvasRenderingContext2D,
  text: string,
  px: number,
  py: number,
  color: string,
  taken: Box2[],
  align: 'left' | 'center' | 'right' = 'center',
): Box2 | null {
  g.font = FONT;
  const width = g.measureText(text).width;
  const left = align === 'center' ? px - width / 2 : align === 'right' ? px - width : px;
  const box = { x0: left - 2, y0: py - 7, x1: left + width + 2, y1: py + 7 };
  if (taken.some((t) => box.x0 < t.x1 && t.x0 < box.x1 && box.y0 < t.y1 && t.y0 < box.y1))
    return null;
  taken.push(box);
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 3;
  g.strokeStyle = COLORS.ink;
  g.strokeText(text, left, py);
  g.fillStyle = color;
  g.fillText(text, left, py);
  return box;
}

/** Une étiquette, décalée vers le bas puis le haut si sa place est prise. */
function tagNear(
  g: CanvasRenderingContext2D,
  text: string,
  px: number,
  py: number,
  color: string,
  taken: Box2[],
  align: 'left' | 'center' | 'right',
): void {
  for (const dy of [0, 13, -13, 26, -26])
    if (tag(g, text, px, py + dy, color, taken, align)) return;
}

/** Trait fin et un peu transparent: les arêtes de la boîte du modèle ne cachent pas le meuble. */
function thin(g: CanvasRenderingContext2D, color: string): void {
  g.globalAlpha = 0.8;
  g.strokeStyle = COLORS.ink;
  g.lineWidth = 2;
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = 1;
  g.stroke();
  g.globalAlpha = 1;
}

/** Trace le chemin en cours avec un liseré sombre: lisible sur un sol clair comme sur le bois. */
function halo(g: CanvasRenderingContext2D, color: string, width: number): void {
  g.strokeStyle = COLORS.ink;
  g.lineWidth = width + 2.6;
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

export function metres(x: number): string {
  return `${String(Math.round(x * 100) / 100).replace('.', ',')} m`;
}

/** Côté du meuble (façade au sud, rotation 0) vers la carte: direction sortante. */
function sideVector(side: CatalogueSide): Point {
  // `left` et `right`: ceux de qui est assis, tourné vers la façade (sud): sa gauche est à l'est.
  if (side === 'front') return { x: 0, y: 1 };
  if (side === 'back') return { x: 0, y: -1 };
  return side === 'left' ? { x: 1, y: 0 } : { x: -1, y: 0 };
}

export interface DrawOptions {
  /** Vue du dessus: pas de règle verticale, et les hauteurs ne se lisent qu'aux étiquettes. */
  readonly top: boolean;
  /** Étiquettes déjà posées dans la case. */
  readonly taken: Box2[];
  /** Vue de profil: la règle au sol court le long de la profondeur. */
  readonly profile?: boolean;
  /** Repères réduits: emprise, façade et assise, sans règles, plateau ni étiquettes. */
  readonly light?: boolean;
}

/**
 * Les repères d'un meuble posé en `at` (façade au sud), tracés sur la vue rendue. Rend la liste
 * des ancres dessinées (pour le diagnostic) et la boîte du modèle à l'écran.
 */
export function drawMarks(
  g: CanvasRenderingContext2D,
  proj: Projection,
  entry: CatalogueEntry,
  at: Point,
  options: DrawOptions,
): { ancres: string[]; modele: Box2 | null } {
  const ancres: string[] = [];
  const { taken } = options;
  const fw = entry.emprise.l / 2;
  const fd = entry.emprise.p / 2;
  const foot = { x0: at.x - fw, y0: at.y - fd, x1: at.x + fw, y1: at.y + fd };
  g.save();
  g.lineCap = 'round';

  const light = options.light === true;
  // Dégagement: bandes hachurées hors de l'emprise, le long des côtés qui le demandent.
  for (const side of light ? [] : (['front', 'back', 'left', 'right'] as const)) {
    const depth = entry.degagement[side];
    if (depth <= 0) continue;
    const v = sideVector(side);
    const band =
      v.y !== 0
        ? {
            x0: foot.x0,
            x1: foot.x1,
            y0: v.y > 0 ? foot.y1 : foot.y0 - depth,
            y1: v.y > 0 ? foot.y1 + depth : foot.y0,
          }
        : {
            y0: foot.y0,
            y1: foot.y1,
            x0: v.x > 0 ? foot.x1 : foot.x0 - depth,
            x1: v.x > 0 ? foot.x1 + depth : foot.x0,
          };
    g.fillStyle = COLORS.clearance;
    rectAt(g, proj, band);
    g.fill();
    g.strokeStyle = COLORS.clearanceEdge;
    g.setLineDash([5, 4]);
    g.lineWidth = 1.4;
    g.stroke();
    g.setLineDash([]);
    ancres.push(`dégagement ${side} ${metres(depth)}`);
  }

  // Emprise déclarée (cases de la fiche).
  rectAt(g, proj, foot);
  halo(g, COLORS.footprint, 2.2);
  ancres.push(`emprise ${String(entry.emprise.l)}x${String(entry.emprise.p)}`);

  // Boîte du modèle: au sol en tirets blancs, et ses arêtes verticales.
  let modelBox: Box2 | null = null;
  if (entry.dims !== null && !light) {
    const d = entry.dims;
    const box = { x0: at.x - d.l / 2, y0: at.y - d.p / 2, x1: at.x + d.l / 2, y1: at.y + d.p / 2 };
    g.setLineDash([4, 3]);
    rectAt(g, proj, box);
    halo(g, COLORS.model, 1.4);
    if (!options.top) {
      rectAt(g, proj, box, d.h);
      thin(g, COLORS.model);
      for (const [x, y] of [
        [box.x0, box.y0],
        [box.x1, box.y0],
        [box.x1, box.y1],
        [box.x0, box.y1],
      ] as const) {
        const a = proj.toScreen(x, y, 0);
        const b = proj.toScreen(x, y, d.h);
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        thin(g, COLORS.model);
      }
    }
    g.setLineDash([]);
    let x0 = Number.POSITIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (const h of [0, d.h])
      for (const [x, y] of [
        [box.x0, box.y0],
        [box.x1, box.y0],
        [box.x1, box.y1],
        [box.x0, box.y1],
      ] as const) {
        const p = proj.toScreen(x, y, h);
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
    modelBox = { x0, y0, x1, y1 };
    ancres.push(`modèle ${metres(d.l)} x ${metres(d.p)} x ${metres(d.h)}`);
  }

  // Façade: flèche au sol, du milieu jusqu'au-delà de l'emprise.
  g.strokeStyle = COLORS.front;
  g.fillStyle = COLORS.front;
  g.lineWidth = 2.4;
  arrowAt(g, proj, { x: at.x, y: at.y + fd * 0.2 }, { x: at.x, y: foot.y1 + 0.45 });
  ancres.push('façade au sud');

  // Côtés d'usage: un chevron bleu au milieu de chaque côté, pointé vers le meuble.
  if (entry.usage !== null && !light)
    for (const side of entry.usage) {
      const v = sideVector(side);
      const edge = v.y !== 0 ? fd : fw;
      const from = { x: at.x + v.x * (edge + 0.32), y: at.y + v.y * (edge + 0.32) };
      const to = { x: at.x + v.x * (edge + 0.06), y: at.y + v.y * (edge + 0.06) };
      g.strokeStyle = COLORS.use;
      g.fillStyle = COLORS.use;
      g.lineWidth = 2;
      arrowAt(g, proj, from, to);
      ancres.push(`usage ${side}`);
    }

  // Plateau: son contour à sa hauteur.
  const top = entry.plateau;
  const heights: { h: number; color: string; text: string; to: Point | null }[] = [];
  if (top !== null && !light) {
    const box = {
      x0: at.x - top.largeur / 2,
      x1: at.x + top.largeur / 2,
      y0: at.y + top.decalage - top.profondeur / 2,
      y1: at.y + top.decalage + top.profondeur / 2,
    };
    rectAt(g, proj, box, top.hauteur);
    halo(g, COLORS.top, 2);
    heights.push({
      h: top.hauteur,
      color: COLORS.top,
      text: `plateau ${metres(top.hauteur)}`,
      to: options.profile === true ? { x: at.x, y: box.y0 } : { x: box.x0, y: at.y },
    });
    ancres.push(
      `plateau ${metres(top.hauteur)} (${metres(top.largeur)} x ${metres(top.profondeur)})`,
    );
  }

  // Assises: le point où le jeu assoit le personnage (le long de la façade, à mi-profondeur), sa
  // hauteur, et le bord avant de l'assise.
  const seat = entry.assise;
  if (seat !== null) {
    let first: Point | null = null;
    for (let i = 0; i < seat.places; i += 1) {
      const along = ((i + 0.5) / seat.places - 0.5) * entry.emprise.l;
      const x = at.x + along;
      first ??= { x, y: at.y };
      const base = proj.toScreen(x, at.y, 0);
      const up = proj.toScreen(x, at.y, seat.hauteur);
      g.beginPath();
      g.moveTo(base.x, base.y);
      g.lineTo(up.x, up.y);
      halo(g, COLORS.seat, 1.6);
      const edge = proj.toScreen(x - 0.15, at.y + seat.avant, seat.hauteur);
      const edge2 = proj.toScreen(x + 0.15, at.y + seat.avant, seat.hauteur);
      g.beginPath();
      g.moveTo(edge.x, edge.y);
      g.lineTo(edge2.x, edge2.y);
      halo(g, COLORS.seat, 2.4);
      g.beginPath();
      g.arc(up.x, up.y, 4.5, 0, Math.PI * 2);
      g.fillStyle = COLORS.seat;
      g.fill();
      g.strokeStyle = COLORS.ink;
      g.lineWidth = 1.5;
      g.stroke();
    }
    heights.push({
      h: seat.hauteur,
      color: COLORS.seat,
      text: `assise ${metres(seat.hauteur)}`,
      to: options.profile === true ? { x: at.x, y: at.y } : first,
    });
    ancres.push(`assise ${metres(seat.hauteur)} (${seat.source}, ${String(seat.places)} place(s))`);
  }
  if (entry.couchage !== null) ancres.push(`couchage ${String(entry.couchage.places)} place(s)`);
  if (entry.dims !== null)
    heights.push({
      h: entry.dims.h,
      color: COLORS.model,
      text: `h ${metres(entry.dims.h)}`,
      to: null,
    });

  // Règles graduées: verticale à gauche (hauteurs), à mi-profondeur du meuble pour que les
  // hauteurs s'y lisent sans biais de la plongée; au sol le long de la façade (largeurs).
  const e = extentOf(entry);
  // Caméra du jeu (repères réduits): ni règles ni étiquettes.
  if (!light && !options.top) {
    const ruler =
      options.profile === true
        ? { x: at.x, y: at.y - e.d / 2 - CATALOGUE.rulerGap }
        : { x: at.x - e.w / 2 - CATALOGUE.rulerGap, y: at.y };
    const tallest = Math.ceil(Math.max(e.h, 1.8) * 2) / 2;
    // Les repères de hauteur d'abord: leurs étiquettes passent avant les chiffres de la règle.
    for (const mark of heights.sort((a, b) => a.h - b.h)) {
      const p = proj.toScreen(ruler.x, ruler.y, mark.h);
      if (mark.to !== null) {
        const q = proj.toScreen(mark.to.x, mark.to.y, mark.h);
        g.setLineDash([3, 3]);
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(q.x, q.y);
        halo(g, mark.color, 1.2);
        g.setLineDash([]);
      }
      g.beginPath();
      g.moveTo(p.x - 12, p.y);
      g.lineTo(p.x + 4, p.y);
      halo(g, mark.color, 2.4);
      tagNear(g, mark.text, p.x - 15, p.y, mark.color, taken, 'right');
    }
    drawRuler(g, proj, ruler, { x: 0, y: 0 }, tallest, true, taken);
    const along = options.profile === true ? e.d : e.w;
    const length = Math.max(1, Math.ceil(along * 2) / 2);
    if (options.profile === true)
      drawRuler(
        g,
        proj,
        { x: at.x - e.w / 2 - 0.12, y: at.y - e.d / 2 },
        { x: 0, y: 1 },
        length,
        false,
        taken,
      );
    else
      drawRuler(
        g,
        proj,
        { x: at.x - e.w / 2, y: at.y + e.d / 2 + 0.12 },
        { x: 1, y: 0 },
        length,
        false,
        taken,
      );
    ancres.push(`règles ${metres(tallest)} et ${metres(length)}`);
  } else if (!light) {
    const length = Math.max(1, Math.ceil(e.w));
    drawRuler(
      g,
      proj,
      { x: at.x - e.w / 2, y: at.y + e.d / 2 + Math.max(0.3, entry.degagement.front) + 0.3 },
      { x: 1, y: 0 },
      length,
      false,
      taken,
    );
    for (const mark of heights) ancres.push(`${mark.text} (lu au cartouche)`);
  }
  g.restore();
  return { ancres, modele: modelBox };
}

/**
 * Une règle graduée tous les 10 cm (traits plus longs aux demi-mètres, chiffres aux mètres).
 * `vertical`: elle monte depuis `from`; sinon elle court au sol dans la direction `dir`.
 */
function drawRuler(
  g: CanvasRenderingContext2D,
  proj: Projection,
  from: Point,
  dir: Point,
  length: number,
  vertical: boolean,
  taken: Box2[],
): void {
  const at = (t: number): { x: number; y: number } =>
    vertical
      ? proj.toScreen(from.x, from.y, t)
      : proj.toScreen(from.x + dir.x * t, from.y + dir.y * t, 0);
  const a = at(0);
  const b = at(length);
  g.strokeStyle = COLORS.ink;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  g.stroke();
  g.strokeStyle = COLORS.ruler;
  g.lineWidth = 1.6;
  g.stroke();
  const steps = Math.round(length * 10);
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  // Les traits partent perpendiculairement à la règle, vers la gauche ou vers le bas de l'écran.
  const nx = vertical ? -1 : -(b.y - a.y) / len;
  const ny = vertical ? 0 : (b.x - a.x) / len;
  const pxPer10 = len / Math.max(1, steps);
  for (let i = 0; i <= steps; i += 1) {
    const p = at(i / 10);
    const metre = i % 10 === 0;
    const half = i % 5 === 0;
    if (!metre && !half && pxPer10 < 3) continue;
    const size = metre ? 9 : half ? 6 : 3;
    g.strokeStyle = COLORS.ink;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineTo(p.x + nx * size, p.y + ny * size);
    g.stroke();
    g.strokeStyle = COLORS.ruler;
    g.lineWidth = 1.2;
    g.stroke();
    if (metre && i > 0)
      tag(
        g,
        `${String(i / 10)} m`,
        p.x + nx * (size + 3),
        p.y + ny * (size + 6),
        COLORS.ruler,
        taken,
        vertical ? 'right' : 'center',
      );
  }
}

// ---------------------------------------------------------------------------------------------
// Texte

function fit(g: CanvasRenderingContext2D, text: string, width: number): string {
  if (g.measureText(text).width <= width) return text;
  let cut = text;
  while (cut.length > 1 && g.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

const SIDE_NAMES: Readonly<Record<CatalogueSide, string>> = {
  front: 'devant',
  back: 'derrière',
  left: 'gauche',
  right: 'droite',
};

/** Les lignes qui décrivent un meuble (cartouche d'une case ou d'une fiche). */
export function describe(entry: CatalogueEntry): string[] {
  const d = entry.dims;
  const lines = [
    `${entry.type} · famille ${entry.famille ?? 'aucune'} · ${String(entry.poses)} pose(s) à Aubrune`,
    d === null
      ? `modèle ${entry.modele} ABSENT · emprise ${String(entry.emprise.l)} x ${String(entry.emprise.p)} case(s)`
      : `modèle ${metres(d.l)} x ${metres(d.p)} x ${metres(d.h)} (l x p x h) · emprise ${String(entry.emprise.l)} x ${String(entry.emprise.p)}`,
  ];
  const anchors: string[] = [];
  if (entry.assise !== null) anchors.push(`assise ${metres(entry.assise.hauteur)}`);
  if (entry.couchage !== null) anchors.push(`couchage ${String(entry.couchage.places)} pl.`);
  if (entry.plateau !== null) anchors.push(`plateau ${metres(entry.plateau.hauteur)}`);
  anchors.push(`appui ${entry.appui}`);
  if (entry.usage !== null)
    anchors.push(`usage ${entry.usage.map((s) => SIDE_NAMES[s]).join('/')}`);
  const clear = (['front', 'back', 'left', 'right'] as const).filter(
    (s) => entry.degagement[s] > 0,
  );
  if (clear.length > 0)
    anchors.push(
      `dégagement ${clear.map((s) => `${SIDE_NAMES[s]} ${metres(entry.degagement[s])}`).join(', ')}`,
    );
  if (entry.haut) anchors.push('haut');
  lines.push(anchors.join(' · '));
  return lines;
}

/** Le cartouche d'une case de planche: nom, identifiant, mesures, ancres, constats. */
export function drawCaption(
  g: CanvasRenderingContext2D,
  slot: { x: number; y: number; w: number; h: number },
  entry: CatalogueEntry,
): void {
  g.fillStyle = COLORS.dark;
  g.fillRect(slot.x, slot.y, slot.w, slot.h);
  const left = slot.x + 10;
  const width = slot.w - 20;
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillStyle = COLORS.paper;
  g.font = '700 15px system-ui, "DejaVu Sans", sans-serif';
  g.fillText(fit(g, entry.nom, width), left, slot.y + 7);
  g.font = '11.5px system-ui, "DejaVu Sans", sans-serif';
  let y = slot.y + 28;
  for (const line of describe(entry)) {
    g.fillText(fit(g, line, width), left, y);
    y += 15;
  }
  const errors = entry.constats.filter((c) => c.gravite === 'erreur').length;
  g.fillStyle = entry.constats.length === 0 ? COLORS.good : COLORS.bad;
  g.font = '600 11.5px system-ui, "DejaVu Sans", sans-serif';
  g.fillText(
    fit(
      g,
      entry.constats.length === 0
        ? 'aucun constat du contrôle'
        : `${String(errors)} erreur(s), ${String(entry.constats.length - errors)} alerte(s): ${entry.constats.map((c) => c.regle).join(', ')}`,
      width,
    ),
    left,
    y + 2,
  );
  g.strokeStyle = COLORS.dark;
  g.lineWidth = 1;
  g.strokeRect(slot.x + 0.5, slot.y + 0.5, slot.w - 1, slot.h - 1);
}

/** La légende des couleurs, sur une ligne (en-tête d'une planche, cartouche d'une fiche). */
export const KEY: readonly { readonly color: string; readonly text: string }[] = [
  { color: COLORS.footprint, text: 'emprise déclarée' },
  { color: COLORS.model, text: 'boîte du modèle (tirets)' },
  { color: COLORS.front, text: 'façade' },
  { color: COLORS.seat, text: 'assise' },
  { color: COLORS.top, text: 'plateau' },
  { color: COLORS.use, text: 'côté d’usage' },
  { color: COLORS.clearanceEdge, text: 'dégagement' },
];

export function drawKey(g: CanvasRenderingContext2D, x: number, y: number, maxWidth: number): void {
  g.font = '12px system-ui, "DejaVu Sans", sans-serif';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  let cx = x;
  let cy = y;
  for (const item of KEY) {
    const w = g.measureText(item.text).width + 30;
    if (cx + w > x + maxWidth) {
      cx = x;
      cy += 18;
    }
    g.fillStyle = item.color;
    g.fillRect(cx, cy - 5, 14, 10);
    g.fillStyle = COLORS.paper;
    g.fillText(item.text, cx + 19, cy);
    cx += w;
  }
}

/** Une règle graduée à plat dans l'en-tête, à l'échelle de la planche (largeurs vues de face). */
export function drawHeaderRuler(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  pxPerMetre: number,
  metresLong: number,
): void {
  g.strokeStyle = COLORS.paper;
  g.fillStyle = COLORS.paper;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + metresLong * pxPerMetre, y);
  g.stroke();
  g.font = '11px system-ui, "DejaVu Sans", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'top';
  for (let i = 0; i <= metresLong * 10; i += 1) {
    const px = x + (i / 10) * pxPerMetre;
    const size = i % 10 === 0 ? 8 : i % 5 === 0 ? 5 : 2.5;
    g.beginPath();
    g.moveTo(px, y);
    g.lineTo(px, y - size);
    g.stroke();
    if (i % 10 === 0) g.fillText(`${String(i / 10)} m`, px, y + 3);
  }
}
