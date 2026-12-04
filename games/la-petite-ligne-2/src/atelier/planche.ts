/**
 * Atelier: la planche d'un endroit, une seule image composée pour le juger d'un coup d'œil. Le
 * plan vu du dessus à l'échelle (grille, identifiants, flèches de façade), la caméra du jeu, quatre
 * vues de trois quarts, et un cartouche de texte (dimensions, moment, alertes). Ici: la mise en
 * page et le texte; les images viennent de la page (`main.ts`), une vue après l'autre.
 */
import type { CameraOptions } from './types';

export interface Slot {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface PlancheView {
  readonly slot: Slot;
  readonly titre: string;
  readonly camera: CameraOptions;
  readonly calques: readonly string[];
}

/** Mise en page (points): 1560 x 1040, six vues et un cartouche, sans marge perdue. */
export const PLANCHE = {
  width: 1560,
  height: 1040,
  legend: { x: 1040, y: 390, w: 520, h: 390 },
  /** Plongée des vues de trois quarts (degrés): celle de la caméra du jeu au plus près. */
  quarterPitch: 35,
  /** Dehors sans rayon donné: on cadre ce rayon autour de la cible (m). */
  defaultRadius: 12,
  /** Hauteur cadrée dehors (m): une maison à étage et son toit. */
  outdoorHeight: 8,
  maxAlerts: 14,
} as const;

export function plancheViews(): readonly PlancheView[] {
  const quarters = [45, 135, 225, 315].map((lacet, index): PlancheView => ({
    slot: { x: index * 390, y: 780, w: 390, h: 260 },
    titre: `trois quarts, lacet ${String(lacet)}`,
    camera: { vue: 'libre', lacet, hauteur: PLANCHE.quarterPitch },
    calques: [],
  }));
  return [
    {
      slot: { x: 0, y: 0, w: 1040, h: 780 },
      titre: 'plan à l’échelle (nord en haut)',
      camera: { vue: 'dessus', lacet: 0 },
      calques: ['grille', 'emprises', 'portes', 'assises', 'echelle', 'cartouche'],
    },
    {
      slot: { x: 1040, y: 0, w: 520, h: 390 },
      titre: 'caméra du jeu',
      camera: { vue: 'jeu' },
      calques: [],
    },
    ...quarters,
  ];
}

const INK = '#161a28';
const PAPER = '#f3ead8';

/** Titre d'une vue, dans son coin haut gauche. */
export function drawTitle(g: CanvasRenderingContext2D, slot: Slot, text: string): void {
  g.font = '600 12px system-ui, "DejaVu Sans", sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  const width = g.measureText(text).width + 14;
  g.fillStyle = 'rgba(18, 22, 36, 0.78)';
  g.fillRect(slot.x, slot.y, width, 20);
  g.fillStyle = PAPER;
  g.fillText(text, slot.x + 7, slot.y + 10);
  g.strokeStyle = INK;
  g.lineWidth = 1;
  g.strokeRect(slot.x + 0.5, slot.y + 0.5, slot.w - 1, slot.h - 1);
}

function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line === '' ? word : `${line} ${word}`;
    if (line !== '' && g.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line !== '') lines.push(line);
  return lines;
}

export interface Legend {
  readonly titre: string;
  readonly lignes: readonly string[];
  readonly alertes: readonly string[];
  /** Ce qui s'écrit quand il n'y a aucune alerte. */
  readonly vide?: string;
  /** Ce que comptent les alertes (« alerte(s) » par défaut, « constat(s) » au catalogue). */
  readonly intitule?: string;
}

/** Le cartouche de texte: ce que l'image ne dit pas (mesures, moment, alertes). */
export function drawLegend(
  g: CanvasRenderingContext2D,
  legend: Legend,
  slot: Slot = PLANCHE.legend,
): void {
  g.fillStyle = INK;
  g.fillRect(slot.x, slot.y, slot.w, slot.h);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  let y = slot.y + 12;
  const left = slot.x + 14;
  const width = slot.w - 28;
  const bottom = slot.y + slot.h - 10;
  g.font = '700 17px system-ui, "DejaVu Sans", sans-serif';
  g.fillStyle = PAPER;
  g.fillText(legend.titre, left, y);
  y += 28;
  g.font = '12px system-ui, "DejaVu Sans", sans-serif';
  for (const row of legend.lignes)
    for (const line of wrap(g, row, width)) {
      if (y > bottom - 14) return;
      g.fillText(line, left, y);
      y += 16;
    }
  y += 6;
  g.fillStyle = legend.alertes.length === 0 ? '#8fe3b0' : '#ffb3a7';
  const shown = legend.alertes.slice(0, PLANCHE.maxAlerts);
  const rows =
    legend.alertes.length === 0
      ? [legend.vide ?? 'Aucune alerte des calques du plan.']
      : [
          `${String(legend.alertes.length)} ${legend.intitule ?? 'alerte(s)'}:`,
          ...shown.map((alert) => `- ${alert}`),
          ...(legend.alertes.length > shown.length ? ['- (suite dans le diagnostic)'] : []),
        ];
  for (const row of rows)
    for (const line of wrap(g, row, width)) {
      if (y > bottom - 14) return;
      g.fillText(line, left, y);
      y += 16;
    }
}
