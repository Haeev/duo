import type { ReadonlyWorld } from '../../etat/monde';

/**
 * Empreinte de la mémoire des faits, pour savoir quand redessiner ce qui en dépend (marques « à
 * lire »). Leur nombre ne suffit pas: au seuil de `maxFacts`, un fait s'efface pour qu'un autre
 * s'écrive. Un fait neuf est toujours la dernière clé; les jours et les auteurs voient un fait réécrit.
 * Recompter les récits à chaque image coûterait cent fois plus.
 */
export function factsRevision(world: ReadonlyWorld): string {
  let count = 0;
  let days = 0;
  let shared = 0;
  let last = '';
  for (const key in world.progress.memory) {
    const fact = world.progress.memory[key];
    if (fact === undefined) continue;
    count += 1;
    days += fact.day;
    if (fact.by === 'duo') shared += 1;
    last = key;
  }
  return `${String(count)}/${String(days)}/${String(shared)}/${last}`;
}
