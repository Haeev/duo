/**
 * Atlas des façades peintes des immeubles de ville (ADR 0027, décision C). Une colonne par
 * variante (`FACADE_ORDER`), six rangées: vitrine et porte d'immeuble au rez-de-chaussée,
 * étage courant, premier étage à balcon filant, puis grande baie et porte monumentale du
 * rez-de-chaussée d'un édifice. Chaque case est une travée sur la hauteur d'un
 * niveau, dessinée en mètres à la manière encrée de la bible: aplats, encadrements clairs, trait
 * sombre, garde-corps de fonte. Le canal alpha porte le masque des vitres (1: vitre), lu la nuit
 * pour allumer les fenêtres une à une, sans lumière réelle.
 *
 * C'est le script source de la texture: elle se peint au chargement d'un lieu qui a des immeubles,
 * jamais ailleurs, et se règle par `reglages-immeubles.ts`. Rien d'aléatoire hors d'un tirage à
 * graine fixe: la même texture à chaque fois.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat } from 'three';
import {
  CITY_SETTINGS,
  FACADE_LOOKS,
  FACADE_ORDER,
  FACADE_ROW_COUNT,
  FACADE_ROWS,
  type FacadeLook,
} from './reglages-immeubles';

type Ctx = CanvasRenderingContext2D;

/** Tirage à graine fixe (mulberry32), de 0 à 1. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(width: number, height: number): Ctx {
  const node = document.createElement('canvas');
  node.width = width;
  node.height = height;
  const ctx = node.getContext('2d', { willReadFrequently: true });
  if (ctx === null) throw new Error('Canevas 2D indisponible');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return ctx;
}

/** Pinceaux d'une case: couleur et masque des vitres, dessinés ensemble, en mètres, y vers le haut. */
interface Brush {
  readonly paint: Ctx;
  readonly mask: Ctx;
  readonly look: FacadeLook;
  readonly width: number;
  readonly height: number;
  readonly rnd: () => number;
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

function line(
  ctx: Ctx,
  points: readonly (readonly [number, number])[],
  color: string,
  width: number,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function frame(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  width: number,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.strokeRect(x, y, w, h);
}

/** Le mur nu et ses joints: assises de pierre, rangs de brique, ou un enduit à peine taché. */
function wall(b: Brush, rusticated: boolean): void {
  const { paint, look, width, height } = b;
  rect(paint, 0, 0, width, height, look.wall);
  paint.globalAlpha = rusticated ? 0.42 : 0.2;
  if (look.joints === 'aucun') {
    paint.globalAlpha = 0.07;
    for (let i = 0; i < 14; i++)
      rect(
        paint,
        b.rnd() * width,
        b.rnd() * height,
        0.2 + b.rnd() * 0.5,
        0.05 + b.rnd() * 0.12,
        look.line,
      );
  } else {
    const course = look.joints === 'briques' ? 0.25 : rusticated ? 0.42 : 0.5;
    const stone = look.joints === 'briques' ? 0.5 : 1.1;
    for (let k = 0, y = course; y < height; k++, y += course) {
      line(
        paint,
        [
          [0, y],
          [width, y],
        ],
        look.line,
        rusticated ? 0.04 : 0.022,
      );
      // Joints montants alternés d'une assise à l'autre (pas en bossage: les refends sont filants).
      if (!rusticated)
        for (let x = ((k % 2) * stone) / 2; x < width; x += stone)
          line(
            paint,
            [
              [x, y - course],
              [x, y],
            ],
            look.line,
            0.018,
          );
    }
  }
  paint.globalAlpha = 1;
}

/** Garde-corps de fonte: main courante et barreaux, gardés sombres la nuit (hors du masque). */
function railing(b: Brush, x0: number, x1: number, y0: number, y1: number): void {
  const fonte = '#25392F';
  for (const ctx of [b.paint, b.mask]) {
    const color = ctx === b.mask ? '#000' : fonte;
    line(
      ctx,
      [
        [x0, y1],
        [x1, y1],
      ],
      color,
      0.06,
    );
    line(
      ctx,
      [
        [x0, y0 + 0.05],
        [x1, y0 + 0.05],
      ],
      color,
      0.035,
    );
    for (let x = x0 + 0.06; x < x1; x += 0.13)
      line(
        ctx,
        [
          [x, y0],
          [x, y1],
        ],
        color,
        0.022,
      );
    // Un motif courant au milieu: deux cercles par mètre.
    for (let x = x0 + 0.25; x < x1 - 0.1; x += 0.5) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.022;
      ctx.beginPath();
      ctx.arc(x, (y0 + y1) / 2, 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

/** Fenêtre d'étage: encadrement, appui, vitre et petits bois, volets s'il y en a. */
function window(b: Brush, sill: number, height: number, balcony: boolean): void {
  const { paint, mask, look, width } = b;
  const w = look.window.width;
  const x0 = (width - w) / 2;
  const top = sill + height;
  const surround = 0.15;
  if (look.shutter !== null) {
    // Volets ouverts contre le mur, lames horizontales.
    for (const sx of [x0 - surround - w / 2, x0 + w + surround]) {
      rect(paint, sx, sill, w / 2, height, look.shutter);
      paint.globalAlpha = 0.55;
      for (let y = sill + 0.1; y < top; y += 0.11)
        line(
          paint,
          [
            [sx, y],
            [sx + w / 2, y],
          ],
          look.line,
          0.018,
        );
      paint.globalAlpha = 1;
      frame(paint, sx, sill, w / 2, height, look.line, 0.035);
    }
  }
  rect(paint, x0 - surround, sill - 0.02, w + surround * 2, height + surround + 0.02, look.trim);
  frame(
    paint,
    x0 - surround,
    sill - 0.02,
    w + surround * 2,
    height + surround + 0.02,
    look.line,
    0.035,
  );
  // Clé du linteau.
  rect(paint, width / 2 - 0.13, top, 0.26, surround + 0.06, look.trim);
  frame(paint, width / 2 - 0.13, top, 0.26, surround + 0.06, look.line, 0.03);
  // Vitre: sombre en haut (le dedans), un reflet clair en biais.
  rect(paint, x0, sill, w, height, look.glass);
  paint.save();
  paint.beginPath();
  paint.rect(x0, sill, w, height);
  paint.clip();
  paint.globalAlpha = 0.28;
  paint.fillStyle = '#E8F0F2';
  paint.beginPath();
  paint.moveTo(x0, sill + height * 0.35);
  paint.lineTo(x0 + w * 0.55, top);
  paint.lineTo(x0 + w * 0.8, top);
  paint.lineTo(x0, sill + height * 0.05);
  paint.fill();
  paint.restore();
  paint.globalAlpha = 1;
  rect(mask, x0, sill, w, height, '#fff');
  // Petits bois: le meneau et deux traverses, dans la couleur et le masque.
  for (const ctx of [paint, mask]) {
    const color = ctx === mask ? '#000' : look.line;
    line(
      ctx,
      [
        [width / 2, sill],
        [width / 2, top],
      ],
      color,
      0.04,
    );
    for (const k of [1 / 3, 2 / 3])
      line(
        ctx,
        [
          [x0, sill + height * k],
          [x0 + w, sill + height * k],
        ],
        color,
        0.025,
      );
  }
  frame(paint, x0, sill, w, height, look.line, 0.045);
  if (balcony) return;
  // Appui saillant et garde-corps bas d'une porte-fenêtre.
  rect(paint, x0 - surround - 0.08, sill - 0.12, w + surround * 2 + 0.16, 0.12, look.trim);
  frame(paint, x0 - surround - 0.08, sill - 0.12, w + surround * 2 + 0.16, 0.12, look.line, 0.03);
  railing(b, x0, x0 + w, sill, sill + 0.55);
}

/** Bandeau d'étage en bas de la case, souligné d'une ombre. */
function stringCourse(b: Brush): void {
  rect(b.paint, 0, 0, b.width, 0.16, b.look.trim);
  line(
    b.paint,
    [
      [0, 0.16],
      [b.width, 0.16],
    ],
    b.look.line,
    0.03,
  );
  b.paint.globalAlpha = 0.18;
  rect(b.paint, 0, 0.16, b.width, 0.08, b.look.line);
  b.paint.globalAlpha = 1;
}

function floorCell(b: Brush): void {
  wall(b, false);
  stringCourse(b);
  window(b, b.look.window.sill, b.look.window.height, false);
}

function balconyCell(b: Brush): void {
  wall(b, false);
  // Balcon filant: la dalle claire, son ombre portée dessous, la fonte sur toute la travée.
  const slab = 0.2;
  b.paint.globalAlpha = 0.3;
  rect(b.paint, 0, 0, b.width, 0.12, b.look.line);
  b.paint.globalAlpha = 1;
  rect(b.paint, 0, 0.12, b.width, slab, b.look.trim);
  line(
    b.paint,
    [
      [0, 0.12],
      [b.width, 0.12],
    ],
    b.look.line,
    0.035,
  );
  line(
    b.paint,
    [
      [0, 0.12 + slab],
      [b.width, 0.12 + slab],
    ],
    b.look.line,
    0.03,
  );
  const sill = 0.12 + slab;
  window(b, sill, b.look.window.height + b.look.window.sill - 0.1, true);
  railing(b, 0, b.width, sill, sill + 1.0);
}

function shopCell(b: Brush): void {
  const { paint, mask, look, width, height, rnd } = b;
  wall(b, true);
  const pier = 0.35;
  // Piliers clairs aux deux bords: deux vitrines voisines en partagent un.
  rect(paint, 0, 0, pier / 2, height, look.trim);
  rect(paint, width - pier / 2, 0, pier / 2, height, look.trim);
  line(
    paint,
    [
      [pier / 2, 0],
      [pier / 2, height],
    ],
    look.line,
    0.035,
  );
  line(
    paint,
    [
      [width - pier / 2, 0],
      [width - pier / 2, height],
    ],
    look.line,
    0.035,
  );
  // Enseigne en bandeau, lettres suggérées.
  const sign0 = height - 0.95;
  const sign1 = height - 0.35;
  rect(paint, pier / 2, sign0, width - pier, sign1 - sign0, look.sign);
  frame(paint, pier / 2, sign0, width - pier, sign1 - sign0, look.line, 0.04);
  paint.globalAlpha = 0.85;
  let x = pier / 2 + 0.3 + rnd() * 0.3;
  while (x < width - pier / 2 - 0.5) {
    const w = 0.12 + rnd() * 0.16;
    rect(paint, x, sign0 + 0.17, w, 0.26, '#F4EAD2');
    x += w + 0.08 + (rnd() < 0.2 ? 0.25 : 0);
  }
  paint.globalAlpha = 1;
  // Devanture: soubassement de bois, vitrine, porte vitrée sur un côté.
  const x0 = pier / 2 + 0.08;
  const x1 = width - pier / 2 - 0.08;
  const g0 = 0.5;
  const g1 = sign0 - 0.12;
  rect(paint, x0, 0, x1 - x0, sign0 - 0.02, look.wood);
  rect(paint, x0 + 0.08, g0, x1 - x0 - 0.16, g1 - g0, look.glass);
  rect(mask, x0 + 0.08, g0, x1 - x0 - 0.16, g1 - g0, '#fff');
  const doorLeft = rnd() < 0.5;
  const d0 = doorLeft ? x0 + 0.08 : x1 - 0.08 - 0.95;
  rect(paint, d0, 0, 0.95, g1, look.glass);
  rect(mask, d0, 0, 0.95, g1, '#fff');
  // Étalage: quelques formes au pied de la vitrine.
  paint.globalAlpha = 0.85;
  for (let k = 0; k < 6; k++) {
    const ex = x0 + 0.2 + rnd() * (x1 - x0 - 0.6);
    if (ex > d0 - 0.2 && ex < d0 + 1.0) continue;
    rect(
      paint,
      ex,
      g0,
      0.15 + rnd() * 0.25,
      0.2 + rnd() * 0.45,
      ['#C5443D', '#F2C55C', '#EADDBE', '#5E8A72'][k % 4] ?? '#fff',
    );
  }
  paint.globalAlpha = 0.25;
  paint.fillStyle = '#E8F0F2';
  paint.beginPath();
  paint.moveTo(x0 + 0.1, g0 + 1.3);
  paint.lineTo(x0 + 1.1, g1);
  paint.lineTo(x0 + 1.5, g1);
  paint.lineTo(x0 + 0.1, g0 + 0.6);
  paint.fill();
  paint.globalAlpha = 1;
  for (const ctx of [paint, mask]) {
    const color = ctx === mask ? '#000' : look.line;
    frame(ctx, x0 + 0.08, g0, x1 - x0 - 0.16, g1 - g0, color, 0.05);
    frame(ctx, d0, 0, 0.95, g1, color, 0.05);
    line(
      ctx,
      [
        [d0, 2.3],
        [d0 + 0.95, 2.3],
      ],
      color,
      0.035,
    );
  }
  frame(paint, x0, 0, x1 - x0, sign0 - 0.02, look.line, 0.045);
}

function entryCell(b: Brush): void {
  const { paint, mask, look, width } = b;
  wall(b, true);
  const w = Math.min(2.3, width - 0.8);
  const x0 = (width - w) / 2;
  const spring = 2.4;
  const r = w / 2;
  const arch = (ctx: Ctx, grow: number): void => {
    ctx.beginPath();
    ctx.moveTo(x0 - grow, 0);
    ctx.lineTo(x0 - grow, spring);
    ctx.arc(width / 2, spring, r + grow, Math.PI, 0, true);
    ctx.lineTo(x0 + w + grow, 0);
    ctx.closePath();
  };
  // Encadrement de pierre en claveaux, puis la porte cochère et son imposte vitrée.
  paint.fillStyle = look.trim;
  arch(paint, 0.3);
  paint.fill();
  paint.strokeStyle = look.line;
  paint.lineWidth = 0.04;
  paint.stroke();
  for (let k = 1; k < 8; k++) {
    const a = Math.PI - (k * Math.PI) / 8;
    line(
      paint,
      [
        [width / 2 + Math.cos(a) * r, spring + Math.sin(a) * r],
        [width / 2 + Math.cos(a) * (r + 0.3), spring + Math.sin(a) * (r + 0.3)],
      ],
      look.line,
      0.025,
    );
  }
  paint.fillStyle = look.wood;
  arch(paint, 0);
  paint.fill();
  // Imposte: le demi-cercle au-dessus des vantaux.
  paint.fillStyle = look.glass;
  paint.beginPath();
  paint.moveTo(x0, spring);
  paint.arc(width / 2, spring, r, Math.PI, 0, true);
  paint.closePath();
  paint.fill();
  mask.fillStyle = '#fff';
  mask.beginPath();
  mask.moveTo(x0, spring);
  mask.arc(width / 2, spring, r, Math.PI, 0, true);
  mask.closePath();
  mask.fill();
  for (const ctx of [paint, mask]) {
    const color = ctx === mask ? '#000' : look.line;
    for (let k = 1; k < 4; k++) {
      const a = Math.PI - (k * Math.PI) / 4;
      line(
        ctx,
        [
          [width / 2, spring],
          [width / 2 + Math.cos(a) * r, spring + Math.sin(a) * r],
        ],
        color,
        0.035,
      );
    }
    line(
      ctx,
      [
        [x0, spring],
        [x0 + w, spring],
      ],
      color,
      0.05,
    );
  }
  // Vantaux: le joint du milieu, des panneaux moulurés.
  line(
    paint,
    [
      [width / 2, 0],
      [width / 2, spring],
    ],
    look.line,
    0.05,
  );
  for (const px of [x0 + 0.15, width / 2 + 0.15])
    for (const [py, ph] of [
      [0.25, 0.8],
      [1.25, 0.95],
    ] as const)
      frame(paint, px, py, r - 0.3, ph, look.line, 0.03);
  paint.strokeStyle = look.line;
  paint.lineWidth = 0.05;
  arch(paint, 0);
  paint.stroke();
  // Plaque du numéro, à droite de la porte.
  rect(paint, x0 + w + 0.42, 2.0, 0.26, 0.18, '#3B5E8C');
  rect(paint, x0 + w + 0.5, 2.05, 0.1, 0.08, '#F4EAD2');
}

/** Soubassement de pierre d'un édifice: un socle clair, mouluré, qui court sous les baies. */
function plinth(b: Brush, top: number): void {
  rect(b.paint, 0, 0, b.width, top, b.look.trim);
  line(
    b.paint,
    [
      [0, top],
      [b.width, top],
    ],
    b.look.line,
    0.04,
  );
  b.paint.globalAlpha = 0.22;
  rect(b.paint, 0, top - 0.09, b.width, 0.05, b.look.line);
  b.paint.globalAlpha = 1;
}

/**
 * Grande baie d'édifice (siège, administration): fenêtre haute en plein cintre sur un soubassement,
 * encadrement de pierre et clé, imposte à petits bois. Le mur est en bossage (refends filants).
 */
function hallCell(b: Brush): void {
  const { paint, mask, look, width } = b;
  wall(b, true);
  const base = 0.75;
  plinth(b, base);
  const w = Math.min(width - 0.9, 2.0);
  const x0 = (width - w) / 2;
  const spring = 3.0;
  const r = w / 2;
  const opening = (ctx: Ctx, grow: number): void => {
    ctx.beginPath();
    ctx.moveTo(x0 - grow, base);
    ctx.lineTo(x0 - grow, spring);
    ctx.arc(width / 2, spring, r + grow, Math.PI, 0, true);
    ctx.lineTo(x0 + w + grow, base);
    ctx.closePath();
  };
  paint.fillStyle = look.trim;
  opening(paint, 0.22);
  paint.fill();
  paint.strokeStyle = look.line;
  paint.lineWidth = 0.035;
  paint.stroke();
  // Clé de l'arc.
  rect(paint, width / 2 - 0.16, spring + r - 0.05, 0.32, 0.36, look.trim);
  frame(paint, width / 2 - 0.16, spring + r - 0.05, 0.32, 0.36, look.line, 0.03);
  paint.fillStyle = look.glass;
  opening(paint, 0);
  paint.fill();
  mask.fillStyle = '#fff';
  opening(mask, 0);
  mask.fill();
  // Reflet en biais sur la vitre.
  paint.save();
  opening(paint, 0);
  paint.clip();
  paint.globalAlpha = 0.26;
  paint.fillStyle = '#E8F0F2';
  paint.beginPath();
  paint.moveTo(x0, base + 0.9);
  paint.lineTo(x0 + w * 0.6, spring + r);
  paint.lineTo(x0 + w * 0.85, spring + r);
  paint.lineTo(x0, base + 0.3);
  paint.fill();
  paint.restore();
  paint.globalAlpha = 1;
  for (const ctx of [paint, mask]) {
    const color = ctx === mask ? '#000' : look.line;
    // Meneau, imposte et petits bois.
    line(
      ctx,
      [
        [width / 2, base],
        [width / 2, spring + r],
      ],
      color,
      0.04,
    );
    line(
      ctx,
      [
        [x0, spring],
        [x0 + w, spring],
      ],
      color,
      0.045,
    );
    for (const k of [0.36, 0.68])
      line(
        ctx,
        [
          [x0, base + (spring - base) * k],
          [x0 + w, base + (spring - base) * k],
        ],
        color,
        0.025,
      );
    for (let k = 1; k < 4; k++) {
      const a = Math.PI - (k * Math.PI) / 4;
      line(
        ctx,
        [
          [width / 2, spring],
          [width / 2 + Math.cos(a) * r, spring + Math.sin(a) * r],
        ],
        color,
        0.03,
      );
    }
  }
  paint.strokeStyle = look.line;
  paint.lineWidth = 0.045;
  opening(paint, 0);
  paint.stroke();
}

/**
 * Porte monumentale d'édifice: haute porte en plein cintre entre deux pilastres, entablement
 * avec un cartouche (le nom de l'édifice, en lettres suggérées), trois marches de pierre.
 */
function portalCell(b: Brush): void {
  const { paint, mask, look, width } = b;
  wall(b, true);
  const steps = 0.36;
  const pier = 0.34;
  const w = Math.min(width - pier * 2 - 0.3, 2.5);
  const x0 = (width - w) / 2;
  const spring = 2.85;
  const r = w / 2;
  // Pilastres et entablement.
  for (const px of [x0 - pier - 0.08, x0 + w + 0.08]) {
    rect(paint, px, steps, pier, 3.85 - steps, look.trim);
    frame(paint, px, steps, pier, 3.85 - steps, look.line, 0.035);
    rect(paint, px - 0.05, 3.55, pier + 0.1, 0.12, look.trim);
    frame(paint, px - 0.05, 3.55, pier + 0.1, 0.12, look.line, 0.025);
  }
  rect(paint, x0 - pier - 0.2, 3.78, w + pier * 2 + 0.56, 0.36, look.trim);
  frame(paint, x0 - pier - 0.2, 3.78, w + pier * 2 + 0.56, 0.36, look.line, 0.04);
  // Cartouche: bandeau sombre, lettres claires suggérées.
  rect(paint, x0 + 0.15, 3.83, w - 0.3, 0.26, look.sign);
  paint.globalAlpha = 0.9;
  for (let x = x0 + 0.3; x < x0 + w - 0.35; x += 0.2) rect(paint, x, 3.89, 0.11, 0.14, '#F4EAD2');
  paint.globalAlpha = 1;
  // Arc de la porte, vantaux de bois, imposte vitrée en éventail.
  const arch = (ctx: Ctx, grow: number): void => {
    ctx.beginPath();
    ctx.moveTo(x0 - grow, steps);
    ctx.lineTo(x0 - grow, spring);
    ctx.arc(width / 2, spring, r + grow, Math.PI, 0, true);
    ctx.lineTo(x0 + w + grow, steps);
    ctx.closePath();
  };
  paint.fillStyle = look.trim;
  arch(paint, 0.2);
  paint.fill();
  paint.strokeStyle = look.line;
  paint.lineWidth = 0.04;
  paint.stroke();
  paint.fillStyle = look.wood;
  arch(paint, 0);
  paint.fill();
  paint.fillStyle = look.glass;
  paint.beginPath();
  paint.moveTo(x0, spring);
  paint.arc(width / 2, spring, r, Math.PI, 0, true);
  paint.closePath();
  paint.fill();
  mask.fillStyle = '#fff';
  mask.beginPath();
  mask.moveTo(x0, spring);
  mask.arc(width / 2, spring, r, Math.PI, 0, true);
  mask.closePath();
  mask.fill();
  for (const ctx of [paint, mask]) {
    const color = ctx === mask ? '#000' : look.line;
    for (let k = 1; k < 6; k++) {
      const a = Math.PI - (k * Math.PI) / 6;
      line(
        ctx,
        [
          [width / 2, spring],
          [width / 2 + Math.cos(a) * r, spring + Math.sin(a) * r],
        ],
        color,
        0.03,
      );
    }
    line(
      ctx,
      [
        [x0, spring],
        [x0 + w, spring],
      ],
      color,
      0.06,
    );
  }
  line(
    paint,
    [
      [width / 2, steps],
      [width / 2, spring],
    ],
    look.line,
    0.05,
  );
  for (const px of [x0 + 0.14, width / 2 + 0.14])
    for (const [py, ph] of [
      [steps + 0.2, 0.85],
      [steps + 1.25, 1.1],
    ] as const)
      frame(paint, px, py, r - 0.28, ph, look.line, 0.03);
  paint.strokeStyle = look.line;
  paint.lineWidth = 0.05;
  arch(paint, 0);
  paint.stroke();
  // Trois marches, plus larges que la baie.
  for (let k = 0; k < 3; k++) {
    const grow = (2 - k) * 0.16;
    const y = k * (steps / 3);
    rect(paint, x0 - pier - grow, y, w + (pier + grow) * 2, steps / 3, look.trim);
    frame(paint, x0 - pier - grow, y, w + (pier + grow) * 2, steps / 3, look.line, 0.025);
  }
}

/**
 * Baie vitrée en plein cintre d'une gare, du soubassement jusque sous le bandeau: verre à
 * petits fers (deux meneaux, une imposte), éventail de rayons dans l'arc, archivolte de pierre et
 * clé. `doors`: les deux vantaux vitrés d'un porche dans le bas (on entre là).
 */
function stationArch(b: Brush, doors: boolean): void {
  const { paint, mask, look, width, height } = b;
  wall(b, true);
  const base = doors ? 0.12 : 0.55;
  plinth(b, base);
  const w = Math.min(width - (doors ? 0.5 : 0.75), doors ? 2.9 : 2.5);
  const x0 = (width - w) / 2;
  const r = w / 2;
  const spring = height - 0.42 - r;
  const opening = (ctx: Ctx, grow: number): void => {
    ctx.beginPath();
    ctx.moveTo(x0 - grow, base);
    ctx.lineTo(x0 - grow, spring);
    ctx.arc(width / 2, spring, r + grow, Math.PI, 0, true);
    ctx.lineTo(x0 + w + grow, base);
    ctx.closePath();
  };
  // Archivolte et piédroits de pierre claire, clé saillante.
  paint.fillStyle = look.trim;
  opening(paint, 0.2);
  paint.fill();
  paint.strokeStyle = look.line;
  paint.lineWidth = 0.035;
  paint.stroke();
  rect(paint, width / 2 - 0.17, spring + r - 0.04, 0.34, 0.4, look.trim);
  frame(paint, width / 2 - 0.17, spring + r - 0.04, 0.34, 0.4, look.line, 0.03);
  paint.fillStyle = look.glass;
  opening(paint, 0);
  paint.fill();
  mask.fillStyle = '#fff';
  opening(mask, 0);
  mask.fill();
  // Reflet du ciel en biais.
  paint.save();
  opening(paint, 0);
  paint.clip();
  paint.globalAlpha = 0.24;
  paint.fillStyle = '#E8F0F2';
  paint.beginPath();
  paint.moveTo(x0, base + 1.2);
  paint.lineTo(x0 + w * 0.55, spring + r);
  paint.lineTo(x0 + w * 0.8, spring + r);
  paint.lineTo(x0, base + 0.5);
  paint.fill();
  paint.restore();
  paint.globalAlpha = 1;
  const transom = doors ? Math.min(spring, base + 2.5) : spring;
  if (doors) {
    // Deux vantaux de bois vitrés sous l'imposte: cadres sombres, panneau plein en bas.
    for (const ctx of [paint, mask]) {
      const fill = ctx === mask ? '#000' : look.wood;
      rect(ctx, x0, base, w, 0.75, fill);
      for (const px of [x0, width / 2 - 0.06, x0 + w - 0.12])
        rect(ctx, px, base, 0.12, transom - base, fill);
    }
    frame(paint, x0 + 0.12, base + 0.1, w / 2 - 0.25, 0.55, look.line, 0.03);
    frame(paint, width / 2 + 0.1, base + 0.1, w / 2 - 0.25, 0.55, look.line, 0.03);
  }
  for (const ctx of [paint, mask]) {
    const color = ctx === mask ? '#000' : look.line;
    // Meneaux, imposte, traverses et rayons de l'éventail: les fers de la baie.
    for (const k of doors ? [0.5] : [1 / 3, 2 / 3])
      line(
        ctx,
        [
          [x0 + w * k, base],
          [x0 + w * k, spring + (k === 0.5 ? r : r * 0.94)],
        ],
        color,
        doors ? 0.06 : 0.04,
      );
    line(
      ctx,
      [
        [x0, transom],
        [x0 + w, transom],
      ],
      color,
      0.05,
    );
    if (!doors)
      for (const k of [0.33, 0.66])
        line(
          ctx,
          [
            [x0, base + (spring - base) * k],
            [x0 + w, base + (spring - base) * k],
          ],
          color,
          0.022,
        );
    for (let k = 1; k < 8; k++) {
      const a = Math.PI - (k * Math.PI) / 8;
      line(
        ctx,
        [
          [width / 2 + Math.cos(a) * r * 0.22, spring + Math.sin(a) * r * 0.22],
          [width / 2 + Math.cos(a) * r, spring + Math.sin(a) * r],
        ],
        color,
        0.022,
      );
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.025;
    ctx.beginPath();
    ctx.arc(width / 2, spring, r * 0.22, Math.PI, 0, true);
    ctx.stroke();
  }
  paint.strokeStyle = look.line;
  paint.lineWidth = 0.05;
  opening(paint, 0);
  paint.stroke();
}

function arcadeCell(b: Brush): void {
  stationArch(b, false);
}

function porchCell(b: Brush): void {
  stationArch(b, true);
}

/**
 * Étage de gare: haute baie à arc surbaissé entre deux pilastres, appui saillant sur une
 * console, sans balcon ni garde-corps (c'est un bâtiment public, pas un immeuble de rapport).
 */
function stationFloorCell(b: Brush): void {
  const { paint, mask, look, width, height } = b;
  wall(b, false);
  stringCourse(b);
  // Pilastres aux deux bords de la travée: un demi chacun, raccordés d'une case à l'autre.
  for (const px of [0, width - 0.22]) {
    rect(paint, px, 0.16, 0.22, height - 0.16, look.trim);
    line(
      paint,
      [
        [px === 0 ? 0.22 : px, 0.16],
        [px === 0 ? 0.22 : px, height],
      ],
      look.line,
      0.03,
    );
  }
  const w = Math.min(width - 1.0, look.window.width + 0.25);
  const x0 = (width - w) / 2;
  const sill = 0.62;
  const top = height - 0.5;
  const rise = 0.22;
  const opening = (ctx: Ctx, grow: number): void => {
    ctx.beginPath();
    ctx.moveTo(x0 - grow, sill - grow * 0.2);
    ctx.lineTo(x0 - grow, top - rise);
    ctx.quadraticCurveTo(width / 2, top + rise + grow, x0 + w + grow, top - rise);
    ctx.lineTo(x0 + w + grow, sill - grow * 0.2);
    ctx.closePath();
  };
  paint.fillStyle = look.trim;
  opening(paint, 0.16);
  paint.fill();
  paint.strokeStyle = look.line;
  paint.lineWidth = 0.035;
  paint.stroke();
  rect(paint, width / 2 - 0.13, top - 0.06, 0.26, 0.3, look.trim);
  frame(paint, width / 2 - 0.13, top - 0.06, 0.26, 0.3, look.line, 0.03);
  paint.fillStyle = look.glass;
  opening(paint, 0);
  paint.fill();
  mask.fillStyle = '#fff';
  opening(mask, 0);
  mask.fill();
  paint.save();
  opening(paint, 0);
  paint.clip();
  paint.globalAlpha = 0.26;
  paint.fillStyle = '#E8F0F2';
  paint.beginPath();
  paint.moveTo(x0, sill + 0.7);
  paint.lineTo(x0 + w * 0.55, top);
  paint.lineTo(x0 + w * 0.8, top);
  paint.lineTo(x0, sill + 0.2);
  paint.fill();
  paint.restore();
  paint.globalAlpha = 1;
  for (const ctx of [paint, mask]) {
    const color = ctx === mask ? '#000' : look.line;
    line(
      ctx,
      [
        [width / 2, sill],
        [width / 2, top + rise * 0.5],
      ],
      color,
      0.04,
    );
    for (const k of [0.36, 0.7])
      line(
        ctx,
        [
          [x0, sill + (top - sill) * k],
          [x0 + w, sill + (top - sill) * k],
        ],
        color,
        0.025,
      );
  }
  paint.strokeStyle = look.line;
  paint.lineWidth = 0.045;
  opening(paint, 0);
  paint.stroke();
  // Appui de pierre sur deux consoles.
  rect(paint, x0 - 0.2, sill - 0.12, w + 0.4, 0.12, look.trim);
  frame(paint, x0 - 0.2, sill - 0.12, w + 0.4, 0.12, look.line, 0.03);
  for (const cx of [x0 - 0.05, x0 + w - 0.07]) {
    rect(paint, cx, sill - 0.3, 0.12, 0.18, look.trim);
    frame(paint, cx, sill - 0.3, 0.12, 0.18, look.line, 0.025);
  }
}

/**
 * Lettres peintes du nom d'une gare: capitales bâton, traits épais, sur une grille de 4 x 6
 * (y vers le haut), des polylignes par lettre. Le studio les dessine lui-même: la même image sur
 * les deux machines, sans police du système.
 */
const O_SHAPE: number[][] = [
  [1, 0],
  [0, 1],
  [0, 5],
  [1, 6],
  [3, 6],
  [4, 5],
  [4, 1],
  [3, 0],
  [1, 0],
];
const P_SHAPE: number[][] = [
  [0, 0],
  [0, 6],
  [3, 6],
  [4, 5],
  [4, 4],
  [3, 3],
  [0, 3],
];
const C_SHAPE: number[][] = [
  [4, 5],
  [3, 6],
  [1, 6],
  [0, 5],
  [0, 1],
  [1, 0],
  [3, 0],
  [4, 1],
];
const LETTERS: Readonly<Record<string, readonly (readonly number[])[][]>> = {
  A: [
    [
      [0, 0],
      [2, 6],
      [4, 0],
    ],
    [
      [0.8, 2.3],
      [3.2, 2.3],
    ],
  ],
  B: [
    [
      [0, 3],
      [0, 6],
      [3, 6],
      [4, 5],
      [3.3, 3],
      [0, 3],
      [0, 0],
      [3, 0],
      [4, 1],
      [4, 2],
      [3.3, 3],
    ],
  ],
  C: [C_SHAPE],
  D: [
    [
      [0, 0],
      [0, 6],
      [2.4, 6],
      [4, 4.4],
      [4, 1.6],
      [2.4, 0],
      [0, 0],
    ],
  ],
  E: [
    [
      [4, 6],
      [0, 6],
      [0, 0],
      [4, 0],
    ],
    [
      [0, 3],
      [3, 3],
    ],
  ],
  F: [
    [
      [4, 6],
      [0, 6],
      [0, 0],
    ],
    [
      [0, 3],
      [3, 3],
    ],
  ],
  G: [
    [
      [4, 5],
      [3, 6],
      [1, 6],
      [0, 5],
      [0, 1],
      [1, 0],
      [3, 0],
      [4, 1],
      [4, 2.6],
      [2.4, 2.6],
    ],
  ],
  H: [
    [
      [0, 0],
      [0, 6],
    ],
    [
      [4, 0],
      [4, 6],
    ],
    [
      [0, 3],
      [4, 3],
    ],
  ],
  I: [
    [
      [2, 0],
      [2, 6],
    ],
    [
      [1, 6],
      [3, 6],
    ],
    [
      [1, 0],
      [3, 0],
    ],
  ],
  J: [
    [
      [4, 6],
      [4, 1],
      [3, 0],
      [1, 0],
      [0, 1],
    ],
  ],
  K: [
    [
      [0, 0],
      [0, 6],
    ],
    [
      [4, 6],
      [0, 2.4],
    ],
    [
      [1.4, 3.6],
      [4, 0],
    ],
  ],
  L: [
    [
      [0, 6],
      [0, 0],
      [4, 0],
    ],
  ],
  M: [
    [
      [0, 0],
      [0, 6],
      [2, 2.6],
      [4, 6],
      [4, 0],
    ],
  ],
  N: [
    [
      [0, 0],
      [0, 6],
      [4, 0],
      [4, 6],
    ],
  ],
  O: [O_SHAPE],
  P: [P_SHAPE],
  Q: [
    O_SHAPE,
    [
      [2.6, 1.4],
      [4.2, -0.4],
    ],
  ],
  R: [
    P_SHAPE,
    [
      [2, 3],
      [4, 0],
    ],
  ],
  S: [
    [
      [4, 5],
      [3, 6],
      [1, 6],
      [0, 5],
      [0, 4],
      [1, 3],
      [3, 3],
      [4, 2],
      [4, 1],
      [3, 0],
      [1, 0],
      [0, 1],
    ],
  ],
  T: [
    [
      [0, 6],
      [4, 6],
    ],
    [
      [2, 6],
      [2, 0],
    ],
  ],
  U: [
    [
      [0, 6],
      [0, 1],
      [1, 0],
      [3, 0],
      [4, 1],
      [4, 6],
    ],
  ],
  V: [
    [
      [0, 6],
      [2, 0],
      [4, 6],
    ],
  ],
  W: [
    [
      [0, 6],
      [1, 0],
      [2, 4],
      [3, 0],
      [4, 6],
    ],
  ],
  X: [
    [
      [0, 6],
      [4, 0],
    ],
    [
      [4, 6],
      [0, 0],
    ],
  ],
  Y: [
    [
      [0, 6],
      [2, 3],
      [4, 6],
    ],
    [
      [2, 3],
      [2, 0],
    ],
  ],
  Z: [
    [
      [0, 6],
      [4, 6],
      [0, 0],
      [4, 0],
    ],
  ],
  '0': [O_SHAPE],
  '1': [
    [
      [1, 4.6],
      [2.4, 6],
      [2.4, 0],
    ],
  ],
  '2': [
    [
      [0, 5],
      [1, 6],
      [3, 6],
      [4, 5],
      [4, 4],
      [0, 0],
      [4, 0],
    ],
  ],
  '3': [
    [
      [0, 5],
      [1, 6],
      [3, 6],
      [4, 5],
      [3, 3],
      [1.6, 3],
    ],
    [
      [3, 3],
      [4, 2],
      [4, 1],
      [3, 0],
      [1, 0],
      [0, 1],
    ],
  ],
  '4': [
    [
      [3, 0],
      [3, 6],
      [0, 2],
      [4, 2],
    ],
  ],
  '5': [
    [
      [4, 6],
      [0, 6],
      [0, 3.4],
      [3, 3.4],
      [4, 2.4],
      [4, 1],
      [3, 0],
      [0, 0],
    ],
  ],
  '6': [
    [
      [4, 5],
      [3, 6],
      [1, 6],
      [0, 5],
      [0, 1],
      [1, 0],
      [3, 0],
      [4, 1],
      [4, 2.4],
      [3, 3.4],
      [0, 3.4],
    ],
  ],
  '7': [
    [
      [0, 6],
      [4, 6],
      [1.4, 0],
    ],
  ],
  '8': [
    [
      [1, 3],
      [0, 4],
      [0, 5],
      [1, 6],
      [3, 6],
      [4, 5],
      [4, 4],
      [3, 3],
      [1, 3],
      [0, 2],
      [0, 1],
      [1, 0],
      [3, 0],
      [4, 1],
      [4, 2],
      [3, 3],
    ],
  ],
  '9': [
    [
      [0, 1],
      [1, 0],
      [3, 0],
      [4, 1],
      [4, 5],
      [3, 6],
      [1, 6],
      [0, 5],
      [0, 3.6],
      [1, 2.6],
      [4, 2.6],
    ],
  ],
  '-': [
    [
      [0.8, 3],
      [3.2, 3],
    ],
  ],
  '.': [
    [
      [1.8, 0],
      [2.2, 0],
    ],
  ],
  "'": [
    [
      [2, 6],
      [1.6, 4.6],
    ],
  ],
};
/** Accents: la lettre de base et un trait au-dessus (aigu, grave, circonflexe, tréma, cédille). */
const ACCENTS: Readonly<Record<string, readonly [string, string]>> = {
  À: ['A', 'grave'],
  Â: ['A', 'circ'],
  Ç: ['C', 'cedille'],
  É: ['E', 'aigu'],
  È: ['E', 'grave'],
  Ê: ['E', 'circ'],
  Ë: ['E', 'trema'],
  Î: ['I', 'circ'],
  Ï: ['I', 'trema'],
  Ô: ['O', 'circ'],
  Ù: ['U', 'grave'],
  Û: ['U', 'circ'],
  Ü: ['U', 'trema'],
};
const MARKS: Readonly<Record<string, readonly (readonly number[])[][]>> = {
  aigu: [
    [
      [1.6, 6.7],
      [2.6, 7.6],
    ],
  ],
  grave: [
    [
      [1.4, 7.6],
      [2.4, 6.7],
    ],
  ],
  circ: [
    [
      [1, 6.7],
      [2, 7.5],
      [3, 6.7],
    ],
  ],
  trema: [
    [
      [1.1, 7.1],
      [1.3, 7.1],
    ],
    [
      [2.7, 7.1],
      [2.9, 7.1],
    ],
  ],
  cedille: [
    [
      [2, 0],
      [2.2, -0.8],
      [1.4, -1.3],
    ],
  ],
};
/** Avance d'une lettre et d'une espace (unités de la grille), hauteur de la bande (unités). */
const LETTER_ADVANCE = 5.6;
const SPACE_ADVANCE = 3.4;
const BAND_UNITS = 10;

function glyph(char: string): readonly (readonly number[])[][] {
  const accent = ACCENTS[char];
  if (accent !== undefined) return [...(LETTERS[accent[0]] ?? []), ...(MARKS[accent[1]] ?? [])];
  return LETTERS[char] ?? [];
}

/**
 * Peint un nom dans une bande à l'image du bandeau du fronton (`aspect`: largeur sur hauteur du
 * bandeau tel qu'il est posé), puis la range en `strips` bandes d'une case de l'atlas: la
 * première en haut de la case, la suivante dessous. Lettres crème sur fond sombre.
 */
function paintSign(
  ctx: Ctx,
  x: number,
  y: number,
  size: number,
  text: string,
  aspect: number,
): void {
  const sign = CITY_SETTINGS.station.sign;
  const strips = sign.strips;
  const band = canvas(size * strips, Math.round(size / strips));
  band.fillStyle = sign.band;
  band.fillRect(0, 0, band.canvas.width, band.canvas.height);
  const widthUnits = BAND_UNITS * aspect;
  let advance = 0;
  for (const char of text) advance += char === ' ' ? SPACE_ADVANCE : LETTER_ADVANCE;
  advance -= LETTER_ADVANCE - 4;
  // Lettres de 6 unités dans une bande de 10, rapetissées si le nom est long.
  const fit = Math.min(1, (widthUnits - 2.4) / Math.max(1, advance));
  const sx = band.canvas.width / widthUnits;
  const sy = band.canvas.height / BAND_UNITS;
  band.save();
  band.setTransform(
    sx * fit,
    0,
    0,
    -sy * fit,
    ((widthUnits - advance * fit) / 2) * sx,
    band.canvas.height - ((BAND_UNITS - 6 * fit) / 2) * sy,
  );
  band.strokeStyle = sign.letters;
  band.lineWidth = 0.95;
  band.lineCap = 'round';
  band.lineJoin = 'round';
  let at = 0;
  for (const char of text) {
    if (char === ' ') {
      at += SPACE_ADVANCE;
      continue;
    }
    for (const stroke of glyph(char)) {
      band.beginPath();
      stroke.forEach(([px = 0, py = 0], i) => {
        if (i === 0) band.moveTo(at + px, py);
        else band.lineTo(at + px, py);
      });
      band.stroke();
    }
    at += LETTER_ADVANCE;
  }
  band.restore();
  const h = band.canvas.height;
  for (let k = 0; k < strips; k++)
    ctx.drawImage(band.canvas, k * size, 0, size, h, x, y + k * h, size, h);
}

/** Largeur sur hauteur du bandeau du nom, tel que le fronton le pose. */
export function signAspect(): number {
  const f = CITY_SETTINGS.station.fronton;
  return (f.width - f.band.margin * 2) / (f.attic - f.band.inset * 2);
}

const PAINTERS: Record<number, (b: Brush) => void> = {
  [FACADE_ROWS.shop]: shopCell,
  [FACADE_ROWS.entry]: entryCell,
  [FACADE_ROWS.floor]: floorCell,
  [FACADE_ROWS.balcony]: balconyCell,
  [FACADE_ROWS.hall]: hallCell,
  [FACADE_ROWS.portal]: portalCell,
  [FACADE_ROWS.arcade]: arcadeCell,
  [FACADE_ROWS.porch]: porchCell,
  [FACADE_ROWS.station]: stationFloorCell,
};

/** Hauteur nominale d'une case (m): rez-de-chaussée ou étage courant. */
function cellHeight(row: number): number {
  return row === FACADE_ROWS.floor || row === FACADE_ROWS.balcony || row === FACADE_ROWS.station
    ? 3.2
    : CITY_SETTINGS.groundFloor;
}

/**
 * Peint l'atlas: RVB en valeurs d'écran (le rendu encré peint ainsi), alpha au masque des vitres.
 * Les lignes sont rangées du bas vers le haut (rangée 0 en bas, comme la lit le nuanceur). La
 * rangée `sign` porte les noms peints des gares du lieu (`signs`, une colonne chacun, dans
 * l'ordre de `placeSigns`).
 */
export function paintFacadeAtlas(signs: readonly string[] = []): {
  data: Uint8Array;
  width: number;
  height: number;
} {
  const size = CITY_SETTINGS.atlas.cell;
  const width = size * FACADE_ORDER.length;
  const height = size * FACADE_ROW_COUNT;
  const paint = canvas(width, height);
  const mask = canvas(width, height);
  mask.fillStyle = '#000';
  mask.fillRect(0, 0, width, height);
  FACADE_ORDER.forEach((style, col) => {
    const look = FACADE_LOOKS[style];
    for (let row = 0; row < FACADE_ROW_COUNT; row++) {
      if (row === FACADE_ROWS.sign) {
        const text = signs[col];
        const y = (FACADE_ROW_COUNT - 1 - row) * size;
        if (text !== undefined) paintSign(paint, col * size, y, size, text, signAspect());
        else {
          paint.fillStyle = CITY_SETTINGS.station.sign.band;
          paint.fillRect(col * size, y, size, size);
        }
        continue;
      }
      const metresHigh = cellHeight(row);
      const at = (ctx: Ctx): void => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(col * size, (FACADE_ROW_COUNT - 1 - row) * size, size, size);
        ctx.clip();
        // Repère de la case en mètres: origine au pied gauche, y vers le haut.
        ctx.translate(col * size, (FACADE_ROW_COUNT - row) * size);
        ctx.scale(size / look.bay, -size / metresHigh);
      };
      at(paint);
      at(mask);
      PAINTERS[row]?.({
        paint,
        mask,
        look,
        width: look.bay,
        height: metresHigh,
        rnd: random(7919 * (col + 1) + row * 131),
      });
      paint.restore();
      mask.restore();
    }
  });
  const color = paint.getImageData(0, 0, width, height).data;
  const glass = mask.getImageData(0, 0, width, height).data;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const from = (height - 1 - y) * width * 4;
    const to = y * width * 4;
    for (let x = 0; x < width * 4; x += 4) {
      data[to + x] = color[from + x] ?? 0;
      data[to + x + 1] = color[from + x + 1] ?? 0;
      data[to + x + 2] = color[from + x + 2] ?? 0;
      data[to + x + 3] = glass[from + x] ?? 0;
    }
  }
  return { data, width, height };
}

/** La texture de l'atlas, filtrée et mipmappée; l'appelant la libère. */
export function createFacadeAtlas(signs: readonly string[] = []): DataTexture {
  const { data, width, height } = paintFacadeAtlas(signs);
  const texture = new DataTexture(data, width, height, RGBAFormat);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Uniformes de l'atlas pour le nuanceur: colonnes, rangées, marge d'une case, part allumée. */
export function facadeAtlasUniform(): [number, number, number, number] {
  return [
    FACADE_ORDER.length,
    FACADE_ROW_COUNT,
    1.5 / CITY_SETTINGS.atlas.cell,
    CITY_SETTINGS.litShare,
  ];
}
