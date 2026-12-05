// CA-21: aucun embellissement de lieu ni réouverture de ligne n'a de prix en euros (cahier 4.5,
// ligne « Puits d'argent »: ils se gagnent par les quêtes, jamais par un achat). Test de données
// sur tout le contenu chargé: ce qui change l'aspect d'un lieu (objets, bâtiments, verrous, portes
// de la carte) et ce qui rouvre une ligne (étapes de quête) ne lit ni ne prélève d'argent.
import { describe, expect, it } from 'vitest';
import { dataWhere, nodes, typed, type Json } from './outils';

const MONEY_TYPES = ['money_at_least', 'take_money'] as const;
const PRICE_KEYS = /^(price|prix|cost|cents|euros|amount)$/;

const maps = dataWhere((p) => /^lieux\/[^/]+\/carte\.json$/.test(p));
const quests = dataWhere((p) => /^lieux\/[^/]+\/quetes\/[^/]+\.json$/.test(p));
const dialogues = dataWhere((p) => /^lieux\/[^/]+\/dialogues\/[^/]+\.json$/.test(p));
const housings = dataWhere((p) => /^lieux\/[^/]+\/logements\/[^/]+\.json$/.test(p));

/** Les conditions que la carte lit pour changer d'aspect ou d'accès (hors texte de commentaire). */
function mapConditions(map: unknown): unknown[] {
  const m = map as Json;
  const out: unknown[] = [];
  for (const object of (m.objects as Json[] | undefined) ?? []) out.push(object.when);
  for (const lock of Object.values((m.locks as Record<string, Json> | undefined) ?? {}))
    out.push(lock.opens);
  for (const door of Object.values((m.doors as Record<string, Json> | undefined) ?? {}))
    out.push(door.opens);
  out.push(m.buildings);
  return out;
}

describe('CA-21: pas de prix sur les embellissements ni les réouvertures de ligne', () => {
  it('les cartes ne portent aucune condition ni aucun champ de prix', () => {
    expect(maps.length).toBeGreaterThan(0);
    const found: string[] = [];
    for (const [file, map] of maps) {
      for (const condition of mapConditions(map))
        for (const hit of typed(condition, MONEY_TYPES)) found.push(`${file} ${hit.path}`);
      for (const { path, node } of nodes(map)) {
        const key = path.split('/').pop() ?? '';
        if (PRICE_KEYS.test(key) && typeof node === 'number') found.push(`${file} ${path}`);
      }
    }
    expect(found).toEqual([]);
  });

  it('aucune étape de quête ne lit la bourse ni ne prélève d’argent', () => {
    expect(quests.length).toBeGreaterThan(10);
    const found: string[] = [];
    for (const [file, quest] of quests)
      for (const hit of typed(quest, MONEY_TYPES)) found.push(`${file} ${hit.path}`);
    expect(found).toEqual([]);
  });

  it('un dialogue qui prélève de l’argent ne retient aucun fait que la carte lit pour embellir ou ouvrir', () => {
    const readByMaps = new Set<string>();
    for (const [, map] of maps)
      for (const condition of mapConditions(map))
        for (const hit of typed(condition, ['remembered', 'fact_at_least']))
          readByMaps.add(String((hit.node as Json).key));
    expect(readByMaps.size).toBeGreaterThan(10);
    const found: string[] = [];
    for (const [file, dialogue] of dialogues) {
      if (typed(dialogue, ['take_money']).length === 0) continue;
      for (const hit of typed(dialogue, ['remember', 'bump'])) {
        const key = String((hit.node as Json).key);
        if (readByMaps.has(key)) found.push(`${file} ${hit.path} ${key}`);
      }
    }
    expect(found).toEqual([]);
  });

  // Écart constaté (matrice du 5 décembre, à trancher par le manager): l'étape `repas` de la suite
  // principale « Ceux qui partent » (acte 3) n'est franchie que si la cuisine de la maison est
  // « restored », ce qui coûte 150 euros (`logements/maison-du-garde.json`). Le logement est un
  // puits d'argent permis (R33), mais l'histoire, donc la réouverture de la ligne, en dépend.
  it.fails(
    'aucune étape de suite principale n’exige un chantier payant (lecture stricte du critère)',
    () => {
      const priced = new Set<string>();
      for (const [file, housing] of housings) {
        const place = file.split('/')[1] ?? '';
        const h = housing as { id: string; rooms: { id: string; stages: { cost: number }[] }[] };
        for (const room of h.rooms)
          if (room.stages.some((stage) => stage.cost > 0))
            priced.add(`${place}.${h.id}.${room.id}`);
      }
      expect(priced.size).toBeGreaterThan(0);
      const found: string[] = [];
      for (const [file, quest] of quests) {
        if ((quest as Json).kind !== 'main') continue;
        for (const hit of typed(quest, ['remembered'])) {
          const condition = hit.node as Json;
          if (priced.has(String(condition.key)) && condition.equals === 'restored')
            found.push(`${file} ${hit.path} ${String(condition.key)}`);
        }
      }
      expect(found).toEqual([]);
    },
  );
});
