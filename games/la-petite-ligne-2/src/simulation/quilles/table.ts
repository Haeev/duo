/**
 * La partie telle que la voit une machine (pur, sans DOM ni Three.js): nourrie par les événements
 * de l'hôte et par les gestes du joueur local, lue par l'interface (HUD, trace, jauge) et par le
 * rendu (quilles, boule, fanion, caméra). Une seule par séance, partagée par les deux.
 *
 * La machine du lanceur fait rouler la boule dès le lâcher avec le modèle (même pli, même
 * calcul): le résultat de l'hôte arrive bien avant les quilles. Les quilles tombent selon le
 * `fallenMask` de l'hôte; en cas d'écart, l'hôte gagne.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { CafeGameDef } from '../../donnees/schemas/jeu-de-cafe';
import type { GameEvent } from '../noyau/evenements';
import { modelOf } from './index';
import { pinIndex } from './lecture';
import { createRoll, rollBall, type LaneModel, type Roll, type SkittlesThrow } from './modele';
import { SKITTLES } from './reglages';

type Started = Extract<GameEvent, { type: 'skittles_started' }>;
type Rolled = Extract<GameEvent, { type: 'skittles_rolled' }>;
type Ended = Extract<GameEvent, { type: 'skittles_ended' }>;

export type SkittlesRole = 'thrower' | 'watcher' | 'solo';

/** Une boule à l'écran: le roulement calculé ici, les quilles tombées selon l'hôte. */
export interface BallShow {
  readonly ball: number;
  readonly roll: Roll;
  /** Secondes depuis le lâcher. */
  t: number;
  /** Quilles tombées selon l'hôte (`null` tant que son résultat n'est pas là). */
  hostMask: number | null;
  rolled: Rolled | null;
}

export interface SkittlesTable {
  onEvent(event: GameEvent): void;
  /** Une image: avance la boule à l'écran (`dt` nul en pause). */
  frame(dt: number): void;
  /** Le joueur local lâche la boule: elle roule tout de suite chez lui. */
  localThrow(t: SkittlesThrow): void;
  /** Le joueur local vise (le lanceur): la flèche suit sans attendre l'hôte. */
  setLocalAim(aimTenths: number, spin: number): void;
  /** Force de la jauge pendant qu'on la tient (0 à 1), `null`: relâchée. */
  setGauge(force: number | null): void;
  /** Le joueur local annonce une quille (le fanion se pose chez lui tout de suite). */
  setLocalAnnounce(pin: string | null): void;

  readonly game: CafeGameDef | null;
  readonly model: LaneModel | null;
  readonly started: Started | null;
  /** Partie en cours sur cette machine (de `skittles_started` à `skittles_ended`). */
  active(): boolean;
  /** Rôle du joueur local, `null`: pas dans la partie. */
  roleOf(local: PlayerIndex | null): SkittlesRole | null;
  thrower(): PlayerIndex | null;
  ball(): number;
  total(): number;
  aim(): { aimTenths: number; spin: number };
  gauge(): number | null;
  announced(): number;
  show(): BallShow | null;
  /** La boule à l'écran a fini de rouler et les quilles sont relevées: on peut relancer. */
  ready(): boolean;
  lastRolled(): Rolled | null;
  /** Fin de la dernière partie, tant que sa carte est ouverte (`dismissEnd` la ferme). */
  ended(): Ended | null;
  dismissEnd(): void;
  /** La caméra de la partie tient: partie en cours ou carte de fin ouverte, pour ce joueur. */
  holdsCamera(local: PlayerIndex | null): boolean;
  invited(): { by: PlayerIndex; game: string; left: number } | null;
  /** Une réplique à montrer (habitant, texte) et son âge (s). */
  line(): { speaker: string; text: string; age: number } | null;
  present(player: PlayerIndex): boolean;
  /** Le joueur dont la première boule attend l'écran, `null`: personne. */
  waiting(): PlayerIndex | null;
}

/** Durée d'une boule à l'écran: roulement, chute, relevoir (s). */
export function showSeconds(model: LaneModel, roll: Roll): number {
  return roll.steps * model.dt + SKITTLES.settleSeconds + SKITTLES.resetSeconds;
}

export function createSkittlesTable(
  content: Content,
  localIndex: () => PlayerIndex | null,
): SkittlesTable {
  let game: CafeGameDef | null = null;
  let model: LaneModel | null = null;
  let started: Started | null = null;
  let ballNo = 0;
  let total = 0;
  let aim = { aimTenths: 0, spin: 0 };
  let gauge: number | null = null;
  let announced = -1;
  /** Annonces de ce joueur que l'hôte n'a pas encore redites. */
  let echoes = 0;
  let show: BallShow | null = null;
  let last: Rolled | null = null;
  let ended: Ended | null = null;
  let invite: { by: PlayerIndex; game: string; left: number } | null = null;
  let line: { speaker: string; text: string; age: number } | null = null;
  const present: [boolean, boolean] = [false, false];
  const awaited: [boolean, boolean] = [false, false];
  // Deux tampons: celui qui roule et celui de la suivante (aucune allocation par boule).
  let buffers: [Roll, Roll] | null = null;
  let flip = 0;

  function findGame(id: string): CafeGameDef | null {
    for (const place of Object.values(content.places)) {
      const found = place.games[id];
      if (found !== undefined) return found;
    }
    return null;
  }

  function linesOf(id: string): readonly { speaker: string; text: string }[] {
    for (const place of Object.values(content.places)) {
      const g = place.games[id];
      if (g !== undefined) return place.gameLines[g.lines]?.lines ?? [];
    }
    return [];
  }

  function throwerOf(n: number): PlayerIndex | null {
    if (started === null) return null;
    const [first, second] = started.players;
    if (second === null) return first;
    if (!present[first]) return second;
    if (!present[second]) return first;
    return n % 2 === 0 ? first : second;
  }

  function startShow(t: SkittlesThrow, n: number): BallShow | null {
    if (model === null || started === null || buffers === null) return null;
    flip = 1 - flip;
    const roll = buffers[flip] ?? createRoll(model);
    rollBall(
      model,
      t,
      started.slope,
      started.help && game !== null ? game.help.slopeFactor : 1,
      roll,
    );
    return { ball: n, roll, t: 0, hostMask: null, rolled: null };
  }

  const table: SkittlesTable = {
    get game() {
      return game;
    },
    get model() {
      return model;
    },
    get started() {
      return started;
    },
    onEvent(event) {
      if (event.type === 'skittles_invited') {
        if (event.by !== localIndex())
          invite = { by: event.by, game: event.game, left: event.seconds };
      } else if (event.type === 'refused') {
        // Invitation tombée avant la partie (inviteur parti, bourses vides).
        const over = event.reason === 'gone' || event.reason === 'not-enough-money';
        if (invite !== null && event.player === localIndex() && over) {
          const start = findGame(invite.game)?.place.start ?? null;
          if (event.target === null || event.target === start) invite = null;
        }
      } else if (event.type === 'skittles_started') {
        invite = null;
        game = findGame(event.game);
        model = game === null ? null : modelOf(game);
        buffers = model === null ? null : [createRoll(model), createRoll(model)];
        started = event;
        awaited.fill(false);
        ballNo = 0;
        total = 0;
        aim = { aimTenths: 0, spin: 0 };
        gauge = null;
        announced = -1;
        echoes = 0;
        show = null;
        last = null;
        ended = null;
        present[0] = event.players.includes(0);
        present[1] = event.players.includes(1);
      } else if (event.type === 'skittles_aimed') {
        if (event.player !== localIndex()) {
          aim = { aimTenths: event.aimTenths, spin: event.spin };
          gauge = event.gauge === null ? null : event.gauge / 1000;
        }
      } else if (event.type === 'skittles_announced') {
        // L'écho de ses propres choix: seul celui du dernier compte, les autres sont déjà dépassés.
        if (event.player === localIndex() && echoes > 0) {
          echoes -= 1;
          if (echoes > 0) return;
        }
        if (game !== null) announced = pinIndex(game, event.pin);
      } else if (event.type === 'skittles_rolled') {
        if (started === null) return;
        echoes = 0;
        last = event;
        total = event.total;
        ballNo = event.ball + 1;
        announced = -1;
        if (show?.ball !== event.ball)
          show = startShow(
            { aimTenths: event.aimTenths, spin: event.spin, forceMilli: event.forceMilli },
            event.ball,
          );
        if (show !== null) {
          show.hostMask = event.fallenMask;
          show.rolled = event;
        }
        aim = { aimTenths: 0, spin: 0 };
        gauge = null;
      } else if (event.type === 'skittles_waiting') awaited[event.player] = event.on;
      else if (event.type === 'skittles_left') {
        // Le lanceur sorti, celui qui guettait garde l'annonce qu'il a faite; la sienne part avec lui.
        if (throwerOf(ballNo) !== event.player) announced = -1;
        present[event.player] = false;
        // Sorti, on n'attend plus son écran: l'autre doit pouvoir lancer.
        awaited[event.player] = false;
      } else if (event.type === 'skittles_ended') {
        invite = null;
        ended = event;
        started = null;
        // Boule lâchée au moment où l'autre quittait: l'hôte ne la jouera pas, elle revient sur la ligne.
        if (show?.hostMask === null) show = null;
        awaited.fill(false);
        present[0] = false;
        present[1] = false;
        gauge = null;
      } else if (event.type === 'skittles_line') {
        const text = linesOf(event.game)[event.line]?.text;
        if (text !== undefined) line = { speaker: event.speaker, text, age: 0 };
      } else if (event.type === 'session_paused') {
        // Espace tenu est relâché à la pause: la jauge retombe sans lancer.
        gauge = null;
      }
    },
    frame(dt) {
      if (invite !== null) {
        invite.left -= dt;
        if (invite.left <= 0) invite = null;
      }
      if (line !== null) line.age += dt;
      if (show !== null && model !== null) {
        show.t += dt;
        if (
          show.t > showSeconds(model, show.roll) + 0.2 &&
          show.hostMask !== null &&
          started === null
        )
          show = null;
      }
    },
    localThrow(t) {
      if (started === null) return;
      show = startShow(t, ballNo);
      gauge = null;
    },
    setLocalAim(aimTenths, spin) {
      aim = { aimTenths, spin };
    },
    setGauge(force) {
      gauge = force;
    },
    setLocalAnnounce(pin) {
      if (game !== null) announced = pinIndex(game, pin);
      echoes += 1;
    },
    active() {
      return started !== null;
    },
    roleOf(local) {
      if (started === null || local === null || !present[local]) return null;
      const thrower = throwerOf(ballNo);
      const pair = started.players[1] !== null && present[0] && present[1];
      if (!pair) return 'solo';
      return thrower === local ? 'thrower' : 'watcher';
    },
    thrower() {
      return throwerOf(ballNo);
    },
    ball() {
      return ballNo;
    },
    total() {
      return total;
    },
    aim() {
      return aim;
    },
    gauge() {
      return gauge;
    },
    announced() {
      return announced;
    },
    show() {
      return show;
    },
    ready() {
      if (show === null || model === null) return true;
      return show.t >= showSeconds(model, show.roll) && show.hostMask !== null;
    },
    lastRolled() {
      return last;
    },
    ended() {
      return ended;
    },
    dismissEnd() {
      ended = null;
    },
    holdsCamera(local) {
      if (local === null) return false;
      if (started !== null) return present[local];
      return ended?.players.includes(local) === true;
    },
    invited() {
      return invite;
    },
    line() {
      return line;
    },
    present(player) {
      return present[player];
    },
    waiting() {
      const index = awaited.indexOf(true);
      return index === 0 || index === 1 ? index : null;
    },
  };
  return table;
}
