/**
 * Contrôles croisés des briques de la rue (appelé par `donnees/valider.ts`): l'air écouté est
 * une entrée du carnet, ce qu'on donne à manger est un objet connu, l'horaire attendu a au moins
 * un passage, la vitrine montre un commerce du lieu où elle est posée.
 */
import type { Content } from '../../donnees/charger';
import { passages } from './lecture';

export function validateStreet(content: Content): string[] {
  const problems: string[] = [];
  const maxSeconds = content.settings.gestures.maxSeconds;
  for (const prop of Object.values(content.props)) {
    const at = `commun/meubles/${prop.id}.json`;
    for (const brick of prop.bricks) {
      if (brick.brick === 'listen') {
        const entry = content.book.entries[brick.entry];
        if (entry === undefined) problems.push(`${at}: air inconnu du carnet « ${brick.entry} »`);
        else if (entry.source.type !== 'tune')
          problems.push(`${at}: « ${brick.entry} » n'est pas un air (source tune)`);
      } else if (brick.brick === 'feed') {
        for (const item of brick.accepts)
          if (!(item in content.items)) problems.push(`${at}: objet inconnu « ${item} »`);
        if (brick.seconds > maxSeconds)
          problems.push(
            `${at}: geste de ${String(brick.seconds)} s (${String(maxSeconds)} s au plus)`,
          );
      } else if (brick.brick === 'wait') {
        if (brick.from > brick.to || passages(brick).length === 0)
          problems.push(
            `${at}: horaire sans passage (from ${String(brick.from)}, to ${String(brick.to)})`,
          );
      }
    }
  }
  for (const place of Object.values(content.places))
    for (const object of place.map.objects) {
      const brick = content.props[object.type]?.bricks.find((b) => b.brick === 'browse');
      if (brick?.brick === 'browse' && !(brick.shop in place.shops))
        problems.push(
          `lieu ${place.def.id}, objet ${object.id}: vitrine d'un commerce inconnu « ${brick.shop} » dans ce lieu`,
        );
    }
  return problems;
}
