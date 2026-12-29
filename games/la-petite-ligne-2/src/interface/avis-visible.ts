/**
 * L'avis se voit-il vraiment ? On le demande à la page, pas à une liste d'écrans: un écran qui le
 * cache par sa feuille de style (mode déco) ou qui passe devant lui (archives, éditeur de tenue,
 * basse-cour, fin de chapitre) répond de lui-même. Un voile qui laisse passer la souris ne se voit
 * pas ainsi: le noir des scènes se lit dans leur état (`hud.ts`).
 */
export function isSeen(node: HTMLElement, layer: HTMLElement): boolean {
  // Le jeu est derrière une autre fenêtre: personne ne lit.
  if (document.visibilityState !== 'visible' || !document.hasFocus()) return false;
  if (!node.checkVisibility({ visibilityProperty: true })) return false;
  const box = node.getBoundingClientRect();
  // L'avis laisse passer la souris: ce qui sort ici est ce qu'il y a dessous, ou un écran devant.
  const y = Math.min(box.top + box.height / 2, window.innerHeight - 1);
  const top = document.elementFromPoint(box.left + box.width / 2, y);
  if (top === null || top === layer || node.contains(top)) return true;
  return !layer.contains(top);
}
