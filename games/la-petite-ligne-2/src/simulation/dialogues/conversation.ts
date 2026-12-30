/**
 * Conversation d'un joueur avec un habitant. Chacun parle de son côté: l'état ne porte que le
 * nœud affiché de chaque joueur (`player.talk`). Les nœuds sans texte (aiguillage, effets) se
 * traversent d'un coup; une réplique ou un choix s'arrête et part en événement `talk_page`
 * (le babil et le défilement sont locaux).
 */
import type { PlaceContent } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { DialogueDef, DialogueNode, DialogueScreenId } from '../../donnees/schemas/dialogue';
import type { Condition, Effect } from '../../donnees/schemas/regles';
import type { ReadonlyWorld } from '../../etat/monde';
import type { Fact } from '../../etat/progression';
import type { Content } from '../../donnees/charger';
import type { SimContext } from '../noyau/systemes';
import { dailyNeed } from '../commerces/prix';
import { formatEuros } from '../sac/argent';
import { evaluateAll, type RuleContext } from '../regles/conditions';
import { noteSpoken } from '../quetes/auteurs';
import { applyEffects } from '../regles/effets';
import { forget, recall, remember } from '../regles/memoire';
import { RULES } from '../regles/reglages';
import { choiceOf, decisionState } from '../quetes/decisions';
import { agreeFor } from './accords';
import { greet } from './amitie';
import { faceToFace, shopClosedLine, shopOffered, talkingShop } from './commerce';
import { exchangeRefusal, type ExchangeRefusal } from './echanges';
import {
  claimsForOne,
  closesOpening,
  duoFacts,
  giftGuards,
  guardsAgainst,
  guardsOf,
} from './dons-uniques';
import { heldByDirt, isDirty, isWashRemark } from './proprete';
import { DIALOGUES } from './reglages';
import { answerLeaving, farewellTurn, isLeaving } from '../habitants/depart';
import { orderOffered } from '../commandes/lecture';
import { requestOf, requestToHandOver, todaysRequest } from '../demandes/lecture';
import { REQUESTS } from '../demandes/reglages';
import { requestDialogueId } from '../../donnees/demandes';

/** Au-delà, un parcours sans texte est une faute de données: on s'arrête plutôt que boucler. */
const MAX_SILENT_NODES = 32;

function placeContent(content: Content, world: ReadonlyWorld): PlaceContent | null {
  return content.places[world.common.place] ?? null;
}

function ruleContext(sim: SimContext, player: PlayerIndex): RuleContext {
  return { world: sim.world, content: sim.content, actor: player };
}

/** Balise d'une réplique, remplie par `sayMissing`. */
export const MISSING = '{manque}';

/** Prix de l'échange d'un dialogue, en centimes; `null` s'il n'en demande aucun, ou plusieurs. */
export function priceOf(dialogue: DialogueDef): number | null {
  const prices = Object.values(dialogue.nodes)
    .flatMap((n): readonly Effect[] =>
      n.kind === 'choice'
        ? n.options.flatMap((o) => o.effects)
        : n.kind === 'effects'
          ? n.effects
          : [],
    )
    .flatMap((e) => (e.type === 'take_money' ? [e.amount] : []));
  return prices.length === 1 ? (prices[0] ?? null) : null;
}

/**
 * `{manque}` d'une réplique: ce qu'il manque dans la bourse de qui parle pour payer cet échange.
 * L'argent arrivé entre-temps retire la phrase entière: on n'annonce jamais « 0,00 € ».
 */
function sayMissing(
  world: ReadonlyWorld,
  player: PlayerIndex,
  dialogue: DialogueDef | undefined,
  text: string,
): string {
  if (dialogue === undefined || !text.includes(MISSING)) return text;
  const missing = (priceOf(dialogue) ?? 0) - world.players[player].money;
  return missing > 0
    ? text.replace(MISSING, formatEuros(missing))
    : text.replace(/[^.]*\{manque\}[^.]*\.\s*/, '');
}

/**
 * Clé du « déjà joué » d'un dialogue `once`. Le fait vaut `true` quand le dialogue est allé au
 * bout; tant qu'il est entamé, il vaut le nœud affiché: un dialogue fermé avant sa fin (touche
 * Retour, partie quittée puis reprise) se reprend là où il s'était arrêté, sans rejouer ses
 * effets déjà appliqués. Sans cela, une étape de quête qui attend sa fin restait bloquée.
 */
export function onceKey(place: string, dialogue: DialogueDef, player: PlayerIndex): string {
  const base = `dialogues.${place}.${dialogue.id}`;
  return dialogue.once === 'player' ? `${base}.j${String(player)}` : base;
}

function onceAuthor(dialogue: DialogueDef, player: PlayerIndex): PlayerIndex | 'duo' {
  return dialogue.once === 'duo' ? 'duo' : player;
}

/** Nœud où reprendre un dialogue `once` entamé, `null`: jamais ouvert (ou nœud disparu des données). */
function resumeNode(
  world: ReadonlyWorld,
  place: string,
  dialogue: DialogueDef,
  player: PlayerIndex,
): string | null {
  const at = recall(world, onceKey(place, dialogue, player))?.v;
  return typeof at === 'string' && Object.hasOwn(dialogue.nodes, at) ? at : null;
}

/** Ce dialogue peut se jouer pour ce joueur: il n'est pas épuisé et ses conditions sont vraies. */
function isPlayable(
  world: ReadonlyWorld,
  place: PlaceContent,
  ctx: RuleContext,
  dialogue: DialogueDef,
  player: PlayerIndex,
): boolean {
  if (dialogue.once !== null) {
    const played = recall(world, onceKey(place.def.id, dialogue, player));
    // Allé au bout: épuisé. Entamé: il se reprend, sauf si l'autre le lit en ce moment (`duo`).
    const other: PlayerIndex = player === 0 ? 1 : 0;
    const busy = world.players[other].talk?.dialogue === dialogue.id;
    if (played !== null && (typeof played.v !== 'string' || (dialogue.once === 'duo' && busy)))
      return false;
  }
  return evaluateAll(ctx, dialogue.when);
}

const ofTheHour = (c: Condition): boolean =>
  c.type === 'event_is' ||
  c.type === 'time_is' ||
  ((c.type === 'any' || c.type === 'all') && c.conditions.every(ofTheHour));

/** Bavardage de fête ou de veillée: il ne tient qu'à un événement et à l'heure, à rien d'autre. */
function isFeastChat(dialogue: DialogueDef): boolean {
  return (
    dialogue.once === null &&
    dialogue.when.every(ofTheHour) &&
    dialogue.when.some((c) => c.type !== 'time_is')
  );
}

/**
 * Fait « remise à plus tard » d'une petite demande, face à un habitant qui a aussi sa réplique de fête:
 * c'est à elle de passer ensuite. On ne se fie pas aux écoutes du jour: la demande a pu être entendue
 * le matin, avant la fête.
 */
function postponedKey(place: string, player: PlayerIndex): string {
  return `${DIALOGUES.postponedPrefix}.${place}.j${String(player)}`;
}

/**
 * La petite demande qui prend le pas sur ce bavardage de fête, sinon `null`. Qui a de quoi la remettre
 * passe devant, une conversation sur deux s'il remet à plus tard. Qui n'a pas l'objet entend la
 * réplique de fête, puis la demande une fois, s'il ne l'a pas encore entendue ce jour.
 */
function requestOverChat(
  sim: { readonly world: ReadonlyWorld; readonly content: Content },
  place: PlaceContent,
  player: PlayerIndex,
  chat: DialogueDef,
): DialogueDef | null {
  const { world } = sim;
  const request = requestOf(sim, chat.villager);
  if (request === null) return null;
  const asked = place.dialogues.find((d) => d.id === requestDialogueId(request));
  if (asked === undefined) return null;
  if (requestToHandOver(sim, player, chat.villager) === null)
    return heardThisDay(world, player, chat) && !heardThisDay(world, player, asked) ? asked : null;
  const postponed = recall(world, postponedKey(place.def.id, player));
  return postponed?.day === world.common.day && postponed.v === true ? null : asked;
}

/**
 * Le dialogue à jouer: le plus prioritaire dont les conditions sont vraies et qui n'est pas épuisé.
 * Une petite demande peut passer avant le bavardage de fête (`requestOverChat`), jamais avant
 * l'histoire: sinon sa bulle réclamerait un objet que l'habitant ne prend pas.
 */
export function pickDialogue(
  sim: { readonly world: ReadonlyWorld; readonly content: Content },
  player: PlayerIndex,
  villager: string,
): DialogueDef | null {
  const place = placeContent(sim.content, sim.world);
  if (place === null) return null;
  const best = topDialogue(sim, place, player, villager);
  if (best === null || !isFeastChat(best)) return best;
  return requestOverChat(sim, place, player, best) ?? best;
}

function topDialogue(
  sim: { readonly world: ReadonlyWorld; readonly content: Content },
  place: PlaceContent,
  player: PlayerIndex,
  villager: string,
): DialogueDef | null {
  const ctx: RuleContext = { world: sim.world, content: sim.content, actor: player };
  let best: DialogueDef | null = null;
  for (const dialogue of place.dialogues) {
    if (dialogue.villager !== villager) continue;
    if (best !== null && dialogue.priority <= best.priority) continue;
    if (isPlayable(sim.world, place, ctx, dialogue, player)) best = dialogue;
  }
  return best;
}

/** Retient qui, de la demande ou du bavardage de fête, vient de passer (`postponedKey`). */
function noteTurn(
  sim: SimContext,
  place: PlaceContent,
  player: PlayerIndex,
  dialogue: DialogueDef,
): void {
  const key = postponedKey(place.def.id, player);
  if (isFeastChat(dialogue)) {
    forget(sim, key);
    return;
  }
  if (requestToHandOver(sim, player, dialogue.villager) === null) return;
  const best = topDialogue(sim, place, player, dialogue.villager);
  if (best !== null && best !== dialogue && isFeastChat(best)) remember(sim, key, true, player);
}

/**
 * Tous les dialogues que cet habitant pourrait jouer pour ce joueur, du plus prioritaire au moins
 * prioritaire (à égalité: l'ordre des données, comme `pickDialogue`, qui rend le premier).
 */
export function playableDialogues(
  sim: { readonly world: ReadonlyWorld; readonly content: Content },
  player: PlayerIndex,
  villager: string,
): DialogueDef[] {
  const place = placeContent(sim.content, sim.world);
  if (place === null) return [];
  const ctx: RuleContext = { world: sim.world, content: sim.content, actor: player };
  return place.dialogues
    .filter((d) => d.villager === villager && isPlayable(sim.world, place, ctx, d, player))
    .sort((a, b) => b.priority - a.priority);
}

/** Clé du fait « entendu » d'un dialogue qui se répète et qui a quelque chose à dire. */
export function heardKey(place: string, dialogue: DialogueDef, player: PlayerIndex): string {
  return `${DIALOGUES.heardPrefix}.${place}.${dialogue.id}.j${String(player)}`;
}

/**
 * Fois où ce joueur a ouvert ce dialogue aujourd'hui, d'après le fait « entendu » (sa valeur
 * compte les écoutes du jour; `true`, d'une sauvegarde d'avant le compte, vaut une).
 */
function heardToday(world: ReadonlyWorld, key: string): number {
  const fact = recall(world, key);
  if (fact?.day !== world.common.day) return 0;
  return typeof fact.v === 'number' ? fact.v : 1;
}

/**
 * Ce joueur réentend ce dialogue d'histoire ou de quête: il l'avait déjà ouvert aujourd'hui avant
 * cette conversation-ci. La boutique lui est alors proposée derrière, comme après le quotidien.
 */
export function heardAgain(
  look: { readonly world: ReadonlyWorld },
  player: PlayerIndex,
  dialogue: DialogueDef,
): boolean {
  if (dialogue.once !== null) return false;
  return heardToday(look.world, heardKey(look.world.common.place, dialogue, player)) >= 2;
}

/** Ce dialogue a quelque chose à dire (histoire, quête, souvenir), au-delà du quotidien. */
export function hasNews(dialogue: DialogueDef): boolean {
  return dialogue.priority >= DIALOGUES.pendingPriority;
}

/**
 * Ce dialogue attend encore la réponse de ce joueur à une décision à deux qu'il offre (option à
 * effet `choose`): il n'a rien choisi, ou les deux avis divergent et il peut changer d'avis.
 */
export function awaitsAnswer(
  world: ReadonlyWorld,
  player: PlayerIndex,
  dialogue: DialogueDef,
): boolean {
  for (const node of Object.values(dialogue.nodes)) {
    if (node.kind !== 'choice') continue;
    for (const option of node.options)
      for (const effect of option.effects) {
        if (effect.type !== 'choose') continue;
        const state = decisionState(world, effect.decision);
        if (state === 'split') return true;
        if (state !== 'agreed' && choiceOf(world, effect.decision, player) === null) return true;
      }
  }
  return false;
}

/** Ce joueur a déjà ouvert aujourd'hui ce dialogue qui se répète (fait « entendu » du jour). */
export function heardThisDay(
  world: ReadonlyWorld,
  player: PlayerIndex,
  dialogue: DialogueDef,
): boolean {
  return heardToday(world, heardKey(world.common.place, dialogue, player)) >= 1;
}

/**
 * Le fait « entendu » d'avant la conversation en cours, par joueur: un échange refusé le rend. Hors
 * de l'état: une partie reprise a fermé ses conversations (`reprise.ts`), elle n'a rien à rendre.
 */
const heardBefore = new WeakMap<
  ReadonlyWorld,
  Map<PlayerIndex, { key: string; fact: Fact | null }>
>();

function hear(sim: SimContext, player: PlayerIndex, dialogue: DialogueDef): void {
  const key = heardKey(sim.world.common.place, dialogue, player);
  const known =
    heardBefore.get(sim.world) ?? new Map<PlayerIndex, { key: string; fact: Fact | null }>();
  known.set(player, { key, fact: sim.world.progress.memory[key] ?? null });
  heardBefore.set(sim.world, known);
  remember(sim, key, heardToday(sim.world, key) + 1, player);
}

/**
 * L'échange est refusé (hygiène, poches pleines): cette écoute ne compte pas. Le comptoir tenu le
 * redira une fois lavé, et le carnet ne prête pas à ce joueur ce que l'autre viendra conclure.
 */
function unhear(sim: SimContext, player: PlayerIndex, dialogue: DialogueDef): void {
  const before = heardBefore.get(sim.world)?.get(player);
  if (before?.key !== heardKey(sim.world.common.place, dialogue, player)) return;
  heardBefore.get(sim.world)?.delete(player);
  if (before.fact === null) forget(sim, before.key);
  else sim.world.progress.memory[before.key] = before.fact;
  sim.touch('progress');
}

/** Clé du fait « échange refusé »: il retient le nœud, pour savoir si la cause dure encore. */
function refusedKey(place: string, dialogue: DialogueDef, player: PlayerIndex): string {
  return `${DIALOGUES.refusedPrefix}.${place}.${dialogue.id}.j${String(player)}`;
}

/** L'échange de ce nœud est refusé à ce joueur, sale ou poches pleines. */
function noteRefused(
  sim: SimContext,
  player: PlayerIndex,
  dialogue: DialogueDef,
  node: string,
): void {
  unhear(sim, player, dialogue);
  remember(sim, refusedKey(sim.world.common.place, dialogue, player), node, player);
}

/**
 * Déjà refusé aujourd'hui, et le serait encore: le comptoir tenu ne le redit pas et ouvre la
 * boutique (cahier 4.4: les commerçants servent quand même). Lavé ou les poches vidées, l'échange
 * repasse devant. Lu aussi chez l'invité, pour le même verbe.
 */
export function stillRefused(
  look: { readonly world: ReadonlyWorld; readonly content: Content },
  player: PlayerIndex,
  dialogue: DialogueDef,
): boolean {
  const { world } = look;
  const fact = recall(world, refusedKey(world.common.place, dialogue, player));
  if (fact?.day !== world.common.day || typeof fact.v !== 'string') return false;
  if (heldByDirt(look, player, dialogue) !== null) return true;
  const node = dialogue.nodes[fact.v];
  const full = (effects: readonly Effect[]): boolean => {
    const why = exchangeRefusal(look, player, effects);
    return why !== null && isGiftRefusal(why);
  };
  if (node?.kind === 'effects')
    return (
      (storyExchange(dialogue, node.effects) && failsForHygiene(world, player, node.effects)) ||
      full(node.effects)
    );
  if (node?.kind !== 'choice') return false;
  // Un choix: tant qu'une de ses options resterait refusée.
  return node.options.some(
    (o) =>
      evaluateAll({ ...look, actor: player }, o.when) &&
      (optionFailsForHygiene(look, player, dialogue, o) || full(o.effects)),
  );
}

/** Une option est un échange (effets qui comptent) et l'hygiène du joueur la fait échouer. */
export function failsForHygiene(
  world: ReadonlyWorld,
  player: PlayerIndex,
  effects: readonly Effect[],
): boolean {
  if (!isDirty(world, player)) return false;
  return effects.some((effect) => RULES.dialogue.exchangeEffects.includes(effect.type));
}

/**
 * Le bloc donne ou prend un objet ou un sac (la brioche de Berthe), ou retient ce qu'il a échangé.
 * Un achat payé n'en est pas un: les commerçants servent quand même, en se pinçant le nez (cahier
 * 4.4). `DIALOGUES.givenEvenDirty`: les rares dons qui passent quand même.
 */
export function storyExchange(dialogue: DialogueDef, effects: readonly Effect[]): boolean {
  if (dialogue.id in DIALOGUES.givenEvenDirty) return false;
  if (exchanges(effects) && effects.some((e) => e.type === 'remember' || e.type === 'bump'))
    return true;
  const types = effects.map((e) => e.type);
  return (
    !types.includes('take_money') &&
    (types.includes('give_item') || types.includes('take_item') || types.includes('give_bag'))
  );
}

/**
 * L'option échange elle-même, ou mène sans une page de plus à un échange d'histoire. Un échange que
 * l'autre a déjà fait ne se refuse pas: l'habitant le dit, sale ou non.
 */
export function optionFailsForHygiene(
  look: { readonly world: ReadonlyWorld; readonly content: Content },
  player: PlayerIndex,
  dialogue: DialogueDef,
  option: { readonly effects: readonly Effect[]; readonly next: string | null },
): boolean {
  if (alreadyDone(look, player, dialogue, option.effects)) return false;
  if (failsForHygiene(look.world, player, option.effects)) return true;
  const ctx: RuleContext = { ...look, actor: player };
  let id = option.next;
  for (let guard = 0; id !== null && guard < MAX_SILENT_NODES; guard++) {
    const node: DialogueNode | undefined = dialogue.nodes[id];
    if (node?.kind === 'branch')
      id = node.cases.find((c) => evaluateAll(ctx, c.when))?.next ?? node.otherwise;
    else if (node?.kind === 'effects') {
      if (alreadyDone(look, player, dialogue, node.effects)) {
        id = node.already ?? null;
        continue;
      }
      if (
        storyExchange(dialogue, node.effects) &&
        failsForHygiene(look.world, player, node.effects)
      )
        return true;
      id = node.next;
    } else return false;
  }
  return false;
}

function currentDialogue(sim: SimContext, player: PlayerIndex): DialogueDef | null {
  const talk = sim.world.players[player].talk;
  if (talk === null) return null;
  return (
    placeContent(sim.content, sim.world)?.dialogues.find((d) => d.id === talk.dialogue) ?? null
  );
}

/** Ferme la conversation; `farewell`: c'est l'habitant qui y met fin, pour son train ou à pied. */
export function endTalk(sim: SimContext, player: PlayerIndex, farewell?: 'train' | 'foot'): void {
  const state = sim.world.players[player];
  const talk = state.talk;
  if (talk === null) return;
  state.talk = null;
  const villager = sim.world.places[sim.world.common.place]?.villagers[talk.villager];
  if (villager?.talkingWith === player) {
    const other: PlayerIndex = player === 0 ? 1 : 0;
    villager.talkingWith = sim.world.players[other].talk?.villager === talk.villager ? other : null;
    sim.touch('place');
  }
  sim.touch('players');
  sim.emit({
    type: 'talk_ended',
    player,
    villager: talk.villager,
    ...(farewell === undefined ? {} : { farewell, ...farewellTurn(sim, talk.villager) }),
  });
}

/** Montre la page réservée qui propose la boutique du commerçant (`commerce.ts`), si elle s'offre. */
function offerShop(sim: SimContext, player: PlayerIndex, dialogue: DialogueDef): boolean {
  const talk = sim.world.players[player].talk;
  if (talk === null) return false;
  const again = heardAgain(sim, player, dialogue) && faceToFace(sim, player, talk.villager);
  let speaker = 'player';
  // Qui reçoit la commande de la semaine la propose d'abord, tant qu'il y a de quoi faire.
  if (orderOffered(sim, talk.villager)) talk.node = DIALOGUES.orderOffer.node;
  else if (shopOffered(sim, talk.villager, dialogue, again) !== null)
    talk.node = DIALOGUES.shopOffer.node;
  else if (shopClosedLine(sim, talk.villager, dialogue, again) !== null) {
    // Fermé par un événement: le commerçant le dit, à la place de l'offre.
    talk.node = DIALOGUES.shopClosed.node;
    speaker = talk.villager;
  } else return false;
  sim.touch('players');
  sim.emit({ type: 'talk_page', player, villager: talk.villager, node: talk.node, speaker });
  return true;
}

/** Le refus vient d'un don qui ne tient pas dans les poches (de qui agit ou de l'autre). */
function isGiftRefusal(refused: ExchangeRefusal): boolean {
  return refused === 'pockets-full' || refused === 'other-pockets-full';
}

/**
 * Un don d'histoire ne tombe jamais au sol: rien n'est donné, l'habitant dit qu'il le garde, ou où
 * se laver (page réservée), et un dialogue `once` reprendra à `resume` (le don ou son choix).
 */
function refuseGift(
  sim: SimContext,
  player: PlayerIndex,
  dialogue: DialogueDef,
  resume: string,
  page: string = DIALOGUES.giftRefused.node,
): void {
  const talk = sim.world.players[player].talk;
  if (talk === null) return;
  noteRefused(sim, player, dialogue, resume);
  if (dialogue.once !== null)
    remember(
      sim,
      onceKey(sim.world.common.place, dialogue, player),
      resume,
      onceAuthor(dialogue, player),
    );
  talk.node = page;
  sim.touch('players');
  sim.emit({
    type: 'talk_page',
    player,
    villager: talk.villager,
    node: talk.node,
    speaker: talk.villager,
  });
}

/** Trop sale pour donner ou recevoir: l'habitant dit pourquoi, et l'échange attend à `resume`. */
function refuseDirty(
  sim: SimContext,
  player: PlayerIndex,
  dialogue: DialogueDef,
  resume: string,
): void {
  const target = sim.world.players[player].talk?.villager ?? null;
  sim.emit({ type: 'refused', player, reason: 'too-dirty', target });
  refuseGift(sim, player, dialogue, resume, DIALOGUES.tooDirty.node);
}

/**
 * Une scène jouée une seule fois (`once`) vient de s'achever et cet habitant a une demande du jour
 * ouverte que ce joueur peut entendre: la conversation enchaîne sur elle au lieu de se fermer, pour
 * qu'on n'ait pas à reparler. L'état reste celui de l'hôte (dialogue et effets sont les siens).
 */
function chainRequest(sim: SimContext, player: PlayerIndex, ended: DialogueDef): boolean {
  const talk = sim.world.players[player].talk;
  const place = placeContent(sim.content, sim.world);
  if (ended.once === null || talk === null || place === null) return false;
  // On lui parle: il est là, inutile de revérifier sa présence (la bulle, elle, la vérifie).
  const today = todaysRequest(sim.content, sim.world);
  if (today?.state !== REQUESTS.states.open || today.request.villager !== talk.villager)
    return false;
  const next = place.dialogues.find((d) => d.id === requestDialogueId(today.request));
  if (next === undefined || next.id === ended.id || next.once !== null) return false;
  if (!isPlayable(sim.world, place, ruleContext(sim, player), next, player)) return false;
  if (hasNews(next)) hear(sim, player, next);
  talk.dialogue = next.id;
  talk.node = next.start;
  sim.touch('players');
  enter(sim, player, next, next.start);
  return true;
}

/** Le bloc fait changer de main un objet ou de l'argent. */
export function exchanges(effects: readonly Effect[]): boolean {
  return effects.some((e) =>
    ['give_item', 'give_money', 'take_item', 'take_money'].includes(e.type),
  );
}

/**
 * Un don, une prise ou la part d'un seul joueur se retient par un fait que le `when` du dialogue exclut. Ce `when`
 * n'est lu qu'à l'ouverture, un embranchement qu'au passage: quand les deux joueurs lisent la même
 * réplique en même temps, ou qu'une conversation reprend en son milieu, tout se relit au moment de
 * donner ou de prendre. Vrai: c'est déjà fait avec l'autre, ces effets ne s'appliquent plus.
 */
function alreadyDone(
  look: { readonly world: ReadonlyWorld; readonly content: Content },
  player: PlayerIndex,
  dialogue: DialogueDef,
  effects: readonly Effect[],
): boolean {
  const { world } = look;
  const part = claimsForOne(effects) ? duoFacts(effects) : [];
  if (!exchanges(effects) && part.length === 0) return false;
  // La part d'un seul est prise dès que le duo la retient, même si aucune garde du dialogue ne le dit.
  if (part.length > 0 && guardsOf(dialogue, part).length === 0)
    return part.every((e) => e.type === 'remember' && recall(world, e.key)?.v === e.value);
  // Une demande mise en pause par une scène n'est pas honorée: seule compte la valeur que l'échange
  // aurait écrite.
  const written = effects.some(
    (e) =>
      e.type === 'remember' &&
      e.of === undefined &&
      dialogue.when.some((c) => closesOpening(c, e)) &&
      recall(world, e.key)?.v === e.value,
  );
  const guards = giftGuards(dialogue).filter((c) => effects.some((e) => guardsAgainst(c, e)));
  return written || !evaluateAll({ ...look, actor: player }, guards);
}

/** Ce dialogue est celui d'une demande qui n'est pas, ou plus, la demande du jour. */
function isPastRequest(sim: SimContext, dialogue: DialogueDef): boolean {
  const list = placeContent(sim.content, sim.world)?.requests?.list ?? [];
  if (!list.some((r) => requestDialogueId(r) === dialogue.id)) return false;
  const today = todaysRequest(sim.content, sim.world);
  return today === null || requestDialogueId(today.request) !== dialogue.id;
}

/** L'échange est déjà fait avec l'autre: l'habitant le dit, puis la conversation se ferme. */
function sayAlreadyDone(sim: SimContext, player: PlayerIndex, dialogue: DialogueDef): void {
  const talk = sim.world.players[player].talk;
  if (talk === null) return;
  // Sans quoi un dialogue `once` reprendrait sans fin à la page d'avant le don.
  if (dialogue.once !== null)
    remember(
      sim,
      onceKey(sim.world.common.place, dialogue, player),
      true,
      onceAuthor(dialogue, player),
    );
  talk.node = DIALOGUES.alreadyDone.node;
  sim.touch('players');
  sim.emit({
    type: 'talk_page',
    player,
    villager: talk.villager,
    node: talk.node,
    speaker: talk.villager,
  });
}

/** Avance jusqu'à la prochaine réplique ou au prochain choix; `null`: fin du dialogue. */
function enter(
  sim: SimContext,
  player: PlayerIndex,
  dialogue: DialogueDef,
  start: string | null,
): void {
  const ctx = ruleContext(sim, player);
  let id = start;
  for (let guard = 0; id !== null && guard < MAX_SILENT_NODES; guard++) {
    const node: DialogueNode | undefined = dialogue.nodes[id];
    if (node === undefined) break;
    switch (node.kind) {
      case 'branch':
        id = node.cases.find((c) => evaluateAll(ctx, c.when))?.next ?? node.otherwise;
        continue;
      case 'effects': {
        if (alreadyDone(sim, player, dialogue, node.effects)) {
          if (node.already !== undefined) {
            id = node.already;
            continue;
          }
          sayAlreadyDone(sim, player, dialogue);
          return;
        }
        // La règle des options vaut aussi derrière une simple réplique.
        if (
          storyExchange(dialogue, node.effects) &&
          failsForHygiene(sim.world, player, node.effects)
        ) {
          refuseDirty(sim, player, dialogue, id);
          return;
        }
        const refused = exchangeRefusal(sim, player, node.effects);
        if (refused !== null && (node.otherwise !== undefined || isGiftRefusal(refused))) {
          const villager = sim.world.players[player].talk?.villager ?? null;
          sim.emit({ type: 'refused', player, reason: refused, target: villager });
          if (isGiftRefusal(refused)) noteRefused(sim, player, dialogue, id);
          // Un don sans place et sans suite prévue: rien n'est donné, on reprendra ici.
          if (node.otherwise === undefined) {
            refuseGift(sim, player, dialogue, id);
            return;
          }
          id = node.otherwise;
          continue;
        }
        forget(sim, refusedKey(sim.world.common.place, dialogue, player));
        applyEffects(sim, player, node.effects);
        noteSpoken(sim, player, node.effects);
        id = node.next;
        continue;
      }
      case 'line':
      case 'choice': {
        const talk = sim.world.players[player].talk;
        if (talk === null) return;
        talk.node = id;
        if (dialogue.once !== null)
          remember(
            sim,
            onceKey(sim.world.common.place, dialogue, player),
            id,
            onceAuthor(dialogue, player),
          );
        sim.touch('players');
        sim.emit({
          type: 'talk_page',
          player,
          villager: talk.villager,
          node: id,
          speaker: node.kind === 'line' ? node.speaker : 'player',
        });
        return;
      }
    }
  }
  // Écouté jusqu'au bout, mais ce que l'étape donne ou prend attend qu'il soit lavé.
  const last = sim.world.players[player].talk?.node;
  if (id === null && last !== undefined && heldByDirt(sim, player, dialogue) !== null) {
    refuseDirty(sim, player, dialogue, last);
    return;
  }
  // Allé au bout (ou arrêté par une faute de données): un dialogue `once` ne se rejouera plus.
  if (dialogue.once !== null)
    remember(
      sim,
      onceKey(sim.world.common.place, dialogue, player),
      true,
      onceAuthor(dialogue, player),
    );
  // Fin naturelle (et non faute de données): la demande du jour, puis la boutique du commerçant.
  if (id === null && chainRequest(sim, player, dialogue)) return;
  if (id === null && offerShop(sim, player, dialogue)) return;
  endTalk(sim, player);
}

/**
 * Ouvre la conversation (touche d'action sur un habitant). `false` s'il n'a rien à dire. `chosen`:
 * le dialogue à jouer au lieu du plus prioritaire (la réplique d'histoire du comptoir tenu,
 * `histoire.ts`); son écoute du jour est alors retenue quelle que soit sa priorité.
 */
export function startTalk(
  sim: SimContext,
  player: PlayerIndex,
  villager: string,
  chosen?: DialogueDef,
): boolean {
  const state = sim.world.players[player];
  const place = placeContent(sim.content, sim.world);
  const villagerState = sim.world.places[sim.world.common.place]?.villagers[villager];
  if (state.talk !== null || place === null || villagerState === undefined) return false;
  if (isLeaving(villagerState)) {
    answerLeaving(sim, player, villager);
    return false;
  }
  const dialogue = chosen ?? pickDialogue(sim, player, villager);
  if (dialogue === null) {
    sim.emit({ type: 'refused', player, reason: 'nothing-to-say', target: villager });
    return false;
  }
  noteTurn(sim, place, player, dialogue);
  // Un dialogue `once` entamé puis fermé reprend au nœud où il s'était arrêté.
  const from =
    dialogue.once === null
      ? dialogue.start
      : (resumeNode(sim.world, place.def.id, dialogue, player) ?? dialogue.start);
  if (dialogue.once !== null)
    remember(sim, onceKey(place.def.id, dialogue, player), from, onceAuthor(dialogue, player));
  // Fois entendues ce jour (une ancienne sauvegarde a `true`: une fois).
  else if (hasNews(dialogue) || chosen !== undefined) hear(sim, player, dialogue);
  state.talk = { villager, dialogue: dialogue.id, node: from };
  villagerState.met[player] = true;
  villagerState.talkingWith = player;
  sim.touch('players');
  sim.touch('place');
  greet(sim, player, villager);
  sim.emit({ type: 'talk_started', player, villager, dialogue: dialogue.id });
  if (heldByDirt(sim, player, dialogue) === 'start') refuseDirty(sim, player, dialogue, from);
  else enter(sim, player, dialogue, from);
  return true;
}

/**
 * L'étape vient de prendre ces objets à qui parle à l'habitant: qui en était resté à la demande (il
 * n'en avait qu'une partie, l'autre apportait le reste) passe à la réponse que la remise déclenche.
 */
export function answerDelivery(
  sim: SimContext,
  player: PlayerIndex,
  villager: string,
  items: ReadonlySet<string>,
): void {
  const talk = sim.world.players[player].talk;
  const dialogue = currentDialogue(sim, player);
  if (talk?.villager !== villager || dialogue === null) return;
  for (const node of Object.values(dialogue.nodes)) {
    if (node.kind !== 'branch' || node.otherwise !== talk.node) continue;
    const answer = node.cases.find(
      (c) =>
        c.when.length > 0 && c.when.every((w) => w.type === 'item_in_bag' && items.has(w.item)),
    );
    if (answer === undefined) continue;
    enter(sim, player, dialogue, answer.next);
    return;
  }
}

/** Réplique lue: au nœud suivant. Sans effet sur un choix (il attend `choose`). */
export function talkNext(sim: SimContext, player: PlayerIndex): void {
  const talk = sim.world.players[player].talk;
  const dialogue = currentDialogue(sim, player);
  if (talk === null) return;
  if (
    dialogue === null ||
    talk.node === DIALOGUES.shopClosed.node ||
    talk.node === DIALOGUES.giftRefused.node ||
    talk.node === DIALOGUES.tooDirty.node ||
    talk.node === DIALOGUES.alreadyDone.node
  ) {
    endTalk(sim, player);
    return;
  }
  const node = dialogue.nodes[talk.node];
  if (node?.kind !== 'line') return;
  enter(sim, player, dialogue, node.next);
}

/**
 * Choix d'une option visible; un échange que l'hygiène fait échouer, ou impossible (poches
 * pleines, argent insuffisant, objet manquant), est refusé avec sa raison et le choix reste.
 */
export function talkChoose(sim: SimContext, player: PlayerIndex, optionId: string): void {
  const talk = sim.world.players[player].talk;
  const dialogue = currentDialogue(sim, player);
  if (talk === null || dialogue === null) return;
  if (talk.node === DIALOGUES.orderOffer.node) {
    const { open, leave } = DIALOGUES.orderOffer;
    if (optionId === open)
      sim.emit({ type: 'order_opened', player, place: sim.world.common.place });
    else if (optionId !== leave) return;
    endTalk(sim, player);
    return;
  }
  if (talk.node === DIALOGUES.shopOffer.node) {
    const shop = talkingShop(sim, talk.villager);
    // L'effet refuse lui-même une boutique fermée entre-temps (`shop-closed`).
    if (shop !== null && optionId === DIALOGUES.shopOffer.open)
      applyEffects(sim, player, [{ type: 'open_shop', shop: shop.id }]);
    else if (optionId !== DIALOGUES.shopOffer.leave) return;
    endTalk(sim, player);
    return;
  }
  const node = dialogue.nodes[talk.node];
  if (node?.kind !== 'choice') return;
  const option = node.options.find((o) => o.id === optionId);
  if (option === undefined || !evaluateAll(ruleContext(sim, player), option.when)) return;
  // Une demande d'hier restée à l'écran ne s'honore plus: celle du jour est une autre, ou aucune.
  if (option.effects.length > 0 && isPastRequest(sim, dialogue)) {
    sim.emit({ type: 'refused', player, reason: 'nothing-to-say', target: talk.villager });
    endTalk(sim, player);
    return;
  }
  if (alreadyDone(sim, player, dialogue, option.effects)) {
    if (option.otherwise === undefined) sayAlreadyDone(sim, player, dialogue);
    else enter(sim, player, dialogue, option.otherwise);
    return;
  }
  if (optionFailsForHygiene(sim, player, dialogue, option)) {
    noteRefused(sim, player, dialogue, talk.node);
    sim.emit({ type: 'refused', player, reason: 'too-dirty', target: talk.villager });
    return;
  }
  const refused = exchangeRefusal(sim, player, option.effects);
  if (refused !== null) {
    sim.emit({ type: 'refused', player, reason: refused, target: talk.villager });
    if (isGiftRefusal(refused)) refuseGift(sim, player, dialogue, talk.node);
    return;
  }
  forget(sim, refusedKey(sim.world.common.place, dialogue, player));
  applyEffects(sim, player, option.effects);
  noteSpoken(sim, player, option.effects);
  enter(sim, player, dialogue, option.next);
}

/** Ce que la fenêtre de dialogue (lot L7) affiche pour ce joueur, ou `null`. */
export interface TalkView {
  readonly villager: string;
  readonly node: string;
  /** Identifiant de l'habitant, ou `player`. Texte déjà accordé au genre des joueurs (cahier 1.5). */
  readonly speaker: string;
  readonly text: string | null;
  readonly emote: string | null;
  /**
   * Options visibles; `fails`: l'échange échouera (goutte barrée), on sait pourquoi avant de
   * choisir; `blocked`: l'échange est impossible pour l'instant (raison de refus, texte `refusals`).
   */
  readonly options: readonly {
    id: string;
    text: string;
    fails: 'hygiene' | null;
    blocked: ExchangeRefusal | null;
  }[];
  /** Écran que cette réplique ouvre une fois lue (`opens` du nœud), `null`: aucun. */
  readonly opens: DialogueScreenId | null;
}

/** La page qui propose la boutique: deux options, textes du commerce, rien d'échangé. */
function shopOfferView(
  content: Content,
  world: ReadonlyWorld,
  player: PlayerIndex,
  villager: string,
): TalkView | null {
  const shop = talkingShop({ content, world }, villager);
  if (shop?.talk === undefined) return null;
  const { node, open, leave } = DIALOGUES.shopOffer;
  const need = dailyNeed({ content, world }, shop);
  const says = need === null ? undefined : shop.needRules?.[need]?.says;
  return {
    villager,
    node,
    // Le commerçant dit son besoin du jour, que l'on ait l'objet ou non; les deux choix le suivent.
    speaker: says === undefined ? 'player' : villager,
    text: says === undefined ? null : agreeFor(world, player, says),
    emote: null,
    options: [
      { id: open, text: agreeFor(world, player, shop.talk.open), fails: null, blocked: null },
      { id: leave, text: agreeFor(world, player, shop.talk.leave), fails: null, blocked: null },
    ],
    opens: null,
  };
}

/** La page qui propose la livraison: deux options, textes du guichet (`commande.json`). */
function orderOfferView(
  content: Content,
  world: ReadonlyWorld,
  player: PlayerIndex,
  villager: string,
): TalkView | null {
  const desk = content.places[world.common.place]?.orders?.desk;
  if (desk === undefined) return null;
  const { node, open, leave } = DIALOGUES.orderOffer;
  return {
    villager,
    node,
    speaker: 'player',
    text: null,
    emote: null,
    options: [
      { id: open, text: agreeFor(world, player, desk.talk.open), fails: null, blocked: null },
      { id: leave, text: agreeFor(world, player, desk.talk.leave), fails: null, blocked: null },
    ],
    opens: null,
  };
}

/**
 * Pourquoi l'échange attend, et où se laver, dit par cet habitant (`tooDirty` de sa fiche). Sans
 * elle: sa remarque d'hygiène et `cleanFirst`, sinon la réplique commune.
 */
function washLine(content: Content, world: ReadonlyWorld, villager: string): string {
  const said = placeContent(content, world)?.villagers.find((v) => v.id === villager)?.tooDirty;
  if (said !== undefined) return said;
  const own = placeContent(content, world)?.dialogues.find(
    (d) => d.villager === villager && isWashRemark(d),
  );
  const first = own?.nodes[own.start];
  const { tooDirty, cleanFirst } = content.settings.dialogue;
  return first?.kind === 'line' ? `${first.text} ${cleanFirst}` : tooDirty;
}

export function talkView(
  content: Content,
  world: ReadonlyWorld,
  player: PlayerIndex,
): TalkView | null {
  const talk = world.players[player].talk;
  if (talk === null) return null;
  if (talk.node === DIALOGUES.orderOffer.node)
    return orderOfferView(content, world, player, talk.villager);
  if (talk.node === DIALOGUES.shopOffer.node)
    return shopOfferView(content, world, player, talk.villager);
  if (talk.node === DIALOGUES.shopClosed.node) {
    const text = talkingShop({ content, world }, talk.villager)?.lines?.closed;
    if (text === undefined) return null;
    return {
      villager: talk.villager,
      node: talk.node,
      speaker: talk.villager,
      text: agreeFor(world, player, text),
      emote: null,
      options: [],
      opens: null,
    };
  }
  if (talk.node === DIALOGUES.giftRefused.node) {
    const villager = placeContent(content, world)?.villagers.find((v) => v.id === talk.villager);
    return {
      villager: talk.villager,
      node: talk.node,
      speaker: talk.villager,
      text: agreeFor(world, player, villager?.pocketsFull ?? content.settings.dialogue.pocketsFull),
      emote: null,
      options: [],
      opens: null,
    };
  }
  if (talk.node === DIALOGUES.alreadyDone.node || talk.node === DIALOGUES.tooDirty.node)
    return {
      villager: talk.villager,
      node: talk.node,
      speaker: talk.villager,
      text: agreeFor(
        world,
        player,
        talk.node === DIALOGUES.tooDirty.node
          ? washLine(content, world, talk.villager)
          : content.settings.dialogue.alreadyDone,
      ),
      emote: null,
      options: [],
      opens: null,
    };
  const dialogue = placeContent(content, world)?.dialogues.find((d) => d.id === talk.dialogue);
  const node = dialogue?.nodes[talk.node];
  if (node === undefined) return null;
  if (node.kind === 'line')
    return {
      villager: talk.villager,
      node: talk.node,
      speaker: node.speaker,
      text: sayMissing(world, player, dialogue, agreeFor(world, player, node.text)),
      emote: node.emote,
      options: [],
      opens: node.opens ?? null,
    };
  if (node.kind !== 'choice') return null;
  const ctx: RuleContext = { world, content, actor: player };
  const options = node.options
    .filter((o) => evaluateAll(ctx, o.when))
    .map((o) => ({
      id: o.id,
      text: agreeFor(world, player, o.text),
      fails:
        dialogue !== undefined && optionFailsForHygiene(ctx, player, dialogue, o)
          ? ('hygiene' as const)
          : null,
      blocked: exchangeRefusal({ world, content }, player, o.effects),
    }));
  return {
    villager: talk.villager,
    node: talk.node,
    speaker: 'player',
    text: null,
    emote: null,
    options,
    opens: null,
  };
}
