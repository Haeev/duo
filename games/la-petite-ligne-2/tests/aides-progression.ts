/**
 * La progression au pire, calculée depuis le contenu du jeu (constats CE03 et AA05): chaque fait que
 * le moteur ou une donnée peut écrire, chaque suite à son état le plus lourd, le carnet complet et
 * tous les prix vus. Les clés viennent des fonctions du moteur et les noms des fiches: un dialogue,
 * une scène ou une recette de plus compte sans rien écrire ici. C'est une borne haute: des faits qui
 * s'excluent (deux réponses d'une décision) y sont ensemble.
 */
import type { Content, PlaceContent } from '../src/donnees/charger';
import type { QuestLineDef, QuestStepDef, StepCondition } from '../src/donnees/schemas/quete';
import type { FactValue } from '../src/donnees/schemas/regles';
import { bondKey, type Fact, type ProgressState } from '../src/etat/progression';
import { scentKey } from '../src/simulation/besoins/parfum';
import { mealPerkKey } from '../src/simulation/besoins/repas';
import {
  askedKey,
  deliveredKey,
  dueKey,
  linesDoneKey,
  mailKey,
  mailVisitKey,
  obtainedKey,
  unitsKey,
} from '../src/simulation/commandes/lecture';
import { basePrice } from '../src/simulation/commerces/prix';
import { raceKey } from '../src/simulation/courses/lecture';
import { RACES } from '../src/simulation/courses/reglages';
import { recipeKey } from '../src/simulation/cuisine/recettes';
import { REQUESTS, requestKey, requestSeenKey } from '../src/simulation/demandes/reglages';
import { heartKey, lastTalkKey } from '../src/simulation/dialogues/amitie';
import { DIALOGUES } from '../src/simulation/dialogues/reglages';
import { exchanges, hasNews, heardKey, onceKey } from '../src/simulation/dialogues/conversation';
import { orderKey, planKey } from '../src/simulation/fabrication/plans';
import { departuresKey } from '../src/simulation/habitants/depart';
import { villagerFactKey } from '../src/simulation/habitants/presence';
import { eventDayKey } from '../src/simulation/monde/calendrier';
import { bestKey } from '../src/simulation/musique/lecture';
import { MUSIC } from '../src/simulation/musique/reglages';
import { EARLY_WAKE_KEY } from '../src/simulation/noyau/horloge';
import { recordKey } from '../src/simulation/peche/lecture';
import { isDish } from '../src/simulation/quetes/auteurs';
import { arrivalKey, deliveryKey, sceneKey, zoneKey } from '../src/simulation/quetes/faits';
import { storyReadKey } from '../src/simulation/quetes/index';
import { activeSteps } from '../src/simulation/quetes/moteur';
import { toldStories } from '../src/simulation/quetes/recits';
import { collectFacts } from '../src/simulation/quetes/valider';
import { SKITTLES } from '../src/simulation/quilles/reglages';
import { gameKey } from '../src/simulation/quilles/lecture';
import { lookRevealedKey } from '../src/simulation/regles/apparence';
import { playerFactKey } from '../src/simulation/regles/memoire';
import { pieceKey } from '../src/simulation/regles/recompenses';
import { RULES } from '../src/simulation/regles/reglages';
import { ALARM_KEY } from '../src/simulation/scenes/reveil';
import { byteLength } from '../src/reseau/tranches';
import { newSim } from './aides';

const BOTH = [0, 1] as const;
/** Le jour et les compteurs d'une très longue partie. */
const DAY = 999;
const COUNT = 9999;

/** Le jeu sans ses lieux d'essai, où aucune partie ne va. */
export function playedPlaces(content: Content): Content {
  const played = (id: string): boolean => !id.startsWith('essai-');
  const only = <T>(byPlace: Readonly<Record<string, T>>): Record<string, T> =>
    Object.fromEntries(Object.entries(byPlace).filter(([id]) => played(id)));
  const time = { ...content.time, events: only(content.time.events) };
  return { ...content, places: only(content.places), time };
}

type Quest = ProgressState['quests'][string];

const longest = <T extends FactValue>(values: Iterable<T>): T | true =>
  [...values].reduce<T | true>(
    (a, b) => (JSON.stringify(b).length > JSON.stringify(a).length ? b : a),
    true,
  );

/** Les conditions d'une étape, celles des groupes comprises. */
function flat(conditions: readonly StepCondition[]): StepCondition[] {
  return conditions.flatMap((c) =>
    c.type === 'all' || c.type === 'any' ? flat(c.conditions) : [c],
  );
}

/** Ce que `work` peut retenir pour ces étapes ouvertes (`quetes/auteurs.ts`): les mains et les plats. */
function handsOn(content: Content, open: readonly QuestStepDef[]): NonNullable<Quest['work']> {
  const work: NonNullable<Quest['work']> = {};
  for (const step of open)
    for (const c of flat(step.done)) {
      if (c.type === 'harvested' || c.type === 'sown') work[step.id] = [0, 1];
      if ((c.type === 'remembered' || c.type === 'fact_at_least') && c.of === undefined)
        work[step.id] = [0, 1];
      if (c.type === 'deliver' && isDish(content, c.item))
        for (const family of ['plat', 'duo', 'avant']) work[`${family}:${c.item}`] = [0, 1];
    }
  return work;
}

/** Chaque avancement où une suite peut se trouver, dans l'ordre du moteur (`activeSteps`). */
function statesOf(content: Content, line: QuestLineDef): Quest[] {
  const out: Quest[] = [];
  const known = new Set<string>();
  const visit = (passed: readonly string[]): void => {
    const id = [...passed].sort().join();
    if (known.has(id)) return;
    known.add(id);
    const open = activeSteps(line, passed);
    const chapter = line.chapters.find((c) => c.steps.some((s) => s.id === open[0]?.id));
    const last = line.chapters.at(-1);
    out.push({
      chapter: (chapter ?? last)?.id ?? '',
      step: (open[0] ?? last?.steps.at(-1))?.id ?? '',
      done: open.length === 0,
      passed: [...passed],
      ...(open.length === 0 ? {} : { work: handsOn(content, open) }),
    });
    for (const step of open) visit([...passed, step.id]);
  };
  visit([]);
  return out;
}

const heaviest = (states: readonly Quest[], weight: (state: Quest) => number): Quest => {
  const [first, ...rest] = states;
  if (first === undefined) throw new Error('suite sans état');
  return rest.reduce((a, b) => (weight(b) > weight(a) ? b : a), first);
};

function linesOf(content: Content): QuestLineDef[] {
  return Object.values(content.places).flatMap((place) => Object.values(place.quests));
}

/** Octets de `work` au pire: dans chaque suite, les étapes ouvertes ensemble qui en retiennent le plus. */
export function worstHands(content: Content): Record<string, NonNullable<Quest['work']>> {
  const weight = (state: Quest): number => byteLength(state.work ?? {});
  return Object.fromEntries(
    linesOf(content).map((line) => [line.id, heaviest(statesOf(content, line), weight).work ?? {}]),
  );
}

/** Cette conversation fait-elle changer de main un objet ou de l'argent ? */
function hasExchange(dialogue: PlaceContent['dialogues'][number]): boolean {
  return Object.values(dialogue.nodes).some((node) =>
    node.kind === 'effects'
      ? exchanges(node.effects)
      : node.kind === 'choice' && node.options.some((option) => exchanges(option.effects)),
  );
}

type Write = (key: string, value: FactValue, by?: Fact['by']) => void;

function placeFacts(content: Content, id: string, place: PlaceContent, write: Write): void {
  const keepers = new Set(Object.values(place.shops).map((shop) => shop.keeper));
  for (const dialogue of place.dialogues)
    for (const p of BOTH) {
      // Fini, il vaut `true`; arrêté en route, le nom de la page.
      if (dialogue.once !== null)
        write(onceKey(id, dialogue, p), longest(Object.keys(dialogue.nodes)), p);
      // Au comptoir tenu, une réplique se retient quelle que soit sa priorité.
      else if (hasNews(dialogue) || keepers.has(dialogue.villager))
        write(heardKey(id, dialogue, p), COUNT, p);
      // Un échange refusé (sale, poches pleines) retient sa page.
      const refused = `${DIALOGUES.refusedPrefix}.${id}.${dialogue.id}.j${String(p)}`;
      if (hasExchange(dialogue)) write(refused, longest(Object.keys(dialogue.nodes)), p);
    }
  for (const scene of Object.keys(place.scenes)) write(sceneKey(id, scene), DAY);
  for (const zone of Object.keys(place.map.zones ?? {})) write(zoneKey(id, zone), true);
  for (const event of content.time.events[id] ?? []) write(eventDayKey(id, event.id), DAY);
  for (const { id: villager } of place.villagers) {
    write(arrivalKey(id, villager), true);
    write(`habitants.${villager}.arrive`, true);
    write(`habitants.${villager}.parti`, true);
    write(departuresKey(villager), COUNT);
    for (const p of BOTH) {
      write(villagerFactKey(villager, 'salut', p), true, p);
      const gift = longest(Object.keys(content.items));
      write(villagerFactKey(villager, 'cadeau', p), gift, p);
      write(villagerFactKey(villager, 'adore', p), gift, p);
      write(villagerFactKey(villager, 'cadeaux', p), COUNT, p);
      write(villagerFactKey(villager, MUSIC.memory.listened, p), COUNT, p);
      write(lastTalkKey(villager, p), DAY, p);
      for (let heart = 1; heart <= RULES.bonds.hearts; heart++)
        write(heartKey(villager, heart, p), true, p);
    }
  }
  for (const line of Object.values(place.quests))
    for (const step of line.chapters.flatMap((c) => c.steps))
      if (step.done.some((c) => c.type === 'deliver')) write(deliveryKey(line.id, step.id), true);
  if (place.orders !== null) {
    write(dueKey(id), DAY);
    write(linesDoneKey(id), COUNT);
    write(unitsKey(id), COUNT);
    write(mailVisitKey(id), DAY);
    for (const line of place.orders.tables.flatMap((t) => t.lines)) {
      write(askedKey(id, line.id), COUNT);
      write(deliveredKey(id, line.id), COUNT);
    }
    for (const letter of Object.keys(place.orders.letters)) write(mailKey(id, letter), 'waiting');
  }
  if (place.requests !== null) {
    const { facts, states } = REQUESTS;
    const list = place.requests.list;
    write(requestKey(id, facts.day), DAY);
    write(requestKey(id, facts.today), longest(list.map((r) => r.id)));
    write(requestKey(id, facts.state), longest(Object.values(states)));
    write(requestKey(id, facts.last), longest(list.map((r) => r.villager)));
    write(requestKey(id, facts.done), COUNT);
    for (const request of list) write(requestSeenKey(id, request.id), DAY);
  }
  const raceKeys = Object.entries(RACES.memory).filter(([name]) => name !== 'prefix');
  for (const race of Object.keys(place.races))
    for (const [, key] of raceKeys) write(raceKey(race, key), COUNT);
  // Le préfixe et la longueur des noms ne sont pas des faits.
  const gameKeys = Object.values(SKITTLES.memory).filter(
    (key): key is Exclude<typeof key, number> =>
      typeof key === 'string' && key !== SKITTLES.memory.prefix,
  );
  for (const game of Object.keys(place.games))
    for (const key of gameKeys)
      for (const full of [
        gameKey(game, key),
        ...BOTH.map((p) => playerFactKey(gameKey(game, key), p)),
      ])
        write(full, COUNT);
}

/** Les faits du duo qu'une conversation écrit: eux seuls retiennent qui parlait (`signFact`). */
function spokenFacts(content: Content): Set<string> {
  const effects = Object.values(content.places)
    .flatMap((place) => place.dialogues)
    .flatMap((dialogue) => Object.values(dialogue.nodes))
    .flatMap((node) =>
      node.kind === 'effects'
        ? node.effects
        : node.kind === 'choice'
          ? node.options.flatMap((option) => option.effects)
          : [],
    );
  return new Set(
    effects.flatMap((e) => (e.type === 'remember' || e.type === 'bump' ? [e.key] : [])),
  );
}

/** Chaque fait que ce contenu permet d'écrire, à sa valeur la plus longue. */
function everyFact(content: Content): Record<string, Fact> {
  const memory: Record<string, Fact> = {};
  const spoken = spokenFacts(content);
  const write: Write = (key, v, by = 'duo') => {
    const fact: Fact = { v, by, day: DAY, ...(by === 'duo' && spoken.has(key) ? { who: 1 } : {}) };
    const known = memory[key];
    if (known === undefined || byteLength(fact) > byteLength(known)) memory[key] = fact;
  };
  for (const [key, values] of collectFacts(content))
    write(key, values === null ? COUNT : longest(values));
  for (const [id, place] of Object.entries(content.places)) placeFacts(content, id, place, write);
  for (const recipe of Object.keys(content.recipes)) write(recipeKey(recipe), COUNT);
  for (const plan of Object.keys(content.plans)) write(planKey(plan), COUNT);
  for (const item of Object.keys(content.items)) write(obtainedKey(item), true);
  for (const air of Object.keys(content.airs)) write(bestKey(air), COUNT);
  const memories = RULES.memories;
  write(memories.rainTogetherKey, 'overcast');
  write(ALARM_KEY, 'none');
  write(EARLY_WAKE_KEY, true);
  for (const p of BOTH) {
    for (const def of Object.keys(content.catches)) write(recordKey(p, def), COUNT, p);
    for (const piece of Object.keys(content.pieces)) write(pieceKey(piece, p), true, p);
    write(playerFactKey(memories.firstCatchKey, p), longest(Object.keys(content.catches)), p);
    write(playerFactKey(memories.sleeplessKey, p), true, p);
    write(playerFactKey(EARLY_WAKE_KEY, p), true, p);
    write(playerFactKey(MUSIC.memory.hat, p), COUNT, p);
    write(lookRevealedKey(p), true, p);
    write(orderKey(p), `${String(longest(Object.keys(content.items)))}@${String(DAY)}`, p);
    write(scentKey(p), COUNT);
    write(mealPerkKey(p), 'better_prices');
  }
  return memory;
}

/** Les conversations que le carnet propose de relire, une fois toutes les étapes franchies. */
function noteRereads(content: Content, memory: Record<string, Fact>): void {
  const lines = linesOf(content);
  const quests = Object.fromEntries(
    lines.map((line): [string, Quest] => {
      const passed = line.chapters.flatMap((c) => c.steps.map((step) => step.id));
      return [line.id, { chapter: '', step: '', done: true, passed }];
    }),
  );
  const { world } = newSim(content);
  // Chaque conversation est allée au bout.
  for (const [key, fact] of Object.entries(memory))
    world.progress.memory[key] = key.startsWith('dialogues.') ? { ...fact, v: true } : fact;
  world.progress.quests = quests;
  for (const { id } of lines)
    for (const story of toldStories(world, content, id))
      if (story.kind === 'talk')
        for (const p of BOTH)
          memory[storyReadKey(story.place, story.id, p)] = { v: true, by: p, day: DAY };
}

/** La progression la plus lourde que ce contenu permet. */
export function worstProgress(content: Content): ProgressState {
  const places = Object.values(content.places);
  const shops = places.flatMap((place) => Object.values(place.shops));
  const bonds: ProgressState['bonds'] = {};
  for (const { id } of places.flatMap((place) => place.villagers))
    for (const p of BOTH) bonds[bondKey(id, p)] = RULES.bonds.hearts * RULES.bonds.perHeart;
  const quests: ProgressState['quests'] = {};
  for (const line of linesOf(content))
    quests[line.id] = heaviest(statesOf(content, line), (state) => byteLength(state));
  const prices: ProgressState['prices'] = {};
  for (const item of Object.keys(content.items))
    for (const shop of shops) {
      const cents = basePrice(content, shop, item);
      if (cents !== null) (prices[item] ??= {})[shop.id] = cents;
    }
  const { categories, entries } = content.book;
  const found = Object.values(entries);
  const recorded = new Set(categories.filter((c) => c.record !== null).map((c) => c.id));
  const memory = everyFact(content);
  noteRereads(content, memory);
  return {
    memory,
    bonds,
    quests,
    collections: { fish: Object.keys(content.catches) },
    album: {
      f: Object.fromEntries(
        found.map((e) => [
          e.id,
          recorded.has(e.category)
            ? [1, DAY, 1439, 5, 3, COUNT, COUNT, COUNT, 1]
            : [1, DAY, 1439, 5, 3, COUNT, COUNT],
        ]),
      ),
      h: found.map((e) => e.id),
      t: categories.filter((c) => c.reward !== null).map((c) => c.id),
    },
    opened: Object.keys(content.places),
    prices,
  };
}
