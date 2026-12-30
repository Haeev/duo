/**
 * La pièce grise, vue de face: couchettes, poêle, fenêtre noire, lampe, poignée au bout de son câble.
 * Formes simples, aucun personnage hors les deux joueurs.
 */
import type { CableView } from '../../simulation/cable/lecture';
import { ROOM } from '../../simulation/cable/reglages';

const GREY = {
  void: '#0c0c0c',
  wall: '#2b2b2b',
  plank: '#262626',
  floor: '#1d1d1d',
  wood: '#4a4a4a',
  cloth: '#5f5f5f',
  iron: '#151515',
  line: '#8c8c8c',
  other: '#6e6e6e',
  me: '#b4b4b4',
  glow: '#d8d8d8',
} as const;

/** Lueur qui bouge sans jamais sauter. */
const flicker = (clock: number, seed: number): number =>
  0.7 + 0.15 * Math.sin(clock * 2.3 + seed) + 0.1 * Math.sin(clock * 5.1 + 2 * seed);

type Pen = CanvasRenderingContext2D;

function box(pen: Pen, colour: string, x: number, y: number, w: number, h: number): void {
  pen.fillStyle = colour;
  pen.fillRect(x, y, w, h);
}

function halo(pen: Pen, x: number, y: number, radius: number, strength: number): void {
  const light = pen.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, `rgba(230, 230, 230, ${String(strength)})`);
  light.addColorStop(1, 'rgba(230, 230, 230, 0)');
  pen.fillStyle = light;
  pen.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

function rope(
  pen: Pen,
  from: readonly [number, number],
  to: readonly [number, number],
  width: number,
  colour: string = GREY.line,
): void {
  pen.strokeStyle = colour;
  pen.lineWidth = width;
  pen.lineCap = 'round';
  pen.beginPath();
  pen.moveTo(...from);
  pen.lineTo(...to);
  pen.stroke();
}

/** Les meubles, en mètres, l'origine en haut à gauche de la pièce. */
function drawFurniture(pen: Pen, clock: number): void {
  const { width, height, bunks, stove, window: pane, lamp } = ROOM;
  box(pen, GREY.wall, 0, 0, width, height);
  for (let x = 0.5; x < width; x += 0.5) box(pen, GREY.plank, x, 0, 0.02, height);
  box(pen, GREY.floor, 0, height, width, 0.35);
  // La fenêtre: noire, et rien derrière.
  box(pen, GREY.wood, pane - 0.4, 0.65, 0.8, 0.85);
  box(pen, '#000', pane - 0.33, 0.72, 0.66, 0.71);
  // Deux couchettes superposées, tenues par leurs montants.
  for (const y of [1.0, 2.1]) {
    box(pen, GREY.cloth, bunks.x + 0.06, y - 0.14, bunks.width - 0.12, 0.14);
    box(pen, GREY.wood, bunks.x, y, bunks.width, 0.08);
  }
  for (const x of [bunks.x, bunks.x + bunks.width - 0.07]) box(pen, GREY.wood, x, 0.6, 0.07, 2);
  // Le poêle: son tuyau sort par le toit.
  box(pen, GREY.iron, stove - 0.07, 0, 0.14, 1.7);
  box(pen, GREY.iron, stove - 0.27, 1.7, 0.54, 0.8);
  for (const x of [stove - 0.24, stove + 0.18]) box(pen, GREY.iron, x, 2.5, 0.06, 0.1);
  const fire = flicker(clock, 1);
  pen.globalAlpha = fire;
  box(pen, GREY.glow, stove - 0.15, 2.05, 0.3, 0.2);
  pen.globalAlpha = 1;
  halo(pen, stove, 2.15, 1.1, 0.16 * fire);
  // La lampe sur sa tablette.
  const flame = flicker(clock, 4);
  box(pen, GREY.wood, lamp - 0.18, 1.35, 0.36, 0.05);
  box(pen, GREY.iron, lamp - 0.08, 1.25, 0.16, 0.1);
  pen.fillStyle = GREY.glow;
  pen.beginPath();
  pen.ellipse(lamp + 0.01 * Math.sin(clock * 3.1), 1.18, 0.028, 0.05 + 0.03 * flame, 0, 0, 7);
  pen.fill();
  halo(pen, lamp, 1.18, 1.3, 0.22 * flame);
}

/** La poignée au bout de son câble; tenue, elle suit la main (sur l'écran de celui qui tient). */
function drawHandle(pen: Pen, view: CableView, clock: number): readonly [number, number] {
  const { x, y } = ROOM.handle;
  const shake = 0.03 * view.handle.tremble * Math.sin(clock * 38);
  const angle = view.handle.swing;
  const up = 0.16 * (view.hand?.height ?? 0);
  const end: readonly [number, number] = [
    x + shake + y * Math.sin(angle) * 0.6,
    y - up - 0.15 * Math.abs(angle) + shake,
  ];
  box(pen, GREY.iron, x - 0.12, 0, 0.24, 0.07);
  rope(pen, [x, 0.05], end, 0.02);
  rope(pen, [end[0] - 0.1, end[1]], [end[0] + 0.1, end[1]], 0.06);
  return end;
}

function drawBody(pen: Pen, x: number, colour: string): void {
  const foot = ROOM.height + 0.12;
  pen.fillStyle = colour;
  pen.beginPath();
  pen.roundRect(x - 0.17, foot - 1.32, 0.34, 1.32, 0.15);
  pen.arc(x, foot - 1.52, 0.15, 0, 7);
  pen.fill();
}

/** Le Cornet: un pavillon, posé contre le câble. */
function drawHorn(pen: Pen, x: number, y: number, side: number, size: number): void {
  pen.fillStyle = GREY.line;
  pen.beginPath();
  pen.moveTo(x, y - 0.13 * size);
  pen.lineTo(x, y + 0.13 * size);
  pen.lineTo(x + 0.34 * size * side, y + 0.03 * size);
  pen.lineTo(x + 0.34 * size * side, y - 0.03 * size);
  pen.fill();
}

/** Au premier plan, chez celui qui tient: sa main, qui monte avec le câble. */
function drawHand(pen: Pen, width: number, height: number, lift: number): void {
  const unit = Math.min(width, height);
  const x = width * 0.7;
  const y = height - unit * (0.1 + 0.34 * lift);
  rope(pen, [x + unit * 0.05, -unit * 0.1], [x, y], unit * 0.012);
  rope(pen, [x - unit * 0.15, y], [x + unit * 0.15, y], unit * 0.045);
  pen.fillStyle = GREY.me;
  pen.strokeStyle = GREY.iron;
  pen.lineWidth = unit * 0.005;
  pen.beginPath();
  pen.roundRect(x - unit * 0.06, y + unit * 0.03, unit * 0.12, height, unit * 0.04);
  pen.fill();
  for (let finger = 0; finger < 4; finger += 1) {
    pen.beginPath();
    pen.roundRect(
      x + unit * (0.047 * (finger - 2) + 0.002),
      y - unit * 0.04,
      unit * 0.043,
      unit * 0.1,
      unit * 0.02,
    );
    pen.fill();
    pen.stroke();
  }
}

/** Dessine la vue d'un joueur. `clock`: secondes locales, pour les flammes seulement. */
export function drawRoom(canvas: HTMLCanvasElement, view: CableView, clock: number): void {
  const pen = canvas.getContext('2d');
  if (pen === null) return;
  const ratio = devicePixelRatio;
  const { clientWidth: width, clientHeight: height } = canvas;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  box(pen, GREY.void, 0, 0, width, height);
  pen.save();
  // L'image penche un peu quand ça tire, du côté du câble.
  const tension = view.hand?.tension ?? 0;
  pen.translate(width / 2, height / 2);
  pen.rotate(0.045 * tension);
  pen.translate(-width / 2, -height / 2 - 0.012 * height * tension);
  pen.save();
  const scale = Math.min(width / ROOM.width, height / (ROOM.height + 0.9));
  pen.translate((width - scale * ROOM.width) / 2, (height - scale * ROOM.height) * 0.4);
  pen.scale(scale, scale);
  drawFurniture(pen, clock);
  for (const seat of [0, 1] as const)
    drawBody(pen, view.bodies[seat], seat === view.me ? GREY.me : GREY.other);
  const end = drawHandle(pen, view, clock);
  for (const seat of [0, 1] as const) {
    const x = view.bodies[seat];
    const arm = seat === view.me ? GREY.me : GREY.other;
    const shoulder: readonly [number, number] = [x, ROOM.height - 0.98];
    if (seat === view.holder) rope(pen, shoulder, [end[0] + 0.03, end[1]], 0.08, arm);
    if (seat !== view.listener) continue;
    // Le Cornet se pose sur le câble, plus haut que la poignée, du côté de celui qui écoute.
    const side = x <= view.bodies[seat === 0 ? 1 : 0] ? -1 : 1;
    const wide = ROOM.handle.x + 0.03 * side;
    rope(pen, shoulder, [wide + 0.3 * side, 0.5], 0.08, arm);
    drawHorn(pen, wide, 0.5, side, 1);
  }
  pen.restore();
  if (view.hand !== null) drawHand(pen, width, height, view.hand.height);
  pen.restore();
}
