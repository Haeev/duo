/**
 * Le joueur d'histoire: il lit l'étape en cours comme au carnet (objectif, repère), regarde ce que
 * ses conditions demandent, et le fait par les gestes du robot (`aides-robot.ts`). Rien n'est écrit
 * à la main pour une étape précise: chaque type de condition a sa façon d'être remplie, lue dans
 * les données (qui dit ce dialogue, quel commerce vend cet objet, quel arbre le donne).
 *
 * Règle du client: quand une étape résiste, le robot consigne pourquoi (ce que le jeu a refusé,
 * mot pour mot), et seulement alors se donne le strict nécessaire, compté comme une triche.
 */
import { fieldView } from '../../src/simulation/cultures/potager';
import { EARLY_WAKE_KEY } from '../../src/simulation/noyau/horloge';
import type { PlayerIndex } from '../../src/donnees/schemas/communs';
import type { DialogueDef } from '../../src/donnees/schemas/dialogue';
import type { QuestStepDef, StepCondition } from '../../src/donnees/schemas/quete';
import type { BeatDef, SceneRun } from '../../src/donnees/schemas/scene';
import type { Stack } from '../../src/etat/joueur';
import { postureOf } from '../../src/simulation/briques/postures';
import { aimOf } from '../../src/simulation/briques/visee';
import { alarmIsSet } from '../../src/simulation/scenes/reveil';
import { isOpen } from '../../src/simulation/commerces/prix';
import { playableDialogues } from '../../src/simulation/dialogues/conversation';
import { DIALOGUES } from '../../src/simulation/dialogues/reglages';
import { SIM_DT, SIM_HZ } from '../../src/simulation/noyau/constantes';
import type { AuthoredIntent } from '../../src/simulation/noyau/pas';
import { lootAvailable } from '../../src/simulation/outils/butin';
import { evaluateStep } from '../../src/simulation/quetes/conditions';
import { chapterEndView, objectiveText } from '../../src/simulation/quetes/lecture';
import { activeSteps, findQuest } from '../../src/simulation/quetes/moteur';
import { evaluate } from '../../src/simulation/regles/conditions';
import type { SlotRef } from '../../src/simulation/sac/cases';

import {
  BOTH,
  other,
  type Held,
  type P,
  type Robot,
  type Spot,
  type TalkGoal,
} from './aides-robot';

/** `ok`: fait; `demain`: possible, mais pas aujourd'hui (repousse, stock, heure); sinon la raison. */
export type Outcome = string;
const OK = 'ok';
const TOMORROW = 'demain';

/** Limite du robot, et non du jeu: le blocage est classé « outillage ». */
export const TOOLING = 'OUTIL: ';

interface Loose {
  readonly type: string;
  readonly [key: string]: unknown;
}

function loose(value: unknown): Loose {
  return value as Loose;
}

export interface StepReading {
  readonly quest: string;
  readonly step: string;
  readonly objective: string;
  readonly target: string;
  readonly conditions: string;
  /** Écarts relevés entre ce que dit le repère et ce que demandent les conditions. */
  readonly remarks: readonly string[];
  readonly startedAt: string;
}

export interface Reading {
  readonly moment: string;
  readonly at: string;
  readonly day: number;
  readonly season: string;
  readonly steps: number;
  readonly cheats: number;
  readonly players: readonly {
    readonly money: number;
    readonly hunger: number;
    readonly sleep: number;
    readonly hygiene: number;
    readonly bag: Readonly<Record<string, number>>;
  }[];
}

export class Story {
  readonly stepReadings: StepReading[] = [];
  readonly readings: Reading[] = [];
  /** Dépenses et recettes constatées (centimes), pour le bilan. */
  readonly ledger = {
    food: 0,
    other: 0,
    sold: 0,
    shared: 0,
    /** Étals sans comptoir ouverts après plus d'une conversation. */
    shopDetours: [] as { at: string; shop: string; keeper: string; talks: number }[],
    /** Piles posées au sol faute de place: ni vendables, ni à passer à sa moitié. */
    dropped: [] as string[],
    /**
     * L'épargne d'une pièce que l'histoire attend (la cuisine): quand le devis s'est ouvert, ce
     * que le duo a gagné par ses gestes, jour par jour, et quand il a payé.
     */
    savings: {
      goal: null as { room: string; cents: number } | null,
      announced: null as { at: string; day: number; duo: number } | null,
      paid: null as { at: string; day: number; duo: number } | null,
      /** Centimes gagnés par activité (bûches, poissons, pierres...). */
      earned: {} as Record<string, number>,
      /** Une ligne par séance de travail: jour, heure, gain, argent du duo après. */
      sessions: [] as { at: string; day: number; gained: number; duo: number }[],
    },
  };
  private read = new Set<string>();
  private awaitTries = new Map<string, number>();
  /** Appelé aux moments clés (instantanés). */
  onMoment: ((name: string) => void) | null = null;
  /** Moments clés à relever au prochain calme (remplis à l'étape franchie). */
  readonly pendingMoments: string[] = [];
  /** Ce que l'étape en cours fait réunir (ingrédients, objets à porter): cela ne se mange pas. */
  private readonly kept = new Set<string>();
  private keptFor = '';
  /** Étapes dont le repère a déjà été suivi une première fois. */
  private readonly visited = new Set<string>();
  /** Les métiers (cuisine, pêche, élevage, potager): `null` quand l'objet n'en relève pas. */
  trade: ((player: P, item: string, count: number) => Outcome | null) | null = null;
  /** Juste avant le relevé d'un moment clé (ce qu'un joueur ferait à ce moment-là). */
  beforeMoment: ((name: string) => void) | null = null;
  /** Le chantier d'une pièce du logement. */
  build: ((housing: string, room: string) => Outcome) | null = null;
  /** Mener un véhicule de voie à l'arrêt qui retient ce fait (`null`: aucun ne le retient). */
  ride: ((key: string) => Outcome | null) | null = null;
  /** Sortir à deux la prise unique qui retient ce fait (`null`: aucune ne le retient). */
  pairCatch: ((key: string) => Outcome | null) | null = null;
  /** Après les premières semailles de l'histoire: le joueur finit de semer son carré. */
  onSown: ((field: string, seed: string) => void) | null = null;
  /**
   * L'histoire n'a plus rien à faire aujourd'hui (une étape attend demain): ce que fait un duo
   * du reste de sa journée avant d'aller dormir (travailler pour une épargne, par exemple). Vrai:
   * ce qui manquait est fait (la pièce est payée), l'étape se retente le jour même.
   */
  idle: (() => boolean) | null = null;
  /** Qui va voir l'habitant d'une étape: un seul dans une suite facultative (à deux, le robot se gêne dans une porte étroite). */
  private visitors: readonly P[] = BOTH;
  /** Une suite facultative à avancer quand l'histoire attend le lit (`null`: rien). */
  spare: (() => void) | null = null;
  /** Étapes que le duo remet à plus tard dans la journée (`spare` les en retire). */
  readonly later = new Set<string>();
  /** Gagne au moins ces centimes de plus par de vrais gestes. */
  fillPurse: ((cents: number) => void) | null = null;
  /** Temps sans rien à faire avant l'heure du lit, en minutes de jeu. */
  readonly gaps: { readonly day: number; readonly from: string; readonly minutes: number }[] = [];
  /** Le tour de potager du matin, arrosoir en main (`null`: ce duo n'arrose jamais). */
  water: (() => void) | null = null;

  constructor(
    readonly robot: Robot,
    private readonly flush: () => void = () => undefined,
  ) {}

  // ------------------------------------------------------------------ lire

  private passedOf(quest: string): readonly string[] {
    return this.robot.world.progress.quests[quest]?.passed ?? [];
  }

  isPassed(quest: string, step: string): boolean {
    return this.passedOf(quest).includes(step);
  }

  isDone(quest: string): boolean {
    return this.robot.world.progress.quests[quest]?.done === true;
  }

  private holds(condition: StepCondition, actor: PlayerIndex | null = null): boolean {
    const { world, content } = this.robot;
    return evaluateStep({ world, content, actor }, condition);
  }

  fact(key: string): unknown {
    return this.robot.world.progress.memory[key]?.v;
  }

  /** Relevé: argent, besoins, sacs. */
  reading(moment: string): void {
    const r = this.robot;
    this.readings.push({
      moment,
      at: r.clock(),
      day: r.world.common.day,
      season: r.season(),
      steps: r.passed.length,
      cheats: r.cheats.length,
      players: BOTH.map((p) => {
        const me = r.world.players[p];
        const bag: Record<string, number> = {};
        for (const slot of r.slots(p))
          if (slot.stack !== null)
            bag[slot.stack.item] = (bag[slot.stack.item] ?? 0) + slot.stack.count;
        return {
          money: me.money,
          hunger: Math.round(me.needs.hunger),
          sleep: Math.round(me.needs.sleep),
          hygiene: Math.round(me.needs.hygiene),
          bag,
        };
      }),
    });
    r.note(`RELEVÉ ${moment}: ${JSON.stringify(this.readings[this.readings.length - 1]?.players)}`);
  }

  moment(name: string): void {
    this.settle();
    this.beforeMoment?.(name);
    this.reading(name);
    this.onMoment?.(name);
    this.flush();
  }

  /** Lit l'étape comme au carnet, une fois, et relève les écarts entre repère et conditions. */
  private readStep(quest: string, step: QuestStepDef): void {
    const id = `${quest}.${step.id}`;
    if (this.read.has(id)) return;
    this.read.add(id);
    const r = this.robot;
    const remarks: string[] = [];
    const t = step.target;
    const where: string[] = [];
    for (const c of step.done) {
      if (c.type === 'deliver') where.push(`habitant ${c.villager}`);
      else if (c.type === 'reach') where.push(`point ${c.point}`);
      else if (c.type === 'talked') {
        const d = r.place.dialogues.find((x) => x.id === c.dialogue);
        if (d === undefined) remarks.push(`dialogue ${c.dialogue} absent du lieu`);
        else where.push(`habitant ${d.villager}`);
      }
    }
    const said =
      t === null ? 'aucun' : 'point' in t ? `point ${t.point}` : `habitant ${t.villager}`;
    if (t === null) remarks.push('aucun repère');
    else if (where.length > 0 && !where.includes(said))
      remarks.push(
        `le repère mène à « ${said} », les conditions demandent « ${where.join(', ')} »`,
      );
    if (t !== null && 'villager' in t && r.state.villagers[t.villager] === undefined)
      remarks.push(`le repère vise ${t.villager}, absent du lieu à cette heure`);
    const objective = objectiveText(r.world, r.content, 0, step.objective);
    this.stepReadings.push({
      quest,
      step: step.id,
      objective,
      target: said,
      conditions: JSON.stringify(step.done),
      remarks,
      startedAt: r.clock(),
    });
    r.note(`LECTURE ${id}: « ${objective} » repère: ${said}`);
  }

  // ------------------------------------------------------------------ scènes

  /** Laisse jouer ce qui joue (scène, voyage, fin d'acte) jusqu'au calme. */
  settle(maxSeconds = 400): void {
    const r = this.robot;
    const limit = r.world.tick + maxSeconds * SIM_HZ;
    let quiet = 0;
    while (r.world.tick < limit) {
      for (const p of BOTH)
        if (chapterEndView(r.world, r.content, p) !== null)
          r.send(p, { type: 'chapter_end_close' });
      const run = r.world.common.story?.scene ?? null;
      if (run === null && r.world.common.phase === 'day') {
        quiet += 1;
        if (quiet > SIM_HZ) return;
        r.step();
        continue;
      }
      quiet = 0;
      if (run === null) {
        r.step();
        continue;
      }
      const beat = r.place.scenes[run.id]?.beats[run.beat];
      if (beat?.do === 'await') this.driveAwait(run, beat);
      else r.step();
    }
    r.note(
      `le calme ne revient pas après ${String(maxSeconds)} s (scène ${r.world.common.story?.scene?.id ?? 'aucune'}, phase ${r.world.common.phase})`,
    );
  }

  /** Une attente de scène: chacun va où sa consigne l'envoie et fait son geste. */
  private driveAwait(run: SceneRun, beat: Extract<BeatDef, { do: 'await' }>): void {
    const r = this.robot;
    const key = `${run.id}#${String(run.beat)}`;
    const tries = (this.awaitTries.get(key) ?? 0) + 1;
    this.awaitTries.set(key, tries);
    const playerOf = (role: 'a' | 'b' | 'any'): P => (role === 'b' ? other(run.roleA) : run.roleA);
    const goals: Partial<Record<P, Spot & { radius: number }>> = {};
    beat.parts.forEach((part, index) => {
      if (run.parts[index] === true) return;
      const player = playerOf(part.role);
      for (const c of part.done)
        if (c.type === 'reach')
          goals[player] = { ...r.point(c.point), radius: Math.max(0.6, (c.radius ?? 2.5) - 1.2) };
      if (part.gesture?.type === 'stand')
        goals[player] = {
          ...r.point(part.gesture.point),
          radius: Math.max(0.4, (part.gesture.radius ?? 2) - 0.8),
        };
    });
    if (Object.keys(goals).length > 0) {
      const walked = r.walk(goals, 400);
      for (const p of BOTH)
        if (walked[p] !== null) r.note(`scène ${key}: j${String(p)} ${walked[p]}`);
    }
    for (const part of beat.parts)
      if (part.gesture?.type === 'choose')
        r.send(playerOf(part.role), { type: 'scene_choose', option: part.gesture.answer });
    const going = r.world.common.story?.scene ?? null;
    if (going?.beat !== run.beat) return;
    const gestures = beat.parts
      .map((part, index) => ({ part, index, player: playerOf(part.role) }))
      .filter(
        (g) =>
          g.part.gesture !== undefined &&
          g.part.gesture.type !== 'stand' &&
          g.part.gesture.type !== 'choose',
      );
    const holdFor = Math.max(
      0,
      ...gestures.map((g) => (g.part.gesture?.type === 'hold' ? g.part.gesture.seconds : 0)),
    );
    const steps = Math.round((holdFor + 6) * SIM_HZ);
    const down: [boolean, boolean] = [false, false];
    for (let i = 0; i < steps; i++) {
      const now = r.world.common.story?.scene ?? null;
      if (now?.id !== run.id || now.beat !== run.beat) return;
      const t = i * SIM_DT;
      const held: [Held, Held] = [{}, {}];
      const intents: AuthoredIntent[] = [];
      for (const g of gestures) {
        const want =
          g.part.gesture?.type === 'hold'
            ? true
            : t >= holdFor + 0.3 && (t - holdFor - 0.3) % 0.8 < 0.15;
        if (want && !down[g.player]) intents.push({ player: g.player, intent: { type: 'act' } });
        down[g.player] = want;
        if (want) held[g.player] = { act: true };
      }
      r.step(held, intents);
    }
    for (const p of BOTH) if (r.talking(p)) r.send(p, { type: 'talk_close' });
    const still = r.world.common.story?.scene ?? null;
    if (still?.id === run.id && still.beat === run.beat && tries >= 3) {
      const hints = beat.parts.map((p) => `${p.role}: « ${p.hint} »`).join(' | ');
      r.block(`scene.${run.id}`, `l'attente ${key} ne se franchit pas par les gestes (${hints})`);
      // Le strict nécessaire: chacun posé sur son point, puis la scène suit son cours ou s'arrête.
      for (const p of BOTH) {
        const goal = goals[p];
        if (goal !== undefined) r.cheatPlace(p, goal, `scene.${run.id}`);
      }
      if (tries >= 5) throw new Error(`scène ${key} bloquée: ${hints}`);
    }
  }

  // ------------------------------------------------------------------ le temps

  waitUntilMinute(minute: number): void {
    const r = this.robot;
    // Par tranches d'une heure de jeu: on mange ce qu'on a en poche quand la faim vient.
    // Une scène qui part pendant l'attente (fête du soir) se joue: ses gestes n'attendent pas.
    const hour = r.content.settings.clock.secondsPerHour / 4;
    for (let left = r.secondsUntil(minute); left > 0; left -= hour) {
      r.wait(Math.min(left, hour));
      if ((r.world.common.story?.scene ?? null) !== null) {
        const before = r.world.tick;
        this.settle(300);
        left -= (r.world.tick - before) / SIM_HZ;
      }
      if (r.world.common.place !== 'aubrune') continue;
      for (const p of BOTH) {
        const food = this.foodIn(p);
        if (food === null || r.world.players[p].needs.hunger >= 30) continue;
        if (!r.eat(p, food.item))
          r.note(
            `j${String(p)} ne mange pas ${food.item} en attendant (${r.lastRefusal(p) ?? 'sans raison dite'})`,
          );
      }
    }
    this.settle();
  }

  /** Les lits du duo, par ordre de préférence. */
  private beds(): [string, string][] {
    const r = this.robot;
    if (r.world.common.place !== 'aubrune') return [['couchette-nord', 'couchette-sud']];
    const pension: [string, string] = ['lit-pension-1', 'lit-pension-2'];
    const home: [string, string] = ['lit-de-la-maison', 'lit-de-la-maison'];
    return this.isPassed('le-train-de-5h12', 'toit') ? [home, pension] : [pension, home];
  }

  private lying(player: P): boolean {
    return postureOf(this.robot.state, player)?.kind === 'sleep';
  }

  /** Se couche, tous les deux; rend la raison si l'un n'y arrive pas. */
  lieDown(): Outcome {
    const r = this.robot;
    let failure: Outcome = OK;
    for (const pair of this.beds()) {
      failure = OK;
      for (const p of BOTH) {
        if (this.lying(p)) continue;
        const bed = pair[p];
        const used = r.use(p, bed);
        r.wait(0.4);
        // Le train attend et le réveil se choisit: le premier couché le met, comme le dit l'objectif.
        if (aimOf(r.sim, p)?.action === 'alarm' && !alarmIsSet(r.sim)) {
          // Le court délai où l'appui qui couche ne répond pas.
          r.wait(0.5);
          r.send(p, { type: 'act' });
          r.wait(0.2);
          r.note(`j${String(p)} met le réveil pour le train`);
        }
        if (!this.lying(p))
          failure = `j${String(p)} ne peut pas se coucher dans ${bed}: ${used.failure ?? 'aucune posture'}`;
      }
      if (failure === OK) return OK;
      r.note(failure);
    }
    return failure;
  }

  /** Passe la nuit: dîne, se couche dès l'heure permise, se réveille au matin. */
  sleepNight(): void {
    const r = this.robot;
    const from = r.content.settings.clock.sleepFrom;
    if (r.world.common.place === 'aubrune') {
      const start = r.content.settings.clock.dayStart;
      // Le carnet se finit d'abord, lavé (un joueur sale n'entend parler que de l'odeur); ce qui
      // reste jusqu'à l'heure du lit est compté comme temps mort.
      for (const p of BOTH)
        if (r.world.minutes >= start && r.world.players[p].needs.hygiene < 50) this.wash(p);
      if (r.world.minutes >= start && r.world.minutes < from) this.spare?.();
      // Le repas est un geste; l'attente de l'ouverture des commerces, elle, est un temps mort.
      const idle = Math.max(0, r.world.minutes >= start ? 9 * 60 + 5 - r.world.minutes : 0);
      if (idle > 0) this.waitUntilMinute(9 * 60 + 5);
      for (const p of BOTH) if (r.world.players[p].needs.hunger < 55) this.feed(p, 75);
      if (r.world.minutes >= start && r.world.minutes < from) {
        const minutes = Math.round(idle + from - r.world.minutes);
        this.gaps.push({ day: r.world.common.day, from: r.clock(), minutes });
        r.note(`TEMPS MORT: ${String(minutes)} min de jeu avant le lit`);
        this.waitUntilMinute(from + 3);
      }
    }
    const day = r.world.common.day;
    const awake = r.world.minutes < r.content.settings.clock.dayStart;
    const lain = this.lieDown();
    if (awake && r.world.common.day !== day) {
      // Veille finie peu avant l'aube: le jour s'est levé sur le chemin du lit, la nuit est blanche.
      for (const p of BOTH) r.standUp(p);
      r.note('nuit blanche: le jour se lève avant le lit');
      this.settle();
      return;
    }
    // Le réveil d'une scène de 5 h 12 sonne avant l'aube: nuit dormie, le jour change plus tard.
    const slept =
      lain === OK &&
      r.waitUntil(
        () => r.world.common.day !== day || r.world.progress.memory[EARLY_WAKE_KEY]?.day === day,
        40,
      );
    if (!slept) {
      r.block('quotidien.dormir', `la nuit ne passe pas en se couchant (${lain})`);
      r.waitUntil(() => r.world.common.day !== day, r.secondsUntil(360) + 30);
    }
    this.settle();
  }

  /** Attend qu'une fenêtre d'heures soit ouverte (en passant la nuit s'il le faut). */
  waitForWindow(from: number, to: number): void {
    const r = this.robot;
    if (r.inHours(from, to)) return;
    // Déjà passée aujourd'hui, et elle rouvre après le matin: on dort d'abord.
    if (from < r.world.minutes && from >= r.content.settings.clock.dayStart) this.sleepNight();
    if (!r.inHours(from, to)) this.waitUntilMinute(from + 2);
  }

  // ------------------------------------------------------------------ le quotidien

  private foodIn(player: P): { item: string; hunger: number } | null {
    const r = this.robot;
    let best: { item: string; hunger: number } | null = null;
    for (const slot of r.slots(player)) {
      if (slot.stack === null || this.kept.has(slot.stack.item)) continue;
      const food = r.content.items[slot.stack.item]?.food ?? null;
      if (food !== null && food.hunger > 0 && (best === null || food.hunger > best.hunger))
        best = { item: slot.stack.item, hunger: food.hunger };
    }
    return best;
  }

  /** Mange jusqu'à `target`: ce qu'il a, sinon ce qu'il achète. */
  feed(player: P, target = 70): void {
    const r = this.robot;
    let earned = false;
    for (let i = 0; i < 12 && r.world.players[player].needs.hunger < target; i++) {
      const food = this.foodIn(player);
      if (food !== null) {
        if (!r.eat(player, food.item)) {
          r.note(
            `j${String(player)} n'arrive pas à manger ${food.item} (${r.lastRefusal(player) ?? 'sans raison dite'})`,
          );
          return;
        }
        continue;
      }
      let bought = this.buyFood(player);
      // Bourse vide: l'autre moitié lui passe de l'argent par le coffre commun (carnet, V puis R),
      // sinon elle achète et passe le pain de la main à la main.
      if (bought.startsWith('argent') && this.passMoney(other(player), player)) {
        bought = this.buyFood(player);
        if (bought === OK) continue;
      }
      if (bought.startsWith('argent')) {
        const shared = this.shareFood(other(player), player);
        if (shared === OK) continue;
        bought = `${bought}; l'autre moitié: ${shared}`;
      }
      // Plus un sou à deux: on vend du bois avant de crier famine.
      if (bought.startsWith('argent') && !earned && this.earn(player)) {
        earned = true;
        continue;
      }
      if (bought !== OK) {
        if (r.world.players[player].needs.hunger < 15 || !bought.startsWith('aucun commerce'))
          r.note(
            `j${String(player)} a faim (${String(Math.round(r.world.players[player].needs.hunger))}) et ne trouve rien: ${bought}`,
          );
        if (r.world.players[player].needs.hunger < 8 && bought.startsWith('argent')) {
          r.block('quotidien.argent', `plus de quoi acheter à manger: ${bought}`);
          r.cheatMoney(player, 1000, 'quotidien.argent');
          continue;
        }
        return;
      }
    }
  }

  /** La moitié de la bourse de `giver` passe à `taker` par le coffre commun (gestes du carnet). */
  private passMoney(giver: P, taker: P): boolean {
    const r = this.robot;
    const amount = Math.floor(r.world.players[giver].money / 200) * 100;
    if (amount < 200) return false;
    const before = r.world.players[taker].money;
    r.send(giver, { type: 'chest_deposit', amount });
    r.send(taker, { type: 'chest_withdraw', amount });
    const passed = r.world.players[taker].money - before;
    if (passed > 0) {
      this.ledger.shared += passed;
      r.note(
        `j${String(giver)} passe ${String(passed)} c à j${String(taker)} par le coffre commun`,
      );
    }
    return passed > 0;
  }

  /** `giver` achète à manger s'il n'a rien, rejoint `eater` et lui donne une pile (geste « donner »). */
  private shareFood(giver: P, eater: P): Outcome {
    const r = this.robot;
    if (this.foodIn(giver) === null) {
      const bought = this.buyFood(giver);
      if (bought !== OK) return bought;
    }
    const food = this.foodIn(giver);
    if (food === null) return 'rien à partager';
    const body = r.world.players[eater].body;
    const walked = r.walkTo(giver, { x: body.x, y: body.y }, 1);
    if (walked !== null) return walked;
    r.face(giver, body);
    const slot = r.slots(giver).find((x) => x.stack?.item === food.item);
    if (slot === undefined) return 'rien à partager';
    const before = r.count(eater, food.item);
    const events = r.send(giver, { type: 'give_stack', from: slot.ref });
    r.wait(0.3);
    if (r.count(eater, food.item) > before) return OK;
    const refused = events.find((e) => e.type === 'refused' && e.player === giver);
    return `le don de ${food.item} ne passe pas (${refused?.type === 'refused' ? refused.reason : 'sans raison dite'})`;
  }

  private buyFood(player: P): Outcome {
    const r = this.robot;
    const money = r.world.players[player].money;
    let reason = 'aucun commerce de bouche ouvert';
    for (const [shop, item] of [
      ['fournil-pradel', 'pain'],
      ['epicerie-ferrand', 'pomme'],
    ] as const) {
      const def = r.place.shops[shop];
      const line = def?.sells.find((s) => s.item === item);
      if (def === undefined || line === undefined || !isOpen(def, r.world.minutes)) continue;
      if (money < line.price) {
        reason = `argent: ${String(money)} c, ${item} à ${String(line.price)} c`;
        continue;
      }
      const count = Math.max(1, Math.min(3, Math.floor(money / line.price)));
      const bought = this.buy(player, shop, item, count);
      if (bought === OK) {
        this.ledger.food += count * line.price;
        return OK;
      }
      reason = bought;
    }
    return reason;
  }

  private counterOf(shop: string): string | null {
    const r = this.robot;
    for (const object of r.place.map.objects)
      for (const brick of r.content.props[object.type]?.bricks ?? [])
        if (brick.brick === 'shop' && brick.shop === shop) return object.id;
    return null;
  }

  /** Ouvre la boutique à son comptoir (la réplique d'histoire du commerçant passe d'abord). */
  private openShop(player: P, shop: string): Outcome {
    const r = this.robot;
    const counter = this.counterOf(shop);
    if (counter === null) {
      // Pas de comptoir: l'étal s'ouvre en fin de conversation avec le commerçant.
      const keeper = r.place.shops[shop]?.keeper;
      if (keeper === undefined) return `le commerce ${shop} est absent du lieu`;
      const since = r.world.tick;
      r.wantShop = true;
      let failure: Outcome = OK;
      const pages: string[] = [];
      const opened = (): boolean =>
        r.lastShop !== null && r.lastShop.tick >= since && r.lastShop.player === player;
      for (let i = 0; i < SHOP_TALKS && !opened(); i++) {
        const talked = r.talk(player, keeper, null, false);
        if (talked.failure !== null) failure = talked.failure;
        pages.push(`${talked.seen.join('>')}[${talked.chosen.join(',')}]`);
        // Le commerçant veut d'abord donner quelque chose, et les poches sont pleines.
        if (talked.seen.some((page) => page.endsWith(`#${DIALOGUES.giftRefused.node}`))) {
          r.wantShop = false;
          const freed = this.makeRoom(player, GIFT_ROOM);
          r.wantShop = true;
          if (!freed) break;
        }
      }
      r.wantShop = false;
      if (opened()) {
        // Chaque réplique en attente (souvenir, histoire) passe avant l'offre: on compte les détours.
        if (pages.length > 1) {
          this.ledger.shopDetours.push({ at: r.clock(), shop, keeper, talks: pages.length });
          r.note(
            `étal de ${keeper} (${shop}) ouvert à la ${String(pages.length)}e conversation: ${pages.join(' | ')}`,
          );
        }
        return OK;
      }
      if (failure === OK) failure = `pages vues: ${pages.join(' | ')}`;
      return `${keeper} ne propose pas son étal (${shop}) en fin de conversation${failure === OK ? '' : `: ${failure}`}`;
    }
    for (let i = 0; i < 3; i++) {
      const reached = r.reach(player, counter);
      if (reached !== null) return reached;
      const aim = r.aim(player);
      if (aim !== null && aim.refusal !== null) return `comptoir ${counter}: ${aim.refusal}`;
      const events = r.press(player);
      if (events.some((e) => e.type === 'shop_opened' && e.player === player)) return OK;
      if (r.talking(player)) r.converse(player, null);
      else
        return `la boutique ${shop} ne s'ouvre pas (${r.lastRefusal(player) ?? 'sans raison dite'})`;
    }
    return `la boutique ${shop} ne s'ouvre pas: le commerçant parle à chaque appui`;
  }

  buy(player: P, shop: string, item: string, count: number): Outcome {
    const r = this.robot;
    const opened = this.openShop(player, shop);
    if (opened !== OK) return opened;
    const before = r.count(player, item);
    let events = r.send(player, { type: 'shop_buy', shop, item, count, chest: false });
    r.wait(0.2);
    if (r.count(player, item) - before >= count) return OK;
    let refused = events.find((e) => e.type === 'refused' && e.player === player);
    if (refused?.type === 'refused' && refused.reason === 'pockets-full' && this.makeRoom(player)) {
      // Une case libérée (passée à sa moitié): on revient au comptoir.
      const again = this.openShop(player, shop);
      if (again !== OK) return again;
      events = r.send(player, { type: 'shop_buy', shop, item, count, chest: false });
      r.wait(0.2);
      if (r.count(player, item) - before >= count) return OK;
      refused = events.find((e) => e.type === 'refused' && e.player === player);
    }
    return `achat de ${String(count)} ${item} refusé chez ${shop} (${refused?.type === 'refused' ? refused.reason : 'sans raison dite'})`;
  }

  sell(player: P, shop: string, item: string, count: number): Outcome {
    const r = this.robot;
    const opened = this.openShop(player, shop);
    if (opened !== OK) return opened;
    const money = r.world.players[player].money;
    const events = r.send(player, { type: 'shop_sell', shop, item, count });
    r.wait(0.2);
    const gained = r.world.players[player].money - money;
    if (gained > 0) {
      this.ledger.sold += gained;
      return OK;
    }
    const refused = events.find((e) => e.type === 'refused' && e.player === player);
    return `vente de ${String(count)} ${item} refusée chez ${shop} (${refused?.type === 'refused' ? refused.reason : 'sans raison dite'})`;
  }

  wash(player: P): Outcome {
    const r = this.robot;
    const body = r.world.players[player].body;
    const pumps = r.place.map.objects
      .filter((o) =>
        (r.content.props[o.type]?.bricks ?? []).some(
          (b) => b.brick === 'relieve' && b.need === 'hygiene',
        ),
      )
      .sort(
        (a, b) => Math.hypot(a.x - body.x, a.y - body.y) - Math.hypot(b.x - body.x, b.y - body.y),
      );
    let failure: Outcome = 'aucune pompe dans le lieu';
    for (const pump of pumps.slice(0, 2)) {
      const used = r.use(player, pump.id);
      if (used.failure === null) return OK;
      failure = used.failure;
    }
    return failure;
  }

  /** Avant une veille: manger à sa faim, se laver, et du pain en poche pour la nuit. */
  /**
   * La journée d'avant une veille (`minute`: l'heure du rendez-vous, le soir ou la nuit): manger
   * et se laver quand les commerces ont ouvert, puis refaire le plein en fin d'après-midi.
   */
  dayBefore(minute: number): void {
    const r = this.robot;
    if (r.world.common.place !== 'aubrune') return;
    const dawn = r.content.settings.clock.dayStart;
    const now = r.world.minutes;
    const morning = now >= dawn && now < 9 * 60;
    if (morning) this.waitUntilMinute(9 * 60);
    this.provision();
    // Rendez-vous tard le soir ou dans la nuit: un second repas vers 17 h, avant la fermeture.
    const late = minute >= 20 * 60 || minute < dawn;
    if (late && r.world.minutes >= dawn && r.world.minutes < 17 * 60) {
      this.waitUntilMinute(17 * 60);
      this.provision();
    }
  }

  /**
   * Bourses vides: le duo gagne de quoi manger comme un joueur le ferait, en vendant du bois au
   * menuisier (les bûches qu'il a déjà, sinon celles qu'il coupe). Rend vrai si de l'argent est entré.
   */
  earn(player: P): boolean {
    const r = this.robot;
    const buyer = Object.entries(r.place.shops)
      .map(([id, shop]) => ({ id, shop, price: buyPrice(shop, WOOD) }))
      .filter((x) => x.price !== null && isOpen(x.shop, r.world.minutes))
      .sort((a, b) => (b.price ?? 0) - (a.price ?? 0))[0];
    if (buyer === undefined) return false;
    const before = r.world.players[player].money;
    const kept = this.kept.has(WOOD);
    if (r.count(player, WOOD) < EARN_LOGS) {
      const got = this.acquire(player, WOOD, EARN_LOGS);
      if (!kept) this.kept.delete(WOOD);
      if (r.count(player, WOOD) === 0) {
        r.note(`pas de bois à vendre: ${got}`);
        return false;
      }
    }
    const sold = this.sell(player, buyer.id, WOOD, r.count(player, WOOD));
    const gained = r.world.players[player].money - before;
    r.note(
      gained > 0
        ? `bourses vides: j${String(player)} vend du bois chez ${buyer.id} (+${String(gained)} c)`
        : `vente de bois chez ${buyer.id}: ${sold}`,
    );
    return gained > 0;
  }

  provision(): void {
    const r = this.robot;
    if (r.world.common.place !== 'aubrune') return;
    for (const p of BOTH) {
      this.feed(p, 85);
      if (r.world.players[p].needs.hygiene < 45) this.wash(p);
      if (this.foodIn(p) !== null) continue;
      const bought = this.buyFood(p);
      if (bought.startsWith('argent')) this.shareFood(other(p), p);
    }
  }

  /** Avant chaque étape: manger, se laver, dormir, comme un joueur qui regarde ses jauges. */
  upkeep(): void {
    const r = this.robot;
    if (r.world.common.place !== 'aubrune') return;
    for (const p of BOTH) {
      const needs = r.world.players[p].needs;
      if (needs.hunger < 35) this.feed(p);
      if (needs.hygiene < 25) {
        const washed = this.wash(p);
        if (washed !== OK) r.note(`j${String(p)} ne peut pas se laver: ${washed}`);
      }
    }
    const late = r.world.minutes >= 1200 || r.world.minutes < r.content.settings.clock.dayStart;
    if (late || BOTH.some((p) => r.world.players[p].needs.sleep < 12)) this.sleepNight();
  }

  // ------------------------------------------------------------------ obtenir

  private toolOf(player: P, kind: string): string | null {
    const r = this.robot;
    for (const slot of r.slots(player))
      if (slot.stack !== null && r.content.items[slot.stack.item]?.tool?.kind === kind)
        return slot.stack.item;
    return null;
  }

  /**
   * Agit sur un objet du monde jusqu'à ce qu'il n'ait plus rien à donner (ou que `enough` soit
   * vrai): un appui par coup, l'outil demandé pris en main quand le jeu le réclame.
   */
  work(player: P, id: string, enough: () => boolean = () => false): Outcome {
    const r = this.robot;
    let toolTried: string | null = null;
    for (let i = 0; i < 60; i++) {
      if (enough()) return OK;
      const reached = r.reach(player, id);
      if (reached !== null) return reached;
      const aim = r.aim(player);
      if (aim === null) return `rien à viser en ${id}`;
      if (aim.refusal !== null) {
        const needs = /^needs-([a-z]+)$/.exec(aim.refusal);
        if (needs?.[1] !== undefined && toolTried !== needs[1]) {
          toolTried = needs[1];
          const tool = this.toolOf(player, needs[1]);
          if (tool === null) return `${id}: il faut un outil « ${needs[1]} », le joueur n'en a pas`;
          const held = r.hold(player, tool);
          if (held !== null) return held;
          continue;
        }
        if (aim.refusal === 'not-yet-back' || aim.refusal === 'nothing-now')
          return i > 0 ? OK : TOMORROW;
        return `${id}: « ${aim.verb} » refusé (${aim.refusal})`;
      }
      const events = r.press(player);
      events.push(...r.finishGesture(player));
      const refused = events.find((e) => e.type === 'refused' && e.player === player);
      if (refused?.type === 'refused') return `${id}: refus (${refused.reason})`;
      r.wait(0.1);
      if (r.aim(player)?.id !== id && r.reach(player, id) !== null) return OK;
    }
    return OK;
  }

  /** Objets du monde qui donnent `item`: tas à prendre, ressources à récolter (les plus proches d'abord). */
  private sourcesOf(player: P, item: string): { id: string; note: string | null }[] {
    const r = this.robot;
    const body = r.world.players[player].body;
    const out: { id: string; d: number; odds: number; note: string | null }[] = [];
    for (const object of r.place.map.objects) {
      // Les objets des intérieurs (annexe de la grille) ne sont pas des ressources du dehors.
      for (const brick of r.content.props[object.type]?.bricks ?? []) {
        let note: string | null = null;
        let odds = 1;
        if (brick.brick === 'gather' && brick.gives.item === item) note = null;
        else if (brick.brick === 'harvest') {
          const resource = r.content.resources[brick.resource];
          const entries = resource?.loot.filter((l) => l.item === item) ?? [];
          if (entries.length === 0) continue;
          const total = resource?.loot.reduce((sum, l) => sum + l.weight, 0) ?? 0;
          odds = total > 0 ? entries.reduce((sum, l) => sum + l.weight, 0) / total : 0;
          if (!entries.some((l) => lootAvailable(r.content, r.world, l)))
            note = `${object.id} (${brick.resource}) ne donne pas ${item} maintenant: saisons ${JSON.stringify(entries.map((l) => l.seasons))}, heures ${JSON.stringify(entries.map((l) => l.hours))}`;
        } else continue;
        out.push({
          id: object.id,
          d: Math.hypot(object.x - body.x, object.y - body.y),
          odds,
          note,
        });
      }
    }
    // Un joueur va d'abord là où l'objet sort souvent (une fouille avant un chêne), puis au plus près.
    return out.sort((a, b) => Math.round((b.odds - a.odds) * 4) || a.d - b.d);
  }

  /** Obtient `count` exemplaires par les moyens d'un joueur: prendre, récolter, acheter. */
  /**
   * Achète ce qui manque de `item` aux commerces du lieu qui en vendent. La bourse de l'autre
   * moitié sert aussi (elle passe par le coffre commun, gestes du carnet). Rend `ok`, `demain`
   * (commerce fermé) ou la raison; les refus s'ajoutent à `reasons`.
   */
  buyFromShops(player: P, item: string, count: number, reasons: string[] = []): Outcome {
    const r = this.robot;
    const enough = (): boolean => r.count(player, item) >= count;
    let tomorrow = false;
    for (const [id, shop] of Object.entries(r.place.shops)) {
      if (enough()) return OK;
      const line = shop.sells.find((s) => s.item === item);
      if (line === undefined) continue;
      const missing = count - r.count(player, item);
      const cost = missing * line.price;
      if (
        line.unlock !== undefined &&
        !evaluate({ world: r.world, content: r.content, actor: player }, line.unlock)
      ) {
        reasons.push(`${id} ne vend pas encore ${item} (condition ${JSON.stringify(line.unlock)})`);
        continue;
      }
      const duo = this.duoMoney();
      if (duo < cost) {
        reasons.push(
          `${id} vend ${item} à ${String(line.price)} c: il en faut ${String(missing)}, le duo a ${String(duo)} c`,
        );
        continue;
      }
      if (!isOpen(shop, r.world.minutes)) {
        tomorrow = true;
        reasons.push(`${id} fermé à cette heure`);
        continue;
      }
      this.gatherMoney(player, cost);
      const bought = this.buy(player, id, item, missing);
      if (bought === OK) this.ledger.other += cost;
      else reasons.push(bought);
    }
    if (enough()) return OK;
    return tomorrow ? TOMORROW : `il manque ${String(count - r.count(player, item))} ${item}`;
  }

  /** Ce que le duo peut dépenser: les deux bourses et le coffre commun. */
  private duoMoney(): number {
    const { players, common } = this.robot.world;
    return players[0].money + players[1].money + common.chest;
  }

  /** Réunit `cost` dans la bourse de `player`: le coffre commun, puis la bourse de l'autre (carnet). */
  private gatherMoney(player: P, cost: number): void {
    const r = this.robot;
    const purse = (): number => r.world.players[player].money;
    if (purse() >= cost) return;
    const before = purse();
    const fromOther = Math.min(
      r.world.players[other(player)].money,
      cost - purse() - r.world.common.chest,
    );
    if (fromOther > 0) r.send(other(player), { type: 'chest_deposit', amount: fromOther });
    const fromChest = Math.min(r.world.common.chest, cost - purse());
    if (fromChest > 0) r.send(player, { type: 'chest_withdraw', amount: fromChest });
    if (purse() > before) {
      this.ledger.shared += purse() - before;
      r.note(`j${String(player)} réunit ${String(purse() - before)} c par le coffre commun`);
    }
  }

  /**
   * Poches pleines: le joueur passe à sa moitié, de la main à la main, ce qui ne sert pas à
   * l'étape (ni outil, ni objet à porter). Rend vrai si une case s'est libérée.
   */
  makeRoom(player: P, wanted = 1): boolean {
    const r = this.robot;
    // Vendre ouvre une boutique, qui peut vouloir faire de la place à son tour: une fois suffit.
    if (this.makingRoom) return r.freeSlots(player) >= wanted;
    this.makingRoom = true;
    try {
      return this.freeUp(player, wanted);
    } finally {
      this.makingRoom = false;
    }
  }

  private makingRoom = false;

  /** Pourquoi la dernière tentative a remis à demain (dit dans le journal et dans le blocage). */
  waitWhy = '';

  private freeUp(player: P, wanted: number): boolean {
    const r = this.robot;
    const spare = (): { ref: SlotRef; stack: Stack }[] =>
      r
        .slots(player)
        .flatMap((slot) =>
          slot.stack === null ||
          this.kept.has(slot.stack.item) ||
          (r.content.items[slot.stack.item]?.tool ?? null) !== null
            ? []
            : [{ ref: slot.ref, stack: slot.stack }],
        );
    for (let round = 0; round < 6 && r.freeSlots(player) < wanted; round++) {
      const before = r.freeSlots(player);
      // D'abord vendre le surplus à qui l'achète (un commerce ouvert).
      for (const { stack } of spare()) {
        const buyer = Object.entries(r.place.shops).find(
          ([, shop]) => isOpen(shop, r.world.minutes) && buyPrice(shop, stack.item) !== null,
        );
        if (buyer === undefined) continue;
        const count = stack.count;
        const sold = this.sell(player, buyer[0], stack.item, count);
        r.note(
          `poches pleines: j${String(player)} vend ${String(count)} ${stack.item} chez ${buyer[0]} (${sold})`,
        );
        if (r.freeSlots(player) > before) break;
      }
      if (r.freeSlots(player) > before) continue;
      // Sinon passer une pile à sa moitié, de la main à la main.
      const partner = other(player);
      const body = r.world.players[partner].body;
      const given = spare()[0];
      // Jamais sa dernière case: l'autre peut attendre un cadeau lui aussi (et rendrait la pile).
      if (
        given !== undefined &&
        r.freeSlots(partner) > 1 &&
        r.walkTo(player, { x: body.x, y: body.y }, 1) === null
      ) {
        r.face(player, body);
        r.send(player, { type: 'give_stack', from: given.ref });
        r.wait(0.3);
        if (r.freeSlots(player) > before) {
          r.note(`poches pleines: j${String(player)} passe ${given.stack.item} à sa moitié`);
          continue;
        }
      }
      // Dernier recours d'un joueur: poser au sol ce qui sert le moins (un souvenir avant un repas).
      // Un objet d'histoire ne se pose pas (refus « story-item »): il reste en poche.
      const loose = spare().filter((x) => r.content.items[x.stack.item]?.story !== true);
      const put =
        loose.find((x) => (r.content.items[x.stack.item]?.food ?? null) === null) ?? loose[0];
      if (put !== undefined) {
        r.send(player, { type: 'drop', from: put.ref });
        r.wait(0.2);
        if (r.freeSlots(player) > before) {
          this.ledger.dropped.push(
            `${r.clock()}: j${String(player)} pose ${String(put.stack.count)} ${put.stack.item} au sol`,
          );
          r.note(
            `poches pleines: j${String(player)} pose ${String(put.stack.count)} ${put.stack.item} au sol (rien ne se vend ni ne se passe à sa moitié)`,
          );
          continue;
        }
      }
      r.note(
        `poches pleines chez j${String(player)}: rien ne se vend, ne se passe ni ne se pose (${r.lastRefusal(player) ?? 'sans refus dit'})`,
      );
      break;
    }
    return r.freeSlots(player) >= wanted;
  }

  /** L'étape en cours fait-elle réunir cet objet (il ne se mange ni ne se vend) ? */
  isKept(item: string): boolean {
    return this.kept.has(item);
  }

  /**
   * Ce que les étapes ouvertes font remettre ou garder en poche de cet objet (toutes suites
   * confondues): ce qu'un joueur ne vend pas quand il travaille pour de l'argent.
   */
  reserved(item: string): number {
    const r = this.robot;
    let count = 0;
    for (const [quest, state] of Object.entries(r.world.progress.quests)) {
      if (state.done) continue;
      const found = findQuest(r.content, quest);
      if (found === null) continue;
      for (const step of activeSteps(found.line, state.passed ?? []))
        for (const c of step.done)
          if ((c.type === 'deliver' || c.type === 'item_in_bag') && c.item === item)
            count += c.count;
    }
    return count;
  }

  /** Cet objet n'est plus à garder (réuni pour être vendu, pas pour une étape). */
  unkeep(item: string): void {
    this.kept.delete(item);
  }

  acquire(player: P, item: string, count: number): Outcome {
    const r = this.robot;
    this.kept.add(item);
    if (r.count(player, item) === 0) this.makeRoom(player);
    const enough = (): boolean => r.count(player, item) >= count;
    if (enough()) return OK;
    const traded = this.trade?.(player, item, count) ?? null;
    if (traded !== null) return traded;
    const reasons: string[] = [];
    let tomorrow = false;
    const sources = this.sourcesOf(player, item);
    const tried: string[] = [];
    for (const source of sources.slice(0, 16)) {
      if (enough()) return OK;
      if (source.note !== null) {
        reasons.push(source.note);
        continue;
      }
      if (r.freeSlots(player) === 0) this.makeRoom(player);
      const before = r.count(player, item);
      const worked = this.work(player, source.id, enough);
      if (worked === TOMORROW) tomorrow = true;
      else if (worked !== OK) reasons.push(worked);
      tried.push(
        `${source.id}: ${worked === TOMORROW ? 'vide, pas encore revenu' : worked === OK ? `${String(r.count(player, item) - before)} ${item}` : worked}`,
      );
    }
    if (enough()) return OK;
    if (this.buyFromShops(player, item, count, reasons) === TOMORROW) tomorrow = true;
    if (enough()) return OK;
    const offered = this.buyFromDialogues(player, item, count, reasons);
    if (offered === TOMORROW) tomorrow = true;
    if (enough()) return OK;
    if (tomorrow) {
      this.waitWhy = `il manque ${String(count - r.count(player, item))} ${item} après ${String(tried.length)} source(s) sur ${String(sources.length)}: ${tried.join('; ')}`;
      return TOMORROW;
    }
    if (sources.length === 0 && reasons.length === 0)
      return `${TOOLING}le robot ne sait pas obtenir « ${item} » (ni tas, ni ressource, ni commerce du lieu: cuisine, pêche, élevage ou culture)`;
    return `il manque ${String(count - r.count(player, item))} ${item}: ${reasons.join('; ')}`;
  }

  /**
   * Achète `item` à un habitant qui le vend en conversation (une offre payée: `take_money` et
   * `give_item` dans le même nœud, comme le pot de confiture de Rosalie). Absent du lieu ce jour:
   * `demain`. `null`: personne ne le vend ainsi.
   */
  private buyFromDialogues(
    player: P,
    item: string,
    count: number,
    reasons: string[],
  ): Outcome | null {
    const r = this.robot;
    const offers = r.place.dialogues.filter((d) =>
      Object.values(d.nodes).some(
        (n) =>
          n.kind === 'effects' &&
          n.effects.some((e) => e.type === 'give_item' && e.item === item) &&
          n.effects.some((e) => e.type === 'take_money'),
      ),
    );
    if (offers.length === 0) return null;
    let outcome: Outcome = 'aucune offre jouable';
    for (const dialogue of offers) {
      for (let i = 0; i < count && r.count(player, item) < count; i++) {
        const away = (): boolean => {
          const here = r.state.villagers[dialogue.villager];
          return here === undefined || here.life?.presence === 'away';
        };
        // Un marchand de passage (Rosalie, les jours de train) arrive dans la matinée: on l'attend.
        if (
          away() &&
          r.world.minutes >= r.content.settings.clock.dayStart &&
          r.world.minutes < PASSING_UNTIL
        ) {
          this.waitUntilMinute(PASSING_UNTIL);
          this.settle();
        }
        if (away()) {
          reasons.push(
            `${dialogue.villager} vend ${item} en conversation, mais n'est pas au bourg aujourd'hui`,
          );
          return TOMORROW;
        }
        // Comme en boutique: les deux bourses, puis du bois vendu par qui en porte le plus.
        const price = talkPrice(dialogue, item);
        if (this.duoMoney() < price)
          this.earn(r.count(other(player), WOOD) > r.count(player, WOOD) ? other(player) : player);
        if (this.duoMoney() < price) {
          reasons.push(
            `${dialogue.villager} vend ${item} à ${String(price)} c, le duo a ${String(this.duoMoney())} c`,
          );
          return TOMORROW;
        }
        this.gatherMoney(player, price);
        const before = r.count(player, item);
        const said = this.say(
          dialogue,
          { effect: (e) => loose(e).type === 'give_item' && loose(e).item === item },
          false,
          [player],
        );
        this.settle();
        if (r.count(player, item) > before) {
          r.note(
            `j${String(player)} achète ${item} à ${dialogue.villager} en conversation (« ${dialogue.id} »)`,
          );
          continue;
        }
        outcome =
          said === OK ? `${dialogue.villager} n'a pas donné ${item} (« ${dialogue.id} »)` : said;
        reasons.push(outcome);
        break;
      }
      if (r.count(player, item) >= count) return OK;
    }
    return outcome;
  }

  /** Bêche et sème: l'action du champ suit ce que le joueur tient et la case visée. */
  sow(player: P, field: string, crop: string, done: () => boolean): Outcome {
    const r = this.robot;
    const seed = `graines-${crop}`;
    const spade = this.toolOf(player, 'spade');
    if (spade === null) return `${field}: il faut une bêche, le joueur n'en a pas`;
    if (r.count(player, seed) === 0) {
      const got = this.acquire(player, seed, 1);
      if (got !== OK) return got;
    }
    let holding = spade;
    const first = r.reach(player, field);
    if (first !== null) return first;
    r.hold(player, holding);
    let same = 0;
    for (let i = 0; i < 80 && !done(); i++) {
      const reached = r.reach(player, field);
      if (reached !== null) return reached;
      const aim = r.aim(player);
      const refusal = aim?.refusal ?? null;
      if (
        refusal === 'needs-seed' ||
        refusal === 'already-tilled' ||
        refusal === 'needs-spade' ||
        refusal === 'needs-tilling'
      ) {
        const want = refusal === 'needs-seed' || refusal === 'already-tilled' ? seed : spade;
        same = want === holding ? same + 1 : 0;
        if (same > 2)
          return `${field}: « ${aim?.verb ?? ''} » refusé (${refusal}) avec ${holding} en main`;
        holding = want;
        const held = r.hold(player, holding);
        if (held !== null) return held;
        continue;
      }
      if (refusal !== null) return `${field}: « ${aim?.verb ?? ''} » refusé (${refusal})`;
      const verb = aim?.verb ?? '';
      r.press(player);
      r.finishGesture(player);
      r.wait(0.2);
      // Case bêchée: la bêche n'y fait plus rien de neuf, on passe aux graines.
      if (holding === spade && r.aim(player)?.verb !== verb) {
        holding = seed;
        r.hold(player, seed);
      } else if (i > 30 && holding === spade) {
        holding = seed;
        r.hold(player, seed);
      }
    }
    return done()
      ? OK
      : `${field}: après 80 gestes, rien de semé (${r.lastRefusal(player) ?? 'aucun refus dit'})`;
  }

  // ------------------------------------------------------------------ parler

  /** Dialogues du lieu qui portent un effet donné, avec le but à viser. */
  private dialoguesWith(
    match: (effect: Loose) => boolean,
  ): { dialogue: DialogueDef; needs: { item: string; count: number }[] }[] {
    const out: { dialogue: DialogueDef; needs: { item: string; count: number }[] }[] = [];
    for (const dialogue of this.robot.place.dialogues) {
      let found = false;
      const needs: { item: string; count: number }[] = [];
      for (const node of Object.values(dialogue.nodes)) {
        const lists: (readonly unknown[])[] = [];
        if (node.kind === 'effects') lists.push(node.effects);
        if (node.kind === 'choice') for (const option of node.options) lists.push(option.effects);
        for (const list of lists) {
          if (!list.some((e) => match(loose(e)))) continue;
          found = true;
          for (const e of list) {
            const fx = loose(e);
            if (
              fx.type === 'take_item' &&
              typeof fx.item === 'string' &&
              typeof fx.count === 'number'
            )
              needs.push({ item: fx.item, count: fx.count });
          }
        }
      }
      if (found) out.push({ dialogue, needs });
    }
    return out;
  }

  /** Objets qu'une option ou un embranchement du dialogue demande d'avoir en poche. */
  private wantedItems(dialogue: DialogueDef): { item: string; count: number }[] {
    const out: { item: string; count: number }[] = [];
    const scan = (conditions: readonly unknown[]): void => {
      for (const c of conditions) {
        const x = loose(c);
        if (x.type === 'item_in_bag' && typeof x.item === 'string')
          out.push({ item: x.item, count: typeof x.count === 'number' ? x.count : 1 });
      }
    };
    for (const node of Object.values(dialogue.nodes)) {
      if (node.kind === 'choice') for (const option of node.options) scan(option.when);
      if (node.kind === 'branch') for (const branch of node.cases) scan(branch.when);
    }
    return out;
  }

  /** Le dialogue donne quelque chose à celui qui parle, ou lui ouvre un écran. */
  private isPersonal(dialogue: DialogueDef): boolean {
    const gifts = GIFTS;
    for (const node of Object.values(dialogue.nodes)) {
      if (node.kind === 'line' && node.opens !== undefined) return true;
      if (node.kind === 'effects' && node.effects.some((e) => gifts.has(loose(e).type)))
        return true;
      if (
        node.kind === 'choice' &&
        node.options.some((o) => o.effects.some((e) => gifts.has(loose(e).type)))
      )
        return true;
    }
    return false;
  }

  /** Va parler, en attendant l'ouverture si la porte ou le comptoir est fermé à cette heure. */
  private talkWithHours(player: P, villager: string, goal: TalkGoal): ReturnType<Robot['talk']> {
    const r = this.robot;
    let result = r.talk(player, villager, goal);
    if (
      result.seen.some((page) => page.endsWith(`#${DIALOGUES.giftRefused.node}`)) &&
      this.makeRoom(player, GIFT_ROOM)
    ) {
      // Le don n'a pas tenu dans les poches: une fois la place faite, l'habitant le redonne.
      result = r.talk(player, villager, goal);
    }
    if (result.failure === null) return result;
    if (result.failure.includes('bloqué en chemin')) {
      // Une foule de fête ou un habitant qui passe: on laisse passer une demi-heure, autre départ.
      r.wait(r.content.settings.clock.secondsPerHour / 2);
      result = r.talk(player, villager, goal);
      if (result.failure === null) return result;
    }
    const start = r.content.settings.clock.dayStart;
    const offHours = r.world.minutes < 8 * 60 || r.world.minutes >= 17 * 60;
    if (!offHours && !/closed|locked|n'est pas dans le lieu/.test(result.failure)) {
      // Un second essai tout de suite: l'habitant marchait peut-être.
      r.wait(2);
      result = r.talk(player, villager, goal);
      if (result.failure === null) return result;
    }
    if (offHours) {
      r.note(`${villager} injoignable à cette heure (${result.failure}): on revient demain à 9 h`);
      if (r.world.minutes >= start && r.world.minutes >= 17 * 60) this.sleepNight();
      if (r.world.minutes < 9 * 60) this.waitUntilMinute(9 * 60);
      result = r.talk(player, villager, goal);
    }
    return result;
  }

  private bringOther(player: P): void {
    const r = this.robot;
    const body = r.world.players[player].body;
    if (r.distance(other(player), body) > 3) r.walkTo(other(player), { x: body.x, y: body.y }, 2);
  }

  /**
   * Fait venir un dialogue précis: parle à son habitant jusqu'à ce qu'il vienne (un autre, plus
   * prioritaire, peut passer d'abord), par le joueur pour qui il est jouable.
   */
  private say(
    dialogue: DialogueDef,
    goal: TalkGoal,
    together: boolean,
    players: readonly P[] = BOTH,
  ): Outcome {
    const r = this.robot;
    let reason: Outcome = '';
    for (const player of players) {
      const seen: string[] = [];
      for (let i = 0; i < 4; i++) {
        if (together) {
          r.reach(player, dialogue.villager);
          this.bringOther(player);
        }
        const result = this.talkWithHours(player, dialogue.villager, goal);
        if (result.failure !== null) {
          reason = result.failure;
          break;
        }
        seen.push(...result.seen);
        if (result.seen.some((page) => page.startsWith(`${dialogue.id}#`))) {
          const reached =
            goal === null ||
            !('node' in goal) ||
            result.seen.includes(`${dialogue.id}#${goal.node}`);
          if (reached) return OK;
          // Le dialogue est venu, pas la réplique attendue: une option demande un objet en poche.
          const wanted = this.wantedItems(dialogue).filter(
            (w) => r.count(player, w.item) < w.count,
          );
          if (wanted.length === 0 || i > 0) return OK;
          for (const w of wanted) {
            const got = this.acquire(player, w.item, w.count);
            if (got !== OK) return got === TOMORROW ? TOMORROW : `pour « ${dialogue.id} »: ${got}`;
          }
          continue;
        }
        this.settle();
        const playable = playableDialogues(r.sim, player, dialogue.villager).map((d) => d.id);
        if (!playable.includes(dialogue.id)) {
          const failing = dialogue.when.filter(
            (c) => !evaluate({ world: r.world, content: r.content, actor: player }, c),
          );
          // Il attend qu'on lui apporte quelque chose: on va le chercher, puis on revient.
          const wanted = failing.find((c) => c.type === 'item_in_bag');
          if (wanted?.type === 'item_in_bag' && i === 0) {
            const got = this.acquire(player, wanted.item, wanted.count);
            if (got === OK) continue;
            return got === TOMORROW ? TOMORROW : `pour « ${dialogue.id} »: ${got}`;
          }
          reason = `« ${dialogue.id} » n'est pas jouable pour j${String(player)} chez ${dialogue.villager}: conditions fausses ${JSON.stringify(failing)}; vus à la place: ${seen.join(', ')}`;
          break;
        }
        reason = `« ${dialogue.id} » ne vient pas chez ${dialogue.villager} après ${String(i + 1)} conversation(s); vus: ${seen.join(', ')}`;
      }
    }
    return reason;
  }

  /** Suit le repère de l'étape, comme un joueur qui ne sait rien d'autre. */
  private followTarget(step: QuestStepDef, done: () => boolean, both = false): Outcome {
    const r = this.robot;
    const t = step.target;
    if (t === null) {
      r.wait(1);
      return OK;
    }
    if ('point' in t) {
      const walked = r.walkBoth(r.point(t.point), 1.5);
      r.wait(1);
      return walked ?? OK;
    }
    let failure: Outcome = OK;
    for (const p of BOTH) {
      if (done() && !both) return OK;
      if (step.together) this.bringOther(p);
      const result = this.talkWithHours(p, t.villager, null);
      if (result.failure !== null) failure = result.failure;
      this.settle();
    }
    return failure;
  }

  // ------------------------------------------------------------------ franchir

  /** Fait partir une scène de monde: le fait attendu, l'heure, le lieu. */
  private provokeScene(sceneId: string, step: QuestStepDef, done: () => boolean): Outcome {
    const r = this.robot;
    const def = r.place.scenes[sceneId];
    if (def === undefined) return `scène ${sceneId} absente du lieu`;
    const trigger = def.trigger;
    if (trigger === null) {
      const sources = this.dialoguesWith((e) => e.type === 'play_scene' && e.scene === sceneId);
      const source = sources[0];
      if (source === undefined) return this.followTarget(step, done);
      for (const need of source.needs) {
        const got = this.acquire(0, need.item, need.count);
        if (got !== OK) return got;
      }
      return this.say(
        source.dialogue,
        { effect: (e) => loose(e).type === 'play_scene' && loose(e).scene === sceneId },
        def.together,
      );
    }
    let point: (Spot & { radius: number }) | null = null;
    let window: { from: number; to: number } | null = null;
    for (const c of trigger.when) {
      if (c.type === 'reach')
        point = { ...r.point(c.point), radius: Math.max(1, (c.radius ?? 2.5) - 2) };
      else if (c.type === 'time_is') window = { from: c.from, to: c.to };
      else if (!this.holds(c)) {
        if (c.type === 'event_is')
          return `la scène « ${sceneId} » attend la fête ${JSON.stringify(c.events)}; on est ${r.clock()}, ${r.season()}`;
        return `la scène « ${sceneId} » attend ${JSON.stringify(c)} (vaut ${JSON.stringify(c.type === 'remembered' ? this.fact(c.key) : null)})`;
      }
    }
    if (trigger.at !== null) {
      if (point === null) {
        const dawn = r.content.settings.clock.dayStart;
        if (trigger.at < dawn && trigger.at >= dawn - 60) {
          // Juste avant l'aube: elle se joue au réveil (le jeu la rattrape), la nuit se passe au lit.
          if (!r.inHours(trigger.at, trigger.at + 50)) this.sleepNight();
          this.settle();
          return OK;
        }
        // En soirée ou en pleine nuit: il faut être debout à l'heure dite, au repère de l'étape.
        if (r.world.minutes >= dawn && r.world.minutes > trigger.at) this.sleepNight();
        this.dayBefore(trigger.at);
        this.followTarget(step, done);
        this.waitUntilMinute(trigger.at + 2);
        this.settle();
        return OK;
      }
      // Il faut y être à l'heure: on veille sur place, côte à côte (une scène à deux ne part que
      // si les joueurs sont réunis), après avoir mangé, s'être lavé et pris du pain pour la nuit.
      this.dayBefore(trigger.at);
      const spot = { ...point, radius: Math.min(point.radius, 1.5) };
      const walked = r.walk({ 0: spot, 1: spot });
      this.waitUntilMinute(trigger.at + 2);
      this.settle();
      if (!this.holds({ type: 'scene_seen', scene: sceneId })) {
        const where = BOTH.map(
          (p) =>
            `j${String(p)} à ${r.distance(p, spot).toFixed(1)} m (posture ${postureOf(r.state, p)?.kind ?? 'debout'}, besoins ${JSON.stringify(Object.values(r.world.players[p].needs).map(Math.round))})`,
        );
        r.note(
          `la scène « ${sceneId} » n'est pas partie à l'heure dite: ${where.join(', ')}; scène en cours ${r.world.common.story?.scene?.id ?? 'aucune'}; file ${JSON.stringify(r.world.common.story?.queue ?? [])}; conditions ${JSON.stringify(trigger.when.map((c) => this.holds(c)))}`,
        );
      }
      return walked[0] ?? walked[1] ?? OK;
    }
    if (window !== null) {
      // Une veille de nuit se prépare comme un départ: le ventre plein et du pain en poche.
      if (window.from >= 19 * 60 || window.from < 6 * 60) this.dayBefore(window.from);
      this.waitForWindow(window.from, window.to);
    }
    if (point !== null) {
      const spot = { ...point, radius: Math.min(point.radius, 1.5) };
      const walked = r.walk({ 0: spot, 1: spot });
      r.wait(2);
      this.settle();
      return walked[0] ?? walked[1] ?? OK;
    }
    r.wait(2);
    return OK;
  }

  private handle(step: QuestStepDef, c: StepCondition, done: () => boolean): Outcome {
    const r = this.robot;
    // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- les autres types de condition n'ont pas de geste propre: le repère de l'étape (`default`)
    switch (c.type) {
      case 'talked': {
        const dialogue = r.place.dialogues.find((d) => d.id === c.dialogue);
        if (dialogue === undefined) return `dialogue ${c.dialogue} absent du lieu`;
        const goal: TalkGoal = c.node === undefined ? null : { node: c.node };
        const first = this.say(dialogue, goal, step.together, [0]);
        if (first !== OK) return this.say(dialogue, goal, step.together, [1]);
        // Ce qui se donne ou se règle par joueur (outils, sac, apparence): l'autre moitié y passe aussi.
        if (dialogue.once === 'player' || this.isPersonal(dialogue)) {
          const second = this.talkWithHours(1, dialogue.villager, goal);
          if (second.failure !== null)
            r.note(`l'autre moitié ne peut pas parler à ${dialogue.villager}: ${second.failure}`);
          this.settle();
        }
        return OK;
      }
      case 'deliver': {
        const actor: P = r.count(1, c.item) > r.count(0, c.item) ? 1 : 0;
        // Tout ce que l'étape fait porter à cet habitant se remet d'un coup: on réunit tout d'abord.
        let pending: Outcome = OK;
        for (const d of step.done) {
          if (d.type !== 'deliver' || d.villager !== c.villager) continue;
          const got = this.acquire(actor, d.item, d.count);
          if (got === OK) continue;
          if (got !== TOMORROW) return got;
          pending = TOMORROW;
        }
        if (pending !== OK) return pending;
        if (step.together) {
          r.reach(actor, c.villager);
          this.bringOther(actor);
        }
        return this.talkWithHours(actor, c.villager, null).failure ?? OK;
      }
      case 'reach': {
        // Deux points à tenir en même temps (les deux bouts d'une corde): un joueur à chacun.
        const ends = step.done.flatMap((d) => (d.type === 'reach' && d.who !== 'both' ? [d] : []));
        const [one, two] = ends;
        if (ends.length === 2 && one !== undefined && two !== undefined) {
          const spot = (d: typeof one): Spot & { radius: number } => ({
            ...r.point(d.point),
            radius: Math.max(0.6, (d.radius ?? 2.5) - 1),
          });
          const held = r.walk({ 0: spot(one), 1: spot(two) });
          r.wait(1);
          return held[0] ?? held[1] ?? OK;
        }
        const at = { ...r.point(c.point), radius: Math.max(0.6, (c.radius ?? 2.5) - 1) };
        const walked = r.walk({ 0: at, 1: at });
        r.wait(1);
        return walked[0] ?? walked[1] ?? OK;
      }
      case 'scene_seen':
        return this.provokeScene(c.scene, step, done);
      case 'remembered': {
        const sources = this.dialoguesWith(
          (e) =>
            e.type === 'remember' &&
            e.key === c.key &&
            (c.equals === undefined || e.value === c.equals),
        );
        if (sources.length === 0) {
          // Un fait de chantier (`<lieu>.<logement>.<pièce>`): la pièce se restaure.
          const [, housing, room] = c.key.split('.');
          if (
            housing !== undefined &&
            room !== undefined &&
            r.place.housings[housing] !== undefined &&
            this.build !== null
          )
            return this.build(housing, room);
          // Un fait d'arrivée de véhicule (« allez jusqu'au passage »): on y mène la draisine.
          const ridden = this.ride?.(c.key) ?? null;
          if (ridden !== null) return ridden;
          // Un fait de prise unique (la Baronne): la pêche à deux.
          const caught = this.pairCatch?.(c.key) ?? null;
          if (caught !== null) return caught;
          return this.followTarget(step, done);
        }
        let reason: Outcome = OK;
        // Une autre façon de payer (des pommes pour des radis) peut n'être pas encore admise: on revient.
        let tomorrow = false;
        // On ne réunit rien pour un échange qui n'est pas ouvert (heure, saison, délai): objets mis à part.
        const open = sources.filter((x) =>
          x.dialogue.when.every(
            (w) => JSON.stringify(w).includes('"item_in_bag"') || this.holds(w),
          ),
        );
        for (const source of open.length > 0 ? open : sources) {
          if (done()) break;
          for (const p of BOTH) {
            if (done() && p === 1 && c.of !== 'actor') break;
            let short: Outcome = OK;
            for (const need of source.needs) {
              short = this.acquire(p, need.item, need.count);
              if (short !== OK) break;
            }
            if (short !== OK) {
              reason = short;
              if (short === TOMORROW) tomorrow = true;
              continue;
            }
            const said = this.say(
              source.dialogue,
              { effect: (e) => loose(e).type === 'remember' && loose(e).key === c.key },
              step.together,
              [p],
            );
            if (said !== OK) {
              reason = said;
              r.note(`« ${source.dialogue.id} » (j${String(p)}): ${said}`);
            }
          }
          if (done()) return OK;
        }
        if (tomorrow && !done()) return TOMORROW;
        return reason;
      }
      case 'need_at_least': {
        for (const p of BOTH) {
          if (r.world.players[p].needs[c.need] >= c.value) continue;
          if (c.need === 'hunger') this.feed(p, c.value + 1);
          else if (c.need === 'hygiene') {
            const washed = this.wash(p);
            if (washed !== OK) return washed;
          }
        }
        if (c.need === 'sleep' && BOTH.some((p) => r.world.players[p].needs.sleep < c.value))
          this.sleepNight();
        return OK;
      }
      case 'days_since':
        // « Va dormir »: une nuit doit passer depuis l'ouverture de l'étape.
        this.sleepNight();
        return OK;
      case 'harvested': {
        for (const id of c.objects) {
          const worked = this.work(0, id);
          if (worked !== OK && worked !== TOMORROW) return worked;
        }
        return OK;
      }
      case 'sown': {
        const field = c.objects[0] ?? 'potager';
        // La première case ici, les suivantes par `onSown` (le carré entier).
        const cells = (): number =>
          (fieldView(r.sim, field) ?? []).filter((x) => x.crop !== null).length;
        const before = cells();
        const sown = this.sow(0, field, c.crop ?? 'radis', () => done() || cells() > before);
        if (sown === OK) this.onSown?.(field, `graines-${c.crop ?? 'radis'}`);
        return sown;
      }
      case 'item_in_bag':
        return this.acquire(0, c.item, c.count);
      case 'decision_is': {
        const option = step.decision?.options[0];
        const sources = this.dialoguesWith((e) => e.type === 'choose' && e.decision === c.decision);
        const source = sources[0];
        if (source === undefined || option === undefined) return this.followTarget(step, done);
        let reason: Outcome = OK;
        for (const p of BOTH) {
          const said = this.say(
            source.dialogue,
            {
              effect: (e) =>
                loose(e).type === 'choose' &&
                loose(e).decision === c.decision &&
                loose(e).option === option,
            },
            step.together,
            [p],
          );
          if (said !== OK) reason = said;
        }
        return reason;
      }
      case 'bag_slots_at_least':
        // Un sac par joueur: les deux y vont.
        return this.followTarget(step, done, true);
      case 'event_is':
        return `l'étape attend la fête ${JSON.stringify(c.events)}; on est ${r.clock()}, ${r.season()}`;
      case 'posture': {
        if (c.posture === 'sleep') return this.lieDown();
        // S'asseoir: le banc le plus proche du repère de l'étape.
        const at =
          step.target !== null && 'point' in step.target
            ? r.point(step.target.point)
            : r.world.players[0].body;
        const seats = r.place.map.objects
          .filter((o) => r.content.props[o.type]?.bricks.some((b) => b.brick === 'sit') === true)
          .sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
        const seat = seats[0];
        if (seat === undefined) return 'aucun siège dans le lieu';
        for (const p of c.who === 'both' ? BOTH : ([0] as const)) {
          const used = r.use(p, seat.id);
          r.wait(1);
          if (used.failure !== null) return used.failure;
        }
        return OK;
      }
      default:
        return this.followTarget(step, done);
    }
  }

  /** Tente l'étape par les gestes; rend `ok`, `demain` ou la raison de l'échec. */
  private solve(quest: string, step: QuestStepDef): Outcome {
    const r = this.robot;
    const done = (): boolean => this.isPassed(quest, step.id);
    let outcome: Outcome = OK;
    // Première visite: un joueur suit d'abord le repère quand il mène à quelqu'un (c'est là que se
    // donnent la consigne, la recette, l'objet à porter), avant de courir après les objets.
    const id = `${quest}.${step.id}`;
    // Ce que la suite fait réunir se garde d'une étape à l'autre (deux étapes peuvent courir de
    // front); le plat cuisiné aussi, qui sort du poste sans passer par `acquire`.
    if (this.keptFor !== quest) {
      this.kept.clear();
      this.keptFor = quest;
      // Ce qu'une vente de l'histoire reprendra (les œufs d'Odette) ne se mange pas avant elle.
      const line = r.place.quests[quest];
      const sold = new Set(
        Object.values(r.place.shops).flatMap((shop) => shop.sells.map((l) => l.item)),
      );
      for (const s of line?.chapters.flatMap((ch) => ch.steps) ?? [])
        for (const c of s.done)
          if (c.type === 'remembered')
            for (const source of this.dialoguesWith(
              (e) => e.type === 'remember' && e.key === c.key,
            ))
              // Ce qui se rachète (les pommes) reste de la nourriture comme une autre.
              for (const need of source.needs) if (!sold.has(need.item)) this.kept.add(need.item);
    }
    for (const c of step.done)
      if (c.type === 'deliver' || c.type === 'item_in_bag') this.kept.add(c.item);
    const target = step.target;
    if (
      !this.visited.has(id) &&
      target !== null &&
      'villager' in target &&
      step.done.some((c) => c.type !== 'talked')
    ) {
      this.visited.add(id);
      // Chacun sa conversation: ce qui se donne là (outils, sac, recette) se donne par joueur.
      for (const p of this.visitors) {
        const seen = this.talkWithHours(p, target.villager, null);
        if (seen.failure !== null)
          r.note(`repère ${target.villager} (joueur ${String(p)}): ${seen.failure}`);
        this.settle();
      }
    }
    for (let round = 0; round < 3 && !done(); round++) {
      const unmet = step.done.filter((c) => !this.holds(c));
      const c = unmet[0];
      if (c === undefined) {
        // Tout est fait: l'étape attend la place de son don (le jeu le dit: « poches pleines »).
        const gifts = step.onDone.filter((e) => GIFTS.has(loose(e).type)).length;
        if (gifts > 0) for (const p of BOTH) this.makeRoom(p, gifts);
        r.wait(1);
        this.settle();
        continue;
      }
      outcome = this.handle(step, c, done);
      r.wait(0.5);
      this.settle();
      if (outcome !== OK) break;
    }
    if (done()) return OK;
    if (outcome === OK) {
      // Le geste attendu est fait, l'étape ne passe pas: reste le repère.
      const followed = this.followTarget(step, done);
      r.wait(0.5);
      this.settle();
      if (done()) return OK;
      const unmet = step.done.filter((c) => !this.holds(c));
      const scene = r.world.common.story?.scene ?? null;
      const context = `${scene === null ? '' : `; scène en cours ${scene.id}#${String(scene.beat)}`}; derniers refus: ${r.recentRefusals().slice(-3).join(' ; ') || 'aucun'}`;
      return `gestes faits, étape non franchie: restent ${JSON.stringify(unmet)}${followed === OK ? '' : ` (${followed})`}${context}`;
    }
    return outcome;
  }

  /** Dernier recours, après consignation: le strict nécessaire, puis l'étape de force. */
  private force(quest: string, step: QuestStepDef, reason: string): void {
    const r = this.robot;
    const id = `${quest}.${step.id}`;
    r.block(id, reason);
    const done = (): boolean => this.isPassed(quest, step.id);
    // L'argent manque (devis, puis achats): la somme manquante, et rien d'autre, puis l'étape se
    // rejoue par les gestes, autant de fois qu'un prix l'arrête.
    let last = reason;
    for (let round = 0; round < 8 && !done(); round++) {
      const short = missingMoney(last);
      if (short === null || short <= 0) break;
      r.cheatMoney(0, short, id);
      last = this.solve(quest, step);
      for (let day = 0; day < 3 && !done() && last === TOMORROW; day++) {
        this.sleepNight();
        this.waitUntilMinute(8 * 60 + 30);
        last = this.solve(quest, step);
      }
      if (!done()) r.note(`${id}: l'argent donné, l'étape résiste encore: ${last}`);
    }
    if (done()) return;
    for (const c of step.done) {
      if (this.holds(c)) continue;
      if (c.type === 'deliver') {
        const missing = c.count - r.count(0, c.item);
        if (missing > 0) this.makeRoom(0);
        if (missing > 0) r.cheatItem(0, c.item, missing, id);
        if (step.together) {
          r.reach(0, c.villager);
          this.bringOther(0);
        }
        r.talk(0, c.villager, null);
      } else if (c.type === 'item_in_bag') r.cheatItem(0, c.item, c.count, id);
      else if (c.type === 'need_at_least')
        for (const p of BOTH) r.cheatNeed(p, c.need, c.value + 1, id);
      else if (c.type === 'remembered') r.cheatFact(c.key, c.equals ?? true, id);
    }
    r.wait(1);
    this.settle();
    if (!done()) r.cheatPass(quest, step.id, id);
    r.wait(1);
    this.settle();
  }

  /** Fait ce qui peut l'être maintenant dans une suite facultative, sans passer de nuit. */
  playOpenSteps(quest: string): void {
    const r = this.robot;
    const line = r.place.quests[quest];
    const [kept, keptFor] = [[...this.kept], this.keptFor];
    const tried = new Set<string>();
    this.visitors = [0];
    while (line !== undefined) {
      const state = r.world.progress.quests[quest];
      if (state === undefined || state.done) break;
      const waits = (s: QuestStepDef): boolean =>
        s.done.some((c) => c.type === 'quest_step' || c.type === 'days_since');
      const step = activeSteps(line, state.passed ?? []).find((s) => !tried.has(s.id) && !waits(s));
      if (step === undefined) break;
      tried.add(step.id);
      r.context = `${quest}.${step.id}`;
      this.readStep(quest, step);
      const outcome = this.solve(quest, step);
      if (!this.isPassed(quest, step.id))
        r.note(
          `${quest}.${step.id}: laissé (${outcome}${this.waitWhy === '' ? '' : `, ${this.waitWhy}`})`,
        );
    }
    this.kept.clear();
    for (const item of kept) this.kept.add(item);
    this.keptFor = keptFor;
    this.visitors = BOTH;
  }

  /** Joue une suite jusqu'au bout. Rend vrai si elle est finie. */
  /** Vit jusqu'au matin du jour `day` (manger, se laver, dormir), en relevant les moments du jour. */
  liveUntilDay(day: number, maxNights = 6): void {
    const r = this.robot;
    r.context = 'quotidien';
    for (let night = 0; night < maxNights && r.world.common.day < day; night++) {
      this.upkeep();
      this.sleepNight();
      this.settle();
    }
    this.waitUntilMinute(8 * 60 + 30);
    for (const name of this.pendingMoments.splice(0)) this.moment(name);
    this.flush();
  }

  playLine(quest: string, maxDays = 40): boolean {
    const r = this.robot;
    const found = findQuest(r.content, quest);
    if (found === null) throw new Error(`suite ${quest} absente`);
    const startDay = r.world.common.day;
    const failures = new Map<string, number>();
    const waits = new Map<string, number>();
    const worked = new Set<string>();
    for (let guard = 0; guard < 600; guard++) {
      this.settle();
      for (const name of this.pendingMoments.splice(0)) this.moment(name);
      const state = r.world.progress.quests[quest];
      if (state === undefined) {
        r.block(
          `${quest}.ouverture`,
          `la suite ne s'ouvre pas: conditions ${JSON.stringify(found.line.requires)}`,
        );
        return false;
      }
      if (state.done) return true;
      if (r.world.common.place !== found.place) {
        r.block(
          `${quest}.lieu`,
          `la suite se joue à ${found.place}, le duo est à ${r.world.common.place}`,
        );
        return false;
      }
      if (r.world.common.day - startDay > maxDays) {
        r.block(`${quest}.duree`, `plus de ${String(maxDays)} jours de jeu sans finir la suite`);
        return false;
      }
      for (const p of BOTH)
        if (r.world.common.story?.tracked[p] !== quest) r.send(p, { type: 'quest_track', quest });
      this.upkeep();
      this.water?.();
      const steps = activeSteps(found.line, state.passed ?? []).filter(
        (s) => !this.later.has(s.id),
      );
      if (steps.length === 0) {
        r.wait(2);
        continue;
      }
      let progressed = false;
      let tomorrow: string | null = null;
      let waited = '';
      const reasons: string[] = [];
      for (const step of steps) {
        r.context = `${quest}.${step.id}`;
        this.readStep(quest, step);
        this.waitWhy = '';
        const outcome = this.solve(quest, step);
        if (this.isPassed(quest, step.id)) {
          progressed = true;
          break;
        }
        if (outcome === TOMORROW) {
          tomorrow = step.id;
          waited = this.waitWhy;
        } else {
          reasons.push(`${step.id}: ${outcome}`);
          r.note(`échec ${quest}.${step.id}: ${outcome}`);
        }
      }
      this.flush();
      if (progressed) continue;
      if (tomorrow !== null && (waits.get(tomorrow) ?? 0) < 6) {
        waits.set(tomorrow, (waits.get(tomorrow) ?? 0) + 1);
        r.note(
          `${quest}.${tomorrow}: pas possible aujourd'hui, on y revient demain${waited === '' ? '' : ` (${waited})`}`,
        );
        // Un jour de fête ou de commande se relève le jour même, pas au lendemain de l'attente.
        for (const name of this.pendingMoments.splice(0)) this.moment(name);
        const day = r.world.common.day;
        if (this.idle?.() === true) continue;
        // Une séance qui a passé la nuit a déjà mené au lendemain.
        if (r.world.common.day === day) this.sleepNight();
        this.waitUntilMinute(8 * 60 + 30);
        continue;
      }
      const step = steps[0];
      if (step === undefined) continue;
      if (tomorrow === step.id && reasons.length === 0)
        reasons.push(`${step.id}: remis à demain 6 jours de suite sans y arriver: ${waited}`);
      // Bourses vides: le duo retourne travailler, une fois par étape, avant de renoncer.
      const missing = reasons.map(missingMoney).find((cents) => cents !== null) ?? null;
      if (missing !== null && this.fillPurse !== null && !worked.has(step.id)) {
        worked.add(step.id);
        this.fillPurse(missing);
        continue;
      }
      const tries = (failures.get(step.id) ?? 0) + 1;
      failures.set(step.id, tries);
      if (tries === 1) continue;
      this.force(
        quest,
        step,
        reasons.find((x) => x.startsWith(`${step.id}:`)) ?? reasons.join(' | '),
      );
    }
    r.block(`${quest}.boucle`, 'la suite tourne en rond');
    return false;
  }
}

/** Le prix d'achat affiché de cet objet dans ce commerce (ligne par objet), `null` s'il n'en veut pas. */
function buyPrice(shop: { buys: readonly object[] }, item: string): number | null {
  for (const line of shop.buys as readonly { item?: string; price?: number }[])
    if (line.item === item) return line.price ?? 0;
  return null;
}

/** Les effets qui mettent quelque chose dans les mains d'un joueur. */
const GIFTS: ReadonlySet<string> = new Set([
  'give_item',
  'give_bag',
  'give_recipe',
  'give_plan',
  'give_piece',
]);

/** Cases libérées quand un don n'a pas tenu dans les poches (un panier de trois légumes). */
const GIFT_ROOM = 3;

/** Ce que le duo vend quand les bourses sont vides, et combien il en réunit. */
const WOOD = 'buche';
const EARN_LOGS = 6;

/** Prix de `item` vendu en conversation: ce que prend le nœud qui le donne (centimes). */
function talkPrice(dialogue: DialogueDef, item: string): number {
  for (const node of Object.values(dialogue.nodes)) {
    if (node.kind !== 'effects') continue;
    if (!node.effects.some((e) => e.type === 'give_item' && e.item === item)) continue;
    return node.effects.reduce((sum, e) => sum + (e.type === 'take_money' ? e.amount : 0), 0);
  }
  return 0;
}

/** Heure jusqu'à laquelle on attend un marchand de passage absent le matin (le train arrive à 10 h 04). */
const PASSING_UNTIL = 11 * 60;

/** Conversations tentées avec un commerçant sans comptoir avant de renoncer à son étal. */
const SHOP_TALKS = 15;

/** Les centimes qui manquent au duo, lus dans la raison d'un échec (devis ou achat): `null` sinon. */
function missingMoney(reason: string): number | null {
  const quote = /devis de la pièce \S+ est de (\d+) c, le duo a (\d+) c/.exec(reason);
  if (quote !== null) return Number(quote[1]) - Number(quote[2]);
  const buy = /vend \S+ à (\d+) c: il en faut (\d+), le duo a (\d+) c/.exec(reason);
  if (buy !== null) return Number(buy[1]) * Number(buy[2]) - Number(buy[3]);
  return null;
}
