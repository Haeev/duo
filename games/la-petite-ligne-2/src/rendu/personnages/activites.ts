/**
 * Briques d'activité du rendu: ce que fait un joueur en ce moment (pêcher, cuisiner, scier, jouer,
 * pomper la draisine), lu dans ce que les deux machines reçoivent pareil, puis le geste déclaré
 * pour cette activité (`donnees/commun/gestes/`, schéma `schemas/geste.ts`): son clip et son outil.
 *
 * Sources, toutes partagées: l'état (geste d'une brique, ligne de pêche, place à bord et balancier
 * affiché) et les événements de la simulation, que l'hôte émet et que l'invité reçoit (préparation,
 * coups d'un ouvrage, air joué: ces systèmes gardent leur cours hors de l'état). Aucune activité
 * n'est nommée dans le moteur des personnages: il demande « que fait-il ? », puis « quel geste ? ».
 * Logique pure, sans Three.js, testée dans Node (`tests/rendu/gestes-activites.test.ts`).
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ActivityId, GestureDef } from '../../donnees/schemas/geste';
import type { ReadonlyWorld } from '../../etat/monde';
import { heldInstrument } from '../../simulation/musique/lecture';
import { SIM_DT } from '../../simulation/noyau/constantes';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { findProp } from '../../simulation/noyau/obstacles';
import { heldRod } from '../../simulation/peche/lecture';
import { CHARACTER_SETTINGS, type CharacterSettings } from './reglages';

/** Ce que fait un joueur: la brique d'activité, ses paramètres, et l'instant imposé du clip. */
export interface Activity {
  activity: ActivityId;
  readonly params: Map<string, string>;
  /** Part de la durée du clip où le poser (0 à 1), `null`: le clip tourne seul. */
  at: number | null;
}

/** Place à bord telle qu'affichée (`lieu/vehicules.ts`): la conduite et la bascule du balancier. */
export interface RideView {
  readonly vehicle?: string;
  /** Brique de conduite du véhicule (`pump`), absente ou `null` sans conduite. */
  readonly drive?: string | null;
  /** Bascule affichée du balancier vue de cette place: 1 poignée en bas de son côté, -1 en haut. */
  readonly lever?: number;
}

interface Running {
  target: string;
  station: string;
  /** Recette et part (cuisine): l'étape en cours se lit dans ses étapes. */
  recipe: string;
  part: 0 | 1;
  step: number;
  since: number;
  last: number;
}

const PLAYERS = [0, 1] as const;

function running(): Running {
  return { target: '', station: '', recipe: '', part: 0, step: 0, since: -1, last: -1 };
}

/** Le poste d'un meuble du lieu courant (champ `station` de ses briques), `''` sans poste. */
function stationOf(content: Content, world: ReadonlyWorld, id: string): string {
  const placeContent = content.places[world.common.place];
  const place = world.places[world.common.place];
  const prop =
    placeContent === undefined || place === undefined ? null : findProp(placeContent, place, id);
  const def = prop === null ? undefined : content.props[prop.type];
  for (const brick of def?.bricks ?? []) if ('station' in brick) return brick.station;
  return '';
}

/**
 * Suit les activités des deux joueurs. `observe` reçoit chaque événement (au pas `tick` de l'état
 * affiché), `of` dit ce que fait un joueur à ce pas. Les objets rendus sont réutilisés: aucune
 * allocation par image.
 */
export class ActivityWatch {
  private readonly cook: [Running, Running] = [running(), running()];
  private readonly craft: [Running, Running] = [running(), running()];
  private readonly music: [Running, Running] = [running(), running()];
  private readonly out: [Activity, Activity] = [
    { activity: 'gesture', params: new Map<string, string>(), at: null },
    { activity: 'gesture', params: new Map<string, string>(), at: null },
  ];
  /** Type du meuble visé par un geste de brique, par identifiant (la carte ne change pas en partie). */
  private readonly propTypes = new Map<string, string>();

  constructor(private readonly settings: CharacterSettings = CHARACTER_SETTINGS) {}

  observe(content: Content, world: ReadonlyWorld, event: GameEvent): void {
    const tick = world.tick;
    if (event.type === 'cook_started') {
      const c = this.cook[event.player];
      c.target = event.target;
      c.station = stationOf(content, world, event.target);
      c.recipe = event.recipe;
      c.part = event.part;
      c.step = 0;
      c.since = tick;
    } else if (event.type === 'cook_step_done') {
      if (this.cook[event.player].since >= 0) this.cook[event.player].step = event.step + 1;
    } else if (
      event.type === 'cook_part_done' ||
      event.type === 'cook_cancelled' ||
      event.type === 'dish_cooked'
    ) {
      this.cook[event.player].since = -1;
    } else if (event.type === 'craft_started' || event.type === 'craft_hit') {
      const c = this.craft[event.player];
      if (c.since < 0 || c.target !== event.target) {
        c.target = event.target;
        c.station = stationOf(content, world, event.target);
        c.since = tick;
      }
      if (event.type === 'craft_hit') c.last = tick;
    } else if (event.type === 'crafted' || event.type === 'craft_cancelled') {
      // L'ouvrage est fini ou abandonné: celui qui y frappait avec l'autre s'arrête aussi.
      for (const p of PLAYERS) if (this.craft[p].target === event.target) this.craft[p].since = -1;
    } else if (event.type === 'music_started') {
      for (const p of PLAYERS) {
        const m = this.music[p];
        m.since = event.voices[p] === null ? -1 : tick;
        m.target = event.target;
      }
    } else if (event.type === 'music_finished') {
      for (const p of PLAYERS) if (this.music[p].target === event.target) this.music[p].since = -1;
    } else if (event.type === 'music_closed') this.music[event.player].since = -1;
  }

  /** Oublie tout (changement de lieu, reprise): les activités repartent de l'état. */
  reset(): void {
    this.propTypes.clear();
    for (const p of PLAYERS) {
      this.cook[p].since = -1;
      this.craft[p].since = -1;
      this.music[p].since = -1;
    }
  }

  /**
   * Ce que fait ce joueur, par ordre de priorité: le geste d'une brique, à bord d'un véhicule, la
   * pêche, la cuisine, un ouvrage, la musique. `null`: rien qui demande un geste.
   */
  of(
    content: Content,
    world: ReadonlyWorld,
    player: PlayerIndex,
    ride: RideView | null,
  ): Activity | null {
    const out = this.out[player];
    const params = out.params;
    params.clear();
    out.at = null;
    const state = world.players[player];
    const tick = world.tick;
    const limit = this.settings.activities.maxSeconds / SIM_DT;
    if (state.gesture !== null) {
      out.activity = 'gesture';
      params.set('clip', state.gesture.clip);
      const target = state.gesture.target;
      if (target !== null) {
        let type = this.propTypes.get(target);
        if (type === undefined) {
          const placeContent = content.places[world.common.place];
          const place = world.places[world.common.place];
          const prop =
            placeContent === undefined || place === undefined
              ? null
              : findProp(placeContent, place, target);
          type = prop?.type ?? '';
          if (type !== '') this.propTypes.set(target, type);
        }
        if (type !== '') params.set('prop', type);
      }
      return out;
    }
    if (ride !== null) {
      out.activity = 'ride';
      if (ride.vehicle !== undefined) params.set('vehicle', ride.vehicle);
      if (ride.drive !== undefined && ride.drive !== null) params.set('drive', ride.drive);
      // Le clip va de la poignée en haut (0) à la poignée en bas (mi-durée).
      out.at = Math.min(1, Math.max(0, (1 + (ride.lever ?? 0)) / 2)) / 2;
      return out;
    }
    const lines = world.places[world.common.place]?.fishing?.lines;
    if (lines !== undefined) {
      const mine = lines[player];
      const other = lines[player === 0 ? 1 : 0];
      const rod = heldRod(content, world, player);
      if (rod !== null) params.set('item', rod.stack.item);
      if (other?.pair?.netter === player) {
        out.activity = 'fish';
        params.set('phase', 'net');
        return out;
      }
      if (mine !== null) {
        out.activity = 'fish';
        params.set(
          'phase',
          mine.hooked
            ? 'fight'
            : (tick - mine.tick) * SIM_DT < this.settings.activities.castSeconds
              ? 'cast'
              : 'wait',
        );
        return out;
      }
      params.delete('item');
    }
    const cook = this.cook[player];
    if (cook.since >= 0 && tick - cook.since < limit) {
      out.activity = 'cook';
      if (cook.station !== '') params.set('station', cook.station);
      const recipe = content.recipes[cook.recipe];
      const steps = cook.part === 0 ? recipe?.steps : recipe?.second?.steps;
      const step = steps?.[Math.min(cook.step, steps.length - 1)];
      if (step !== undefined) params.set('step', step.kind);
      return out;
    }
    const craft = this.craft[player];
    if (
      craft.since >= 0 &&
      craft.last >= 0 &&
      (tick - craft.last) * SIM_DT < this.settings.activities.craftSeconds
    ) {
      out.activity = 'craft';
      if (craft.station !== '') params.set('station', craft.station);
      return out;
    }
    const music = this.music[player];
    if (music.since >= 0 && tick - music.since < limit) {
      out.activity = 'perform';
      const instrument = heldInstrument(content, world, player);
      if (instrument !== null) params.set('item', instrument.item);
      return out;
    }
    return null;
  }
}

/**
 * Les gestes déclarés, rangés par activité: le plus précis (le plus de paramètres égalés) passe
 * devant; à précision égale, l'ordre des identifiants.
 */
export class GestureIndex {
  private readonly byActivity = new Map<ActivityId, GestureDef[]>();
  private readonly byClip = new Map<string, GestureDef[]>();

  constructor(gestures: Readonly<Record<string, GestureDef>>) {
    const all = Object.values(gestures).sort(
      (a, b) =>
        Object.keys(b.match).length - Object.keys(a.match).length || a.id.localeCompare(b.id),
    );
    for (const gesture of all) {
      const list = this.byActivity.get(gesture.activity) ?? [];
      list.push(gesture);
      this.byActivity.set(gesture.activity, list);
      const same = this.byClip.get(gesture.clip) ?? [];
      same.push(gesture);
      this.byClip.set(gesture.clip, same);
    }
  }

  /** Le geste de cette activité, `null` si aucun ne lui correspond. */
  find(activity: Activity): GestureDef | null {
    for (const gesture of this.byActivity.get(activity.activity) ?? []) {
      let ok = true;
      for (const key in gesture.match)
        if (activity.params.get(key) !== gesture.match[key]) {
          ok = false;
          break;
        }
      if (ok) return gesture;
    }
    return null;
  }

  /**
   * Un geste qui joue ce clip et montre un outil, pour un clip imposé sans activité (témoin de
   * l'Atelier): celui de l'objet en main s'il le précise, sinon le premier.
   */
  byClipWithTool(clip: string, inHand: string | null): GestureDef | null {
    let first: GestureDef | null = null;
    for (const gesture of this.byClip.get(clip) ?? []) {
      if (gesture.tool === null) continue;
      if (inHand !== null && gesture.match.item === inHand) return gesture;
      first ??= gesture;
    }
    return first;
  }
}
