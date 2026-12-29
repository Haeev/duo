/**
 * La lettre d'une ligne, écrite en traits: la girouette d'une rame dont le modèle ne porte pas la
 * lettre (il n'a que A et B). Une ligne de plus n'attend donc ni modèle ni code.
 */
import type { Shape } from './voyage-formes';

/** Tracés sur une grille de 2 par 4: « xy xy » relie deux points, une espace double lève la plume. */
const STROKES: Readonly<Record<string, string>> = {
  A: '00 03 14 23 20  02 22',
  B: '00 04 14 23 12 02  12 21 10 00',
  C: '24 14 03 01 10 20',
  D: '00 04 14 23 21 10 00',
  E: '24 04 00 20  02 12',
  F: '24 04 00  02 12',
  G: '24 14 03 01 10 20 22 12',
  H: '00 04  20 24  02 22',
  I: '10 14',
  J: '24 21 10 01',
  K: '00 04  24 02 20',
  L: '04 00 20',
  M: '00 04 12 24 20',
  N: '00 04 20 24',
  O: '10 01 03 14 23 21 10',
  P: '00 04 14 23 12 02',
  Q: '10 01 03 14 23 21 10  11 20',
  R: '00 04 14 23 12 02  12 20',
  S: '24 14 03 12 21 10 00',
  T: '04 24  14 10',
  U: '04 01 10 21 24',
  V: '04 10 24',
  W: '04 00 12 20 24',
  X: '00 24  04 20',
  Y: '04 12 24  12 10',
  Z: '04 24 00 20',
  '-': '02 22',
  '’': '14 13',
  "'": '14 13',
};

/** Place de la girouette dans le repère du modèle (m): celle des lettres A et B livrées. */
const SIGN = { x: 0.13, bottom: 2.775, height: 0.19, z: 3.013, thick: 0.045 } as const;

type Stroke = readonly [number, number, number, number];

/** Les traits de chaque lettre d'un nom, sur la grille de 2 par 4; une espace n'en a pas. */
export function letters(name: string): readonly (readonly Stroke[])[] {
  // Capitales sans accent, comme aux plaques d'émail de la Compagnie.
  const plain = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return Array.from(plain.toUpperCase(), (letter) =>
    (STROKES[letter] ?? '')
      .split('  ')
      .filter((line) => line !== '')
      .flatMap((line) => {
        const points = line.split(' ').map((p) => [Number(p[0]), Number(p[1])] as const);
        return points.slice(1).map(([bx, by], i): Stroke => {
          const [ax, ay] = points[i] ?? [bx, by];
          return [ax, ay, bx, by];
        });
      }),
  );
}

/** La lettre en aplats; `color` et `ink`: ceux des lettres livrées. Vide: lettre inconnue. */
export function letterShape(
  letter: string,
  color: readonly [number, number, number],
  ink: readonly [number, number, number, number],
): Shape | null {
  const strokes = STROKES[letter];
  if (strokes === undefined) return null;
  const position: number[] = [];
  const index: number[] = [];
  for (const line of strokes.split('  ')) {
    const points = line
      .split(' ')
      .map((p) => [(Number(p[0]) - 1) * SIGN.x, SIGN.bottom + (Number(p[1]) / 4) * SIGN.height]);
    points.slice(1).forEach((b, i) => {
      const a = points[i] ?? b;
      const [ax = 0, ay = 0] = a;
      const [bx = 0, by = 0] = b;
      const length = Math.hypot(bx - ax, by - ay);
      const [ux, uy] = [(bx - ax) / length, (by - ay) / length];
      const half = SIGN.thick / 2;
      const base = position.length / 3;
      for (const [x, y, end, side] of [
        [ax, ay, -1, -1],
        [bx, by, 1, -1],
        [bx, by, 1, 1],
        [ax, ay, -1, 1],
      ] as const)
        position.push(
          x + ux * half * end - uy * half * side,
          y + uy * half * end + ux * half * side,
          SIGN.z,
        );
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
  }
  const count = position.length / 3;
  const repeat = (values: readonly number[]): Float32Array<ArrayBuffer> =>
    Float32Array.from({ length: count * values.length }, (_, i) => values[i % values.length] ?? 0);
  return {
    position: Float32Array.from(position),
    normal: repeat([0, 0, 1]),
    color: repeat(color),
    ink: repeat(ink),
    index: Uint32Array.from(index),
  };
}
