/**
 * Peinture d'une devanture de boutique dans sa case de l'atlas des façades (`facades-peintes.ts`):
 * le bois peint, l'enseigne aux lettres du studio, le store, la porte vitrée, et derrière la vitre
 * l'étalage qui dit le commerce. Tout vient du fichier du genre (`devantures/<genre>.json`); ce
 * fichier ne connaît que des motifs (une miche, un chapeau, un bocal), jamais une boutique.
 *
 * Repère d'une case: mètres, origine au pied gauche, y vers le haut. Le masque (vitres) dit ce qui
 * s'éclaire le soir: le dedans de la vitrine et les lettres de l'enseigne.
 */
import type { ShopKind, ShopMotif, ShopShelf } from './devantures';
import { strokeText, textUnits } from './lettres-peintes';
import { SHOP_SETTINGS } from './reglages-immeubles';

type Ctx = CanvasRenderingContext2D;
const INK = SHOP_SETTINGS.line;

/** Teinte rapprochée du blanc (`by` > 0) ou du noir (`by` < 0). */
function shade(color: string, by: number): string {
  const n = Number.parseInt(color.slice(1), 16);
  const to = by > 0 ? 255 : 0;
  const k = Math.abs(by);
  const part = (shift: number): string =>
    Math.round(((n >> shift) & 255) * (1 - k) + to * k)
      .toString(16)
      .padStart(2, '0');
  return `#${part(16)}${part(8)}${part(0)}`;
}

/** Un motif se peint dans une case de 1 sur 1: x de -0,5 à 0,5, posé sur y = 0, trait compris. */
interface Pen {
  readonly ctx: Ctx;
  readonly color: string;
}

function rect(p: Pen, x: number, y: number, w: number, h: number, fill = p.color): void {
  p.ctx.fillStyle = fill;
  p.ctx.fillRect(x, y, w, h);
  p.ctx.strokeRect(x, y, w, h);
}

function oval(p: Pen, x: number, y: number, rx: number, ry: number, fill = p.color): void {
  p.ctx.fillStyle = fill;
  p.ctx.beginPath();
  p.ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  p.ctx.fill();
  p.ctx.stroke();
}

function shape(p: Pen, points: readonly (readonly [number, number])[], fill = p.color): void {
  p.ctx.fillStyle = fill;
  p.ctx.beginPath();
  points.forEach(([x, y], i) => {
    if (i === 0) p.ctx.moveTo(x, y);
    else p.ctx.lineTo(x, y);
  });
  p.ctx.closePath();
  p.ctx.fill();
  p.ctx.stroke();
}

function stroke(p: Pen, points: readonly (readonly [number, number])[]): void {
  p.ctx.beginPath();
  points.forEach(([x, y], i) => {
    if (i === 0) p.ctx.moveTo(x, y);
    else p.ctx.lineTo(x, y);
  });
  p.ctx.stroke();
}

const CREAM = '#F4EAD2';

const MOTIFS: Readonly<Record<ShopMotif, (p: Pen) => void>> = {
  miche: (p) => {
    oval(p, 0, 0.3, 0.46, 0.3);
    for (const x of [-0.18, 0.02, 0.22])
      stroke(p, [
        [x - 0.06, 0.4],
        [x + 0.06, 0.54],
      ]);
  },
  baguettes: (p) => {
    // Un panier de baguettes debout.
    for (const [x, lean] of [
      [-0.22, -0.1],
      [-0.06, -0.02],
      [0.1, 0.04],
      [0.25, 0.12],
    ] as const)
      shape(p, [
        [x - 0.06, 0.2],
        [x + 0.06, 0.2],
        [x + 0.06 + lean, 1],
        [x - 0.05 + lean, 1],
      ]);
    rect(p, -0.36, 0, 0.72, 0.36, '#8A6238');
  },
  gateau: (p) => {
    rect(p, -0.08, 0, 0.16, 0.22, CREAM);
    rect(p, -0.42, 0.22, 0.84, 0.08, CREAM);
    rect(p, -0.32, 0.3, 0.64, 0.32);
    oval(p, 0, 0.7, 0.08, 0.08, '#B5333A');
  },
  tasse: (p) => {
    rect(p, -0.42, 0, 0.84, 0.09, CREAM);
    oval(p, 0.3, 0.32, 0.15, 0.13, 'rgba(0,0,0,0)');
    shape(p, [
      [-0.3, 0.54],
      [0.26, 0.54],
      [0.17, 0.09],
      [-0.21, 0.09],
    ]);
  },
  bouteille: (p) => {
    shape(p, [
      [-0.2, 0],
      [0.2, 0],
      [0.2, 0.56],
      [0.08, 0.72],
      [0.08, 0.98],
      [-0.08, 0.98],
      [-0.08, 0.72],
      [-0.2, 0.56],
    ]);
    rect(p, -0.2, 0.16, 0.4, 0.24, CREAM);
  },
  chapeau: (p) => {
    // Sur son pied de bois.
    rect(p, -0.04, 0, 0.08, 0.3, '#8A6238');
    shape(p, [
      [-0.3, 0.4],
      [0.3, 0.4],
      [0.27, 0.94],
      [0.04, 0.88],
      [-0.25, 0.98],
    ]);
    rect(p, -0.3, 0.42, 0.6, 0.13, INK);
    oval(p, 0, 0.36, 0.5, 0.11);
  },
  livre: (p) => {
    rect(p, -0.4, 0, 0.8, 0.94);
    rect(p, -0.4, 0.66, 0.8, 0.1, CREAM);
  },
  bocal: (p) => {
    rect(p, -0.32, 0, 0.64, 0.68, '#C9D6CF');
    rect(p, -0.32, 0, 0.64, 0.5);
    rect(p, -0.24, 0.68, 0.48, 0.16, '#B08A4E');
  },
  flacon: (p) => {
    rect(p, -0.24, 0, 0.48, 0.55);
    rect(p, -0.09, 0.55, 0.18, 0.25, CREAM);
    rect(p, -0.24, 0.14, 0.48, 0.2, CREAM);
  },
  croix: (p) => {
    shape(p, [
      [-0.16, 0],
      [0.16, 0],
      [0.16, 0.34],
      [0.5, 0.34],
      [0.5, 0.66],
      [0.16, 0.66],
      [0.16, 1],
      [-0.16, 1],
      [-0.16, 0.66],
      [-0.5, 0.66],
      [-0.5, 0.34],
      [-0.16, 0.34],
    ]);
  },
  cagette: (p) => {
    for (let i = 0; i < 4; i++) oval(p, -0.33 + i * 0.22, 0.5, 0.13, 0.14);
    for (let i = 0; i < 3; i++) oval(p, -0.22 + i * 0.22, 0.66, 0.13, 0.13, shade(p.color, 0.15));
    rect(p, -0.48, 0, 0.96, 0.42, '#C49A62');
    stroke(p, [
      [-0.48, 0.21],
      [0.48, 0.21],
    ]);
  },
  bobine: (p) => {
    rect(p, -0.26, 0.12, 0.52, 0.56);
    for (const y of [0, 0.68]) rect(p, -0.36, y, 0.72, 0.12, '#B98A5A');
  },
  etoffe: (p) => {
    // Un rouleau debout, le pan qui tombe devant.
    rect(p, -0.3, 0, 0.36, 0.95);
    rect(p, 0.06, 0, 0.3, 0.66, shade(p.color, 0.2));
    oval(p, -0.12, 0.95, 0.18, 0.06, CREAM);
  },
  horloge: (p) => {
    rect(p, -0.36, 0, 0.72, 0.16);
    oval(p, 0, 0.56, 0.42, 0.42);
    oval(p, 0, 0.56, 0.31, 0.31, CREAM);
    stroke(p, [
      [0, 0.8],
      [0, 0.56],
      [0.16, 0.48],
    ]);
  },
  lampe: (p) => {
    // Suspension: elle pend du haut de sa case.
    stroke(p, [
      [0, 1],
      [0, 0.5],
    ]);
    oval(p, 0, 0.16, 0.14, 0.14, '#FFF3C4');
    shape(p, [
      [-0.42, 0.2],
      [0.42, 0.2],
      [0.12, 0.55],
      [-0.12, 0.55],
    ]);
  },
  'lampe-a-pied': (p) => {
    rect(p, -0.24, 0, 0.48, 0.09, '#8A6238');
    rect(p, -0.05, 0.09, 0.1, 0.42, '#8A6238');
    shape(p, [
      [-0.42, 0.5],
      [0.42, 0.5],
      [0.2, 0.96],
      [-0.2, 0.96],
    ]);
  },
  valise: (p) => {
    rect(p, -0.14, 0.6, 0.28, 0.12, INK);
    rect(p, -0.47, 0, 0.94, 0.62);
    for (const x of [-0.3, 0.2]) rect(p, x, 0, 0.1, 0.62, '#D9B87A');
  },
  vase: (p) => {
    shape(p, [
      [-0.16, 0],
      [0.16, 0],
      [0.34, 0.36],
      [0.12, 0.66],
      [0.2, 0.86],
      [-0.2, 0.86],
      [-0.12, 0.66],
      [-0.34, 0.36],
    ]);
  },
  boite: (p) => {
    rect(p, -0.4, 0, 0.8, 0.42);
    rect(p, -0.32, 0.42, 0.64, 0.36, shade(p.color, 0.28));
    stroke(p, [
      [0, 0],
      [0, 0.42],
    ]);
  },
  fromage: (p) => {
    rect(p, -0.42, 0, 0.84, 0.34);
    oval(p, 0, 0.36, 0.42, 0.13, shade(p.color, 0.3));
    shape(
      p,
      [
        [0, 0.36],
        [0.34, 0.29],
        [0.12, 0.24],
      ],
      '#FBF3DC',
    );
  },
  jambon: (p) => {
    stroke(p, [
      [0, 1],
      [0, 0.76],
    ]);
    rect(p, -0.06, 0.62, 0.12, 0.2, CREAM);
    oval(p, 0, 0.34, 0.27, 0.34);
  },
  pipe: (p) => {
    shape(p, [
      [-0.46, 0.16],
      [-0.4, 0.06],
      [-0.12, 0.06],
      [0.44, 0.58],
      [0.38, 0.68],
      [-0.1, 0.24],
      [-0.12, 0.56],
      [-0.48, 0.56],
    ]);
    rect(p, -0.5, 0.52, 0.4, 0.09, '#D9B87A');
  },
  bidon: (p) => {
    rect(p, -0.36, 0, 0.72, 0.66);
    shape(p, [
      [-0.36, 0.66],
      [0.36, 0.66],
      [0.14, 0.86],
      [-0.14, 0.86],
    ]);
    rect(p, -0.09, 0.86, 0.18, 0.12, '#D4A33E');
    rect(p, -0.24, 0.18, 0.48, 0.28, CREAM);
  },
  journal: (p) => {
    rect(p, -0.4, 0, 0.8, 0.96);
    rect(p, -0.32, 0.76, 0.64, 0.1, INK);
    rect(p, -0.32, 0.36, 0.3, 0.3, '#8C99A3');
    for (const [x, y, w] of [
      [0.06, 0.6, 0.26],
      [0.06, 0.48, 0.26],
      [0.06, 0.38, 0.26],
      [-0.32, 0.24, 0.64],
      [-0.32, 0.12, 0.64],
    ] as const)
      stroke(p, [
        [x, y],
        [x + w, y],
      ]);
  },
  bouquet: (p) => {
    for (const x of [-0.2, 0, 0.2])
      stroke(p, [
        [x * 0.6, 0.3],
        [x * 1.5, 0.62],
      ]);
    oval(p, 0, 0.56, 0.42, 0.2, '#5F8150');
    for (const [x, y] of [
      [-0.3, 0.66],
      [-0.08, 0.84],
      [0.16, 0.7],
      [0.34, 0.84],
      [0.02, 0.58],
    ] as const)
      oval(p, x, y, 0.14, 0.13);
    shape(
      p,
      [
        [-0.2, 0],
        [0.2, 0],
        [0.28, 0.4],
        [-0.28, 0.4],
      ],
      '#8C99A3',
    );
  },
};

/** Une rangée d'articles entre `x0` et `x1`, posés sur `y`, hauts d'au plus `high` (m). */
function row(
  ctx: Ctx,
  shelf: ShopShelf,
  x0: number,
  x1: number,
  y: number,
  high: number,
  hung: boolean,
): void {
  const slot = (x1 - x0) / shelf.nombre;
  for (let i = 0; i < shelf.nombre; i++) {
    // Hauteurs à peine inégales, toujours les mêmes: un rang de vrais objets, pas une frise.
    const uneven = 1 - 0.14 * (((i * 7) % 5) / 4);
    const tall = high * (hung ? 1 : uneven);
    // Un dos de livre est étroit, une valise est large: la case se borne au plus petit côté.
    const wide = Math.min(slot * 0.98, high * 1.7);
    ctx.save();
    ctx.translate(x0 + slot * (i + 0.5), y);
    ctx.scale(wide, tall);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.022 / Math.sqrt(wide * tall);
    MOTIFS[shelf.motif]({ ctx, color: shelf.couleurs[i % shelf.couleurs.length] ?? CREAM });
    ctx.restore();
  }
}

function board(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  ink = 0.03,
): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink;
  ctx.strokeRect(x, y, w, h);
}

/** Peint la devanture d'un genre dans la case courante (`paint` la couleur, `mask` ce qui s'éclaire). */
export function paintShop(
  paint: Ctx,
  mask: Ctx,
  kind: ShopKind,
  width: number,
  height: number,
): void {
  const { bois, lettres, fond } = kind.couleurs;
  const light = shade(bois, 0.2);
  const dark = shade(bois, -0.28);
  const pier = 0.17;
  const sign0 = height - 1.02;
  const sign1 = height - 0.36;
  board(paint, 0, 0, width, height, bois, 0.05);
  // Pilastres de bois aux deux bords, socle et chapiteau.
  for (const x of [0, width - pier]) {
    board(paint, x, 0, pier, sign0, light);
    board(paint, x, 0, pier, 0.32, dark);
  }
  // Enseigne: bandeau sombre, lettres peintes, corniche de bois au-dessus.
  board(paint, 0.06, sign0, width - 0.12, sign1 - sign0, dark, 0.04);
  board(paint, 0, sign1, width, 0.12, light);
  const units = textUnits(kind.enseigne);
  const letter = 0.4 / 6;
  const fit = Math.min(1, (width - 0.6) / (units * letter));
  for (const ctx of [paint, mask]) {
    ctx.save();
    ctx.translate((width - units * letter * fit) / 2, sign0 + (sign1 - sign0 - 0.4) / 2);
    ctx.scale(letter * fit, letter);
    ctx.strokeStyle = ctx === mask ? '#fff' : lettres;
    ctx.lineWidth = 1.05;
    strokeText(ctx, kind.enseigne);
    ctx.restore();
  }
  // Vitrine d'un côté, porte vitrée de l'autre.
  const doorWide = 0.86;
  const left = kind.porte === 'gauche';
  const in0 = pier + 0.05;
  const in1 = width - pier - 0.05;
  const d0 = left ? in0 : in1 - doorWide;
  const w0 = left ? in0 + doorWide + 0.1 : in0;
  const w1 = left ? in1 : in1 - doorWide - 0.1;
  const sill = 0.42;
  const top = sign0 - 0.06;
  // Soubassement à panneaux.
  for (let k = 0; k < 2; k++)
    board(paint, w0 + 0.07 + ((w1 - w0) / 2) * k, 0.09, (w1 - w0) / 2 - 0.14, sill - 0.19, light);
  // Le dedans: fond, sol de la vitrine, étagères et articles.
  board(paint, w0, sill, w1 - w0, top - sill, fond, 0.05);
  mask.fillStyle = '#fff';
  mask.fillRect(w0, sill, w1 - w0, top - sill);
  // Le store et les pendus prennent le haut; les rangées se partagent le reste, la première plus
  // haute (c'est elle qu'on voit du trottoir).
  const awning = kind.store === null ? 0 : 0.3;
  const hung = kind.pendus === undefined ? 0 : 0.5;
  const room = top - awning - hung - sill - 0.06;
  const share = kind.etageres.reduce((sum, _, i) => sum + 1 - 0.14 * i, 0);
  let y = sill + 0.03;
  kind.etageres.forEach((shelf, i) => {
    const step = (room * (1 - 0.14 * i)) / share;
    board(paint, w0 + 0.03, y - 0.03, w1 - w0 - 0.06, 0.06, shade(bois, 0.35), 0.018);
    row(paint, shelf, w0 + 0.08, w1 - 0.08, y + 0.03, Math.min(0.95, step - 0.09), false);
    // Étiquettes de prix piquées sur le chant de l'étagère.
    if (i < 2)
      for (let k = 0; k < 3; k++)
        board(
          paint,
          w0 + 0.22 + ((w1 - w0 - 0.4) / 3) * (k + 0.3),
          y - 0.05,
          0.13,
          0.09,
          CREAM,
          0.012,
        );
    y += step;
  });
  if (kind.pendus !== undefined)
    row(paint, kind.pendus, w0 + 0.15, w1 - 0.15, top - awning - hung + 0.02, hung, true);
  // Porte: panneau plein en bas, grande vitre, poignée; on devine la lumière du magasin.
  board(paint, d0, 0, doorWide, top, light, 0.045);
  board(paint, d0 + 0.12, 0.14, doorWide - 0.24, 0.5, bois);
  board(paint, d0 + 0.12, 0.78, doorWide - 0.24, 1.3, shade(fond, 0.12));
  board(paint, d0 + 0.12, 2.2, doorWide - 0.24, top - 2.2 - 0.08, shade(fond, 0.12));
  mask.fillRect(d0 + 0.12, 0.78, doorWide - 0.24, 1.3);
  mask.fillRect(d0 + 0.12, 2.2, doorWide - 0.24, top - 2.2 - 0.08);
  board(paint, d0 + 0.24, 1.35, doorWide - 0.48, 0.24, CREAM, 0.02);
  board(paint, left ? d0 + doorWide - 0.1 : d0 + 0.04, 1.0, 0.06, 0.2, '#D4A33E', 0.015);
  // Reflet du ciel en biais: une vitre, pas un étal ouvert.
  paint.save();
  paint.beginPath();
  paint.rect(w0, sill, w1 - w0, top - sill);
  paint.clip();
  paint.globalAlpha = 0.13;
  paint.fillStyle = '#E8F0F2';
  for (const [at, wide] of [
    [0.15, 0.34],
    [0.62, 0.12],
  ] as const) {
    const x = w0 + (w1 - w0) * at;
    paint.beginPath();
    paint.moveTo(x, sill);
    paint.lineTo(x + wide, sill);
    paint.lineTo(x + wide + 0.75, top);
    paint.lineTo(x + 0.75, top);
    paint.fill();
  }
  paint.restore();
  // Le cadre de la vitrine, repassé par-dessus.
  for (const ctx of [paint, mask]) {
    ctx.strokeStyle = ctx === mask ? '#000' : INK;
    ctx.lineWidth = 0.055;
    ctx.strokeRect(w0, sill, w1 - w0, top - sill);
  }
  if (kind.store === null) return;
  // Store replié à moitié: une bande de toile rayée à festons, son ombre sur la vitre.
  const [a, c] = kind.store;
  const s1 = sign0 + 0.02;
  const s0 = s1 - 0.36;
  const stripes = 12;
  const each = (width - 0.12) / stripes;
  paint.globalAlpha = 0.3;
  paint.fillStyle = INK;
  paint.fillRect(0.06, s0 - 0.2, width - 0.12, 0.2);
  paint.globalAlpha = 1;
  for (let k = 0; k < stripes; k++) {
    const x = 0.06 + k * each;
    paint.fillStyle = k % 2 === 0 ? a : c;
    paint.strokeStyle = INK;
    paint.lineWidth = 0.02;
    paint.beginPath();
    paint.moveTo(x, s1);
    paint.lineTo(x, s0);
    paint.quadraticCurveTo(x + each / 2, s0 - 0.13, x + each, s0);
    paint.lineTo(x + each, s1);
    paint.closePath();
    paint.fill();
    paint.stroke();
    mask.fillStyle = '#000';
    mask.beginPath();
    mask.moveTo(x, s1);
    mask.lineTo(x, s0);
    mask.quadraticCurveTo(x + each / 2, s0 - 0.13, x + each, s0);
    mask.lineTo(x + each, s1);
    mask.fill();
  }
}
