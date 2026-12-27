/** Faits de mémoire qu'un service écrit (`services.<id>.<clé>`): lus par les quêtes, contrôlés au chargement. */
import type { FactValue } from '../../donnees/schemas/regles';
import type { ServiceDef } from '../../donnees/schemas/service';
import { serviceKey } from './lecture';
import { SERVICE } from './reglages';

export const SERVICE_FACT_HEAD: string = SERVICE.memory.head;

/** Clés et valeurs possibles (`null`: un nombre quelconque). */
export function serviceFacts(def: ServiceDef): [string, ReadonlySet<FactValue> | null][] {
  const m = SERVICE.memory;
  const counters = [m.done, m.day, m.served, m.record].map((key): [string, null] => [
    serviceKey(def.id, key),
    null,
  ]);
  return [
    ...counters,
    ...def.rewards.map((r): [string, ReadonlySet<FactValue>] => [
      serviceKey(def.id, `${m.reward}${r.id}`),
      new Set<FactValue>([true]),
    ]),
  ];
}
