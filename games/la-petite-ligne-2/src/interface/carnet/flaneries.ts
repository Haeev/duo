/**
 * Onglet Flâneries: ce que le duo a lu, écouté et chiné dans les rues (briques de la rue,
 * `simulation/rue/`). Tout se lit dans l'état partagé et dans les fiches des meubles: une colonne
 * d'affichage qui déclare `notebook`, un musicien qui déclare `entry`, une vitrine dont on note une
 * envie paraissent ici sans une ligne de code, dans n'importe quel lieu.
 *
 * - Lu: les faits `notebook` des briques `read` retenus par le carnet commun, au nom de qui a lu.
 * - Écouté: les airs des briques `listen` que l'un ou l'autre a entendus (album, colonnes 5 et 6).
 * - Chiné: les envies notées à une vitrine (`envies.<objet>.j<n>`), les miennes et celles de l'autre.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import { recall } from '../../simulation/regles/memoire';
import { wishesOf } from '../../simulation/rue/lecture';
import { el, icon } from '../dom';
import { fill } from '../textes';
import type { Tab, TabDeps } from './onglet';
import { CARNET_TEXTS } from './textes';

const T = CARNET_TEXTS.strolls;

/** Qui l'a fait: un joueur, les deux, ou le duo (fait commun sans auteur). */
export type StrollWho = 'me' | 'other' | 'both';

export interface StrollLine {
  readonly id: string;
  readonly name: string;
  readonly who: StrollWho;
}

export interface StrollsModel {
  readonly read: readonly StrollLine[];
  readonly heard: readonly StrollLine[];
  readonly wishes: readonly StrollLine[];
}

function whoOf(mine: boolean, theirs: boolean): StrollWho {
  return mine && theirs ? 'both' : mine ? 'me' : 'other';
}

const byName = (a: StrollLine, b: StrollLine): number => a.name.localeCompare(b.name, 'fr');

/** Modèle pur de l'onglet (testé dans Node). */
export function strollsModel(
  content: Content,
  world: ReadonlyWorld,
  local: PlayerIndex,
): StrollsModel {
  const other: PlayerIndex = local === 0 ? 1 : 0;
  const read = new Map<string, StrollLine>();
  const heard = new Map<string, StrollLine>();
  const album = world.progress.album?.f;
  for (const prop of Object.values(content.props))
    for (const brick of prop.bricks) {
      if (brick.brick === 'read' && brick.notebook !== undefined && !read.has(brick.notebook)) {
        const fact = recall(world, brick.notebook);
        if (fact === null) continue;
        const who: StrollWho = fact.by === 'duo' ? 'both' : fact.by === local ? 'me' : 'other';
        read.set(brick.notebook, { id: brick.notebook, name: brick.title, who });
      } else if (brick.brick === 'listen' && !heard.has(brick.entry)) {
        const counts = album?.[brick.entry];
        const mine = counts !== undefined && counts[5 + local] !== 0;
        const theirs = counts !== undefined && counts[5 + other] !== 0;
        if (!mine && !theirs) continue;
        const name = content.book.entries[brick.entry]?.name ?? brick.entry;
        heard.set(brick.entry, { id: brick.entry, name, who: whoOf(mine, theirs) });
      }
    }
  const mineWishes = wishesOf(world, local);
  const theirWishes = wishesOf(world, other);
  const wishes = [...new Set([...mineWishes, ...theirWishes])].map((item) => ({
    id: item,
    name: content.items[item]?.name ?? item,
    who: whoOf(mineWishes.includes(item), theirWishes.includes(item)),
  }));
  return {
    read: [...read.values()].sort(byName),
    heard: [...heard.values()].sort(byName),
    wishes: wishes.sort(byName),
  };
}

export function createStrollsTab(
  _deps: TabDeps,
  content: Content,
  nameOf: (player: PlayerIndex, world: ReadonlyWorld) => string,
): Tab {
  function section(
    title: string,
    empty: string,
    lines: readonly StrollLine[],
    world: ReadonlyWorld,
    local: PlayerIndex,
  ): HTMLElement {
    const other: PlayerIndex = local === 0 ? 1 : 0;
    const whoText = (who: StrollWho): string =>
      who === 'both' ? T.both : who === 'me' ? T.me : fill(T.other, { nom: nameOf(other, world) });
    return el('section', { class: 'flaneries' }, [
      el('h2', { class: 'page__title' }, [
        title,
        ' ',
        el('span', { class: 'compteur', text: String(lines.length) }),
      ]),
      lines.length === 0
        ? el('p', { class: 'flaneries__vide', text: empty })
        : el(
            'ul',
            { class: 'flaneries__liste' },
            lines.map((line) =>
              el('li', { class: 'flaneries__ligne' }, [
                el('span', { class: 'flaneries__nom', text: line.name }),
                el('span', {
                  class: `flaneries__qui flaneries__qui--${line.who}`,
                  text: whoText(line.who),
                }),
              ]),
            ),
          ),
    ]);
  }

  return {
    render(world, local) {
      const model = strollsModel(content, world, local);
      if (model.read.length + model.heard.length + model.wishes.length === 0)
        return {
          left: [
            el('div', { class: 'vide' }, [
              icon('losange', 'ic vide__ic'),
              el('h2', { text: T.none }),
              el('p', { text: T.noneHint }),
            ]),
          ],
          right: [],
          full: false,
        };
      return {
        left: [section(T.read, T.readNone, model.read, world, local)],
        right: [
          section(T.heard, T.heardNone, model.heard, world, local),
          section(T.wishes, T.wishesNone, model.wishes, world, local),
        ],
        full: false,
      };
    },
    signature(world, local) {
      return JSON.stringify([
        strollsModel(content, world, local),
        nameOf(local === 0 ? 1 : 0, world),
      ]);
    },
    key() {
      return false;
    },
    hints() {
      return [];
    },
    closed() {
      // Rien à mémoriser: tout est dans l'état partagé.
    },
  };
}
