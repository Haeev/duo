// CA-21 (cahier 0.4.2, arbitrage du client du 5 décembre 2026): aucun embellissement de lieu ni
// réouverture de ligne n'a de prix en euros, sauf la cuisine de la maison du garde (150 euros,
// acte 3). Test de données sur tout le contenu chargé: ce qui change l'aspect d'un lieu (objets,
// bâtiments, verrous, portes de la carte) et ce qui rouvre une ligne (étapes de quête) ne lit ni
// ne prélève d'argent; et les achats exigés par les étapes d'histoire sont encadrés (voir plus bas).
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

  // Décision du client (2026-12-05, cahier 0.4.2): rien ne s'achète pour embellir un lieu ou
  // rouvrir la ligne, SAUF la cuisine de la maison du garde (150 euros), passage obligé voulu de
  // l'acte 3. Lecture du manager (2026-12-05), à confirmer par le client: dans l'histoire principale,
  // la seule étape payante admise est celle de la cuisine; une suite SECONDAIRE et facultative dont
  // le sujet même est une pièce de la maison peut exiger l'achat de cette pièce (achat de logement,
  // puits d'argent permis par R33). Tout le reste fait échouer le test: autre étape principale,
  // autre pièce que le sujet de la suite, objet, embellissement, suite secondaire non listée.
  const MAIN_PAID_STEPS: readonly string[] = [
    'ceux-qui-partent/repas exige aubrune.maison-du-garde.cuisine',
  ];
  /** Suites secondaires admises: suite -> pièce de logement qui est son sujet. */
  const SIDE_HOUSING_QUESTS: Readonly<Record<string, string>> = {
    'la-cuisine-d-emile': 'aubrune.maison-du-garde.cuisine',
    'la-salle-d-eau': 'aubrune.maison-du-garde.salle-d-eau',
  };
  const MAIN_PAID_KEY = 'aubrune.maison-du-garde.cuisine';

  interface QuestLike {
    readonly id?: string;
    readonly kind?: string;
    readonly chapters?: { steps?: { id?: string }[] }[];
  }

  interface Need {
    readonly quest: string;
    readonly kind: string;
    readonly step: string;
    readonly key: string;
  }

  const describeNeed = (n: Need): string => `${n.quest}/${n.step} exige ${n.key}`;

  /** Les chantiers payants (clé de mémoire `lieu.logement.piece`, coût total en centimes). */
  function pricedWorks(): Map<string, number> {
    const priced = new Map<string, number>();
    for (const [file, housing] of housings) {
      const place = file.split('/')[1] ?? '';
      const h = housing as { id: string; rooms: { id: string; stages: { cost: number }[] }[] };
      for (const room of h.rooms) {
        const total = room.stages.reduce((sum, stage) => sum + stage.cost, 0);
        if (total > 0) priced.set(`${place}.${h.id}.${room.id}`, total);
      }
    }
    return priced;
  }

  /** Les étapes (toutes suites confondues) dont une condition lit un chantier payant. */
  function needs(
    questList: readonly (readonly [string, unknown])[],
    priced: ReadonlyMap<string, number>,
  ): Need[] {
    const found: Need[] = [];
    for (const [, quest] of questList) {
      const q = quest as QuestLike;
      for (const chapter of q.chapters ?? [])
        for (const step of chapter.steps ?? [])
          for (const hit of typed(step, ['remembered', 'fact_at_least'])) {
            const key = String((hit.node as Json).key);
            if (priced.has(key))
              found.push({
                quest: String(q.id),
                kind: String(q.kind),
                step: String(step.id),
                key,
              });
          }
    }
    return found;
  }

  /** Les achats exigés qui ne relèvent d'aucune exception admise. */
  function forbiddenNeeds(list: readonly Need[]): string[] {
    return list
      .filter((n) =>
        n.kind === 'main'
          ? !MAIN_PAID_STEPS.includes(describeNeed(n))
          : SIDE_HOUSING_QUESTS[n.quest] !== n.key,
      )
      .map(describeNeed);
  }

  it('seule la cuisine est exigée dans l’histoire principale; les suites secondaires ne réclament que leur propre pièce', () => {
    const priced = pricedWorks();
    expect(priced.get(MAIN_PAID_KEY)).toBe(15000);
    const list = needs(quests, priced);
    expect(forbiddenNeeds(list)).toEqual([]);
    // L'exception principale existe bien (le test ne passe pas à vide).
    // Un même besoin lu deux fois par l'étape (`done`, puis l'objectif qui change) n'en fait qu'un.
    const main = new Set(list.filter((n) => n.kind === 'main').map(describeNeed));
    expect([...main]).toEqual([...MAIN_PAID_STEPS]);
    // Chaque suite secondaire listée existe, est bien secondaire et reste à son sujet.
    for (const [id, key] of Object.entries(SIDE_HOUSING_QUESTS)) {
      const own = list.filter((n) => n.quest === id);
      expect(own.length).toBeGreaterThan(0);
      expect(own.every((n) => n.kind === 'side' && n.key === key)).toBe(true);
    }
  });

  function fakeQuest(id: string, kind: string, key: string): [string, unknown] {
    return [
      `lieux/aubrune/quetes/${id}.json`,
      {
        id,
        kind,
        chapters: [
          { steps: [{ id: 'rouvrir', done: [{ type: 'remembered', key, equals: 'restored' }] }] },
        ],
      },
    ];
  }

  it('le garde-fou attrape les achats factices hors exception', () => {
    const priced = pricedWorks();
    const cases: [string, string, string][] = [
      ['factice-principale', 'main', 'aubrune.maison-du-garde.salle-d-eau'],
      ['factice-secondaire-non-listee', 'side', 'aubrune.maison-du-garde.chambre'],
      ['la-salle-d-eau', 'side', 'aubrune.maison-du-garde.chambre'],
    ];
    for (const [id, kind, key] of cases) {
      const bad = forbiddenNeeds(needs([fakeQuest(id, kind, key)], priced));
      expect(bad, id).toEqual([`${id}/rouvrir exige ${key}`]);
    }
  });
});
