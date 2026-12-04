/**
 * Pictos du mode déco (SVG du studio, 24 x 24, trait encre): la forme dit l'état sans la couleur
 * (coche: posable; croix: refusé; cadenas: tenu par l'autre), puis les gestes et les écrans.
 */
const PATHS = {
  ok: '<path d="M5 12l5 5 9-10"/>',
  no: '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>',
  cross: '<path d="M7 7l10 10M17 7L7 17"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  hand: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v7c0 4-2.5 7-6 7s-5-2-6.5-4.5L3 12.5a1.5 1.5 0 0 1 2.5-1.5L8 13"/>',
  turn: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4h-4"/>',
  store: '<path d="M4 8h16v12H4zM2 4h20v4H2z"/><path d="M10 12h4"/>',
  exit: '<path d="M14 4h5v16h-5"/><path d="M10 16l-4-4 4-4M6 12h10"/>',
  house: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4"/><path d="M12 17h.01"/>',
} as const;

export type DecoPicto = keyof typeof PATHS;

/** Un picto; `label` vide: décoratif (masqué aux lecteurs d'écran, le texte voisin suffit). */
export function decoPicto(kind: DecoPicto, label = ''): string {
  const a11y = label === '' ? 'aria-hidden="true"' : `role="img" aria-label="${label}"`;
  return `<svg class="lpl-deco__ic" viewBox="0 0 24 24" ${a11y}><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[kind]}</g></svg>`;
}
