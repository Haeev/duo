/**
 * La partie du robot, de bout en bout: prologue, actes 1 à 3 (Veillée et départ compris), puis les
 * suites secondaires. Partagée par le test long et par la fabrique d'instantanés.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadContent } from '../../src/donnees/charger';
import { defaultPlayerLook } from '../../src/rendu/personnages/apparence';
import { restoreWorld } from '../../src/sauvegarde/sauvegarde';
import { eventsOn } from '../../src/simulation/monde/agenda';
import { calendarOf } from '../../src/simulation/monde/calendrier';
import { createSim } from '../../src/simulation/noyau/pas';
import { gameDataFiles, MEMBERS, newSim, SEED } from '../aides';

import { Story } from './aides-histoire';
import {
  duoMoney,
  pairCatchFor,
  restoreRoom,
  rideFor,
  savingsGoal,
  tendField,
  tradeFor,
  waterField,
  workForMoney,
  type SavingsGoal,
} from './aides-metiers';
import { Robot } from './aides-robot';

export const PROLOGUE = 'terminus';
export const ACT_1 = 'le-train-de-5h12';
export const ACT_2 = 'la-minute-d-ecart';
export const ACT_3 = 'ceux-qui-partent';
/** La suite facultative des premiers jours, jouée quand l'histoire attend le lit. */
export const NEIGHBOURS = 'faire-connaissance';
/** La suite du deuxième après-midi, rangée d'elle-même après la nuit à la pension. */
const DAY_TWO = 'la-veille-du-toit';
export const MAIN_LINES = [ACT_1, ACT_2, ACT_3] as const;
export const SIDE_LINES = [
  'les-lettres-en-retard',
  'la-guerre-de-la-soupe',
  'la-baronne',
  'le-fantome-du-moulin',
  'la-fanfare-de-la-halte',
  'la-robe-et-la-cloche',
] as const;

/** Étape franchie → moment clé (instantané et relevé). */
const MOMENTS: Readonly<Record<string, string>> = {
  [`${ACT_1}.quai`]: 'jour-1-arrivee',
  [`${ACT_1}.toit`]: 'acte-1-maison',
  [`${ACT_2}.occupation`]: 'acte-2-debut',
  [`${ACT_3}.chambre`]: 'acte-3-debut',
  // La répétition faite, l'étape « veillee » s'ouvre: l'instantané est le soir d'avant, la nuit
  // de la Veillée et l'autorail de 5 h 12 restent à jouer.
  [`${ACT_3}.repetition`]: 'veillee',
};

/** Une sauvegarde au format du jeu (celui que relit l'hôte de développement et `restoreWorld`). */
export interface StoredSave {
  readonly slot: number;
  readonly label: string;
  readonly dataSchema: number;
  readonly gameVersion: string;
  readonly moment: string;
  readonly savedAt: string;
  readonly data: string;
}

const GAME_VERSION = (
  JSON.parse(readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8')) as {
    version: string;
  }
).version;

/** L'état du monde tel quel, emballé comme une sauvegarde du jeu. */
export function saveOf(robot: Robot, label: string): StoredSave {
  return {
    slot: 1,
    label: label.slice(0, 40),
    dataSchema: robot.world.schema,
    gameVersion: GAME_VERSION,
    moment: 'jour',
    savedAt: new Date().toISOString(),
    data: JSON.stringify(robot.world),
  };
}

export interface GameOptions {
  readonly onFlush?: (robot: Robot) => void;
  readonly onMoment?: (name: string, robot: Robot, story: Story) => void;
  /** Suites à jouer après le prologue (défaut: tout). */
  readonly lines?: readonly string[];
  /** `false`: le duo néglige la suite facultative « Faire connaissance ». */
  readonly neighbours?: boolean;
  /** Le duo voit les voisins d'abord et n'arrache ses ronces qu'ensuite (défaut: dès la bêche en main). */
  readonly weedsLate?: boolean;
  /** Le duo arrose son potager chaque jour (défaut: jamais, la pluie seule). */
  readonly waters?: boolean;
  /** Reprise d'un instantané (mise au point): la partie continue de là. */
  readonly from?: Pick<StoredSave, 'dataSchema' | 'data'> | undefined;
}

export interface Game {
  readonly robot: Robot;
  readonly story: Story;
  /** Suite → finie ? */
  readonly lines: Record<string, boolean>;
  /** Durée réelle de chaque suite (ms). */
  readonly durations: Record<string, number>;
  /** Joue ces suites, dans l'ordre de l'histoire (le prologue d'abord, une fois). */
  readonly play: (lines: readonly string[]) => void;
  /** Vit le quotidien jusqu'au matin de ce jour (fête, samedi de commande). */
  readonly liveUntilDay: (day: number) => void;
}

/** Épargne: l'heure où le duo arrête de travailler (les commerces ferment vers 20 h). */
const SAVING_UNTIL = 19 * 60 + 30;
/** Épargne: ce que le duo garde en plus du devis, pour manger le lendemain du paiement. */
const SAVING_MARGIN = 500;

/** Premier jour qui est à la fois fête (barrières fleuries) et samedi de commande, l'histoire finie. */
export const FESTIVAL_SATURDAY = 13;

/** Une partie neuve (ou reprise d'un instantané), prête à jouer: `play` s'appelle autant de fois qu'on veut. */
export function createGame(options: GameOptions = {}): Game {
  const content = loadContent(gameDataFiles());
  let sim = newSim(content, SEED);
  if (options.from !== undefined) {
    const restored = restoreWorld(
      content,
      { dataSchema: options.from.dataSchema, data: JSON.parse(options.from.data) as unknown },
      MEMBERS,
    );
    if (!restored.ok) throw new Error(`instantané refusé: ${restored.reason}`);
    sim = createSim(content, restored.world);
  }
  const robot = new Robot(sim);
  const story = new Story(robot, () => options.onFlush?.(robot));
  story.onMoment = (name) => options.onMoment?.(name, robot, story);
  robot.onScreen = (player, screen) => {
    if (screen !== 'character-editor') return;
    const me = robot.world.players[player];
    const look =
      me.look ??
      defaultPlayerLook(player, null, content.settings.start.shapes, '#d9654f', content.catalogue);
    robot.send(player, {
      type: 'set_look',
      name: me.name,
      look: structuredClone(look),
      ...(me.gender === null ? {} : { gender: me.gender }),
    });
  };
  story.trade = (player, item, count) => tradeFor(story, player, item, count);
  // L'épargne de la cuisine (décision du client, 2026-12-04: 150 €, annoncés dès l'acte 2): le
  // devis ouvert, le duo travaille le reste des journées où l'histoire attend, paie dès qu'il a
  // la somme, et, si l'étape du repas arrive avant, travaille jusqu'à l'avoir. Jamais d'argent donné.
  const savings = story.ledger.savings;
  const goalNow = (): SavingsGoal | null => {
    const goal = savingsGoal(story);
    if (goal !== null && savings.announced === null) {
      savings.goal = { room: goal.room, cents: goal.cents };
      savings.announced = { at: robot.clock(), day: robot.world.common.day, duo: duoMoney(story) };
      robot.note(`épargne: devis de la pièce ${goal.room} ouvert, il faut ${String(goal.cents)} c, le duo a ${String(duoMoney(story))} c`);
    }
    return goal;
  };
  const restore = (housing: string, room: string): string => {
    const before = duoMoney(story);
    const out = restoreRoom(story, housing, room);
    if (out === 'ok' && savings.goal?.room === room && savings.paid === null) {
      savings.paid = { at: robot.clock(), day: robot.world.common.day, duo: before };
      robot.note(`épargne: pièce ${room} payée et montée, le duo avait ${String(before)} c`);
    }
    return out;
  };
  story.idle = () => {
    const goal = goalNow();
    if (goal === null) return false;
    workForMoney(story, goal.cents + SAVING_MARGIN, SAVING_UNTIL);
    if (duoMoney(story) < goal.cents) return false;
    const out = restore(goal.housing, goal.room);
    if (out !== 'ok') robot.note(`épargne: la somme est là, la pièce ${goal.room} résiste: ${out}`);
    return out === 'ok';
  };
  story.build = (housing, room) => {
    let out = restore(housing, room);
    const goal = out.startsWith('argent') ? goalNow() : null;
    if (goal?.room !== room) return out;
    workForMoney(story, goal.cents + SAVING_MARGIN, SAVING_UNTIL);
    out = restore(housing, room);
    if (!out.startsWith('argent')) return out;
    story.waitWhy = `épargne: ${String(duoMoney(story))} c sur ${String(goal.cents)} c pour la pièce ${room}`;
    return 'demain';
  };
  story.fillPurse = (cents) => {
    workForMoney(story, duoMoney(story) + cents + SAVING_MARGIN, SAVING_UNTIL);
  };
  story.ride = (key) => rideFor(story, key);
  story.pairCatch = (key) => pairCatchFor(story, key);
  // Le toit posé, l'ardoise de la salle propose « Balayer et emménager »: aucune étape ne le
  // demande, mais un joueur le fait là (et l'instantané `acte-1-maison` veut la pièce restaurée).
  story.beforeMoment = (name) => {
    if (name !== 'acte-1-maison') return;
    const restored = restoreRoom(story, 'maison-du-garde', 'salle');
    robot.note(`salle de la maison: ${restored === 'ok' ? 'restaurée à deux par l’ardoise' : restored}`);
  };
  story.onSown = (field, seed) => {
    const sown = tendField(story, 0, field, seed);
    robot.note(`potager: ${String(sown)} case(s) de plus semée(s) après l'étape`);
  };
  robot.onStepPassed = (step) => {
    goalNow();
    const moment = MOMENTS[`${step.quest}.${step.step}`];
    if (moment !== undefined) story.pendingMoments.push(moment);
  };
  // Un jour de fête et un samedi de commande: relevés au lever, une fois chacun.
  const special = new Set<string>();
  robot.onDay = (day) => {
    if (robot.world.common.place !== 'aubrune') return;
    for (const event of eventsOn(robot.sim, 'aubrune', day)) {
      const name = event.when.type !== 'date' ? null : event.id.startsWith('fete-') ? event.id : `fete-${event.id}`;
      if (name === null || special.has(name)) continue;
      special.add(name);
      story.pendingMoments.push(name);
    }
    const saturday = calendarOf(content, day).weekday === 'saturday';
    if (saturday && story.fact('aubrune.acte2.fini') === true && !special.has('samedi-de-commande')) {
      special.add('samedi-de-commande');
      story.pendingMoments.push('samedi-de-commande');
    }
  };
  if (options.neighbours !== false)
    story.spare = () => {
      story.playOpenSteps(NEIGHBOURS);
      if (story.later.delete('debroussailler')) story.playOpenSteps(ACT_1);
      story.playOpenSteps(DAY_TWO);
    };
  if (options.weedsLate === true) story.later.add('debroussailler');
  if (options.waters === true)
    story.water = () => {
      const strokes = waterField(story, 'potager');
      if (strokes > 0) robot.note(`potager arrosé en ${String(strokes)} coup(s)`);
    };
  const lines: Record<string, boolean> = {};
  const durations: Record<string, number> = {};
  const play = (line: string, maxDays: number, moment: string | null): void => {
    if (line in lines) return;
    const started = Date.now();
    lines[line] = story.playLine(line, maxDays);
    durations[line] = Date.now() - started;
    robot.note(`SUITE ${line}: ${lines[line] ? 'finie' : 'non finie'} en ${String(durations[line])} ms réels`);
    if (moment !== null) story.moment(moment);
  };
  const game: Game = {
    robot,
    story,
    lines,
    durations,
    play: (wanted) => {
      if (!(PROLOGUE in lines) && options.from === undefined) {
        story.reading('depart');
        play(PROLOGUE, 3, null);
      }
      if (wanted.includes(ACT_1)) play(ACT_1, 30, 'acte-1-fin');
      if (wanted.includes(ACT_2)) play(ACT_2, 40, 'acte-2-fin');
      if (wanted.includes(ACT_3)) play(ACT_3, 40, 'apres-histoire');
      for (const line of SIDE_LINES) if (wanted.includes(line)) play(line, 15, `suite-${line}`);
    },
    liveUntilDay: (day) => {
      story.liveUntilDay(day);
    },
  };
  return game;
}

/** La partie jouée d'une traite (défaut: tout). */
export function playStory(options: GameOptions = {}): Game {
  const game = createGame(options);
  game.play(options.lines ?? [...MAIN_LINES, ...SIDE_LINES]);
  return game;
}
