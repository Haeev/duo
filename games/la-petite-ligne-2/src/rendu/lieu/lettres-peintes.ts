/**
 * Lettres peintes des enseignes (nom d'une gare, devanture d'une boutique): capitales bâton, traits épais, sur une grille de 4 x 6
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
export const LETTER_ADVANCE = 5.6;
export const SPACE_ADVANCE = 3.4;
export const BAND_UNITS = 10;

function glyph(char: string): readonly (readonly number[])[][] {
  const accent = ACCENTS[char];
  if (accent !== undefined) return [...(LETTERS[accent[0]] ?? []), ...(MARKS[accent[1]] ?? [])];
  return LETTERS[char] ?? [];
}

/** Largeur d'un texte (unités de la grille), sans l'espace qui suit la dernière lettre. */
export function textUnits(text: string): number {
  let advance = 0;
  for (const char of text) advance += char === ' ' ? SPACE_ADVANCE : LETTER_ADVANCE;
  return Math.max(1, advance - (LETTER_ADVANCE - 4));
}

/** Trace un texte au trait courant, dans la grille des lettres: origine au pied de la première. */
export function strokeText(ctx: CanvasRenderingContext2D, text: string): void {
  let at = 0;
  for (const char of text) {
    if (char === ' ') {
      at += SPACE_ADVANCE;
      continue;
    }
    for (const stroke of glyph(char)) {
      ctx.beginPath();
      stroke.forEach(([px = 0, py = 0], i) => {
        if (i === 0) ctx.moveTo(at + px, py);
        else ctx.lineTo(at + px, py);
      });
      ctx.stroke();
    }
    at += LETTER_ADVANCE;
  }
}
