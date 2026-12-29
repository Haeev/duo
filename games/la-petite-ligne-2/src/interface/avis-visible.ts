/**
 * L'avis se voit-il vraiment ? On le demande à la page, pas à une liste d'écrans: un écran qui le
 * cache par sa feuille de style (mode déco) ou qui passe devant lui (archives, éditeur de tenue,
 * basse-cour, fin de chapitre, et tout écran à venir) répond de lui-même.
 */
export function isSeen(node: HTMLElement, layer: HTMLElement): boolean {
  if (!node.checkVisibility({ visibilityProperty: true })) return false;
  const box = node.getBoundingClientRect();
  // L'avis laisse passer la souris: ce qui sort ici est ce qu'il y a dessous, ou un écran devant.
  const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  if (top === null || top === layer || node.contains(top)) return true;
  return !layer.contains(top);
}
