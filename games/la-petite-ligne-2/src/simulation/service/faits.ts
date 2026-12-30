/** Faits de mémoire qu'un service écrit (`services.<id>.<clé>`): lus par les quêtes, contrôlés au chargement. */
import type { FactValue } from '../../donnees/schemas/regles';
import type { ServiceDef } from '../../donnees/schemas/service';
import { recordKey, serviceKey } from './lecture';
import { SERVICE } from './reglages';

export const SERVICE_FACT_HEAD: string = SERVICE.memory.head;

/** Clés et valeurs possibles (`null`: un nombre quelconque). */
export function serviceFacts(def: ServiceDef): [string, ReadonlySet<FactValue> | null][] {
  const m = SERVICE.memory;
  const slots = (def.sessions ?? []).flatMap((s) => [`${m.done}-${s.id}`, `${m.day}-${s.id}`]);
  const names = [
    m.done,
    m.day,
    m.served,
    m.success,
    m.played,
    m.won,
    m.failed,
    m.lowered,
    m.streak,
    m.bellAt,
    ...slots,
    ...def.levels.map((l) => recordKey(l.stars)),
  ];
  const counters = names.map((key): [string, null] => [serviceKey(def.id, key), null]);
  return [
    ...counters,
    // Le plat oublié: n'importe quelle recette de l'ardoise, on ne lit que sa présence.
    [serviceKey(def.id, m.bell), new Set<FactValue>()],
    ...def.rewards.map((r): [string, ReadonlySet<FactValue>] => [
      serviceKey(def.id, `${m.reward}${r.id}`),
      new Set<FactValue>([true]),
    ]),
  ];
}
