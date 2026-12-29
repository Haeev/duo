/**
 * « Déjà raconté » (cahier 4.10, CA-32): les conversations et les scènes d'une suite, à relire au
 * carnet depuis l'onglet Quêtes. À gauche la liste des récits de la suite choisie, à droite le
 * texte. Celui qui n'a pas entendu une conversation la retrouve ici; rien ne s'impose à lui.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import type { Intent } from '../../simulation/noyau/entrees';
import { stepText } from '../../simulation/quetes/lecture';
import {
  invitesToRead,
  missedBy,
  readBy,
  toldDay,
  toldLines,
  toldStories,
  type ToldLine,
  type ToldStory,
} from '../../simulation/quetes/recits';
import { el, icon } from '../dom';
import { UI_TUNING } from '../reglages';
import { noticeTime } from '../temps-avis';
import { fill, TEXTS } from '../textes';
import { DIRECTION_KEYS, type TabDeps, type TabHint, type TabPages } from './onglet';
import './recits.css';

const T = TEXTS.told;

export interface StoryCounts {
  /** Récits que cette suite a déjà. */
  readonly all: number;
  /** Ceux que ce joueur n'a ni entendus ni relus. */
  readonly missed: number;
  /** Parmi eux, ceux des derniers jours de jeu (`UI_TUNING.storyFreshDays`). */
  readonly recent: number;
}

export interface StoryReader {
  /** La page de relecture est ouverte (elle remplace alors les deux pages de l'onglet). */
  isOpen(): boolean;
  counts(world: ReadonlyWorld, local: PlayerIndex, quest: string): StoryCounts;
  /**
   * La suite du dernier récit annoncé il y a peu par un avis et pas encore relu, `null`: aucune. Une
   * seule fois par annonce: la relecture ne s'impose pas, le carnet revient ensuite à la suite suivie.
   */
  takeAnnounced(world: ReadonlyWorld, local: PlayerIndex): string | null;
  open(world: ReadonlyWorld, local: PlayerIndex, quest: string): void;
  close(): void;
  render(world: ReadonlyWorld, local: PlayerIndex, title: string): TabPages;
  signature(world: ReadonlyWorld): string;
  /** Vrai si la touche a servi; A et E restent au carnet. */
  key(code: string, world: ReadonlyWorld): boolean;
  hints(): readonly TabHint[];
}

/** Le dernier récit qu'un avis « À lire au carnet » a annoncé, par suite: D l'ouvre d'abord. */
const announced = new Map<string, string>();
/**
 * Annonces qui n'ont pas encore ouvert le carnet, dans l'ordre. `at`: heure (`noticeTime`) où leur
 * ligne a fini de se lire, `null`: elle est encore à l'écran, ou doit y revenir.
 */
let pending: { readonly quest: string; readonly key: string; readonly at: number | null }[] = [];
const keyOf = (s: ToldStory): string => `${s.place}/${s.kind}/${s.id}`;

/** La ligne qui annonce ce récit paraît, ou revient: la touche du carnet y mène, sans délai. */
export function announceStory(story: ToldStory): void {
  const key = keyOf(story);
  announced.set(story.quest, key);
  // La dernière annonce passe en fin de liste: c'est sa suite que l'onglet Quêtes ouvre.
  pending = [...pending.filter((p) => p.key !== key), { quest: story.quest, key, at: null }];
}

/** Leur ligne est lue: la touche y mène encore `storyOpenMs`, quoi que fasse le joueur entre-temps. */
export function startStoryDelay(stories: readonly ToldStory[]): void {
  const keys = new Set(stories.map(keyOf));
  pending = pending.map((p) =>
    p.at === null && keys.has(p.key) ? { ...p, at: noticeTime.ms } : p,
  );
}

/** Une partie commence: les annonces de la précédente ne la concernent pas. */
export function forgetAnnounced(): void {
  pending = [];
}

/** Cette annonce n'a pas encore ouvert le carnet (qu'elle ait vieilli ou non). */
export function stillAnnounced(story: ToldStory): boolean {
  return pending.some((p) => p.key === keyOf(story));
}

export function createStoryReader(
  deps: TabDeps,
  content: Content,
  send: (intent: Intent) => void,
  now: () => number = () => performance.now(),
): StoryReader {
  let quest: string | null = null;
  let index = 0;
  /**
   * Récits relus ici, en attendant que l'état de l'hôte le dise: c'est la partie qui les retient
   * (`story_read`), le stockage du navigateur ne survit pas à la séance (Duo l'efface).
   */
  const read = new Set<string>();
  let shown: { readonly key: string; readonly at: number; readonly mark: Intent | null } | null =
    null;
  const unread = (world: ReadonlyWorld, s: ToldStory, local: PlayerIndex): boolean =>
    missedBy(s, local) && !read.has(keyOf(s)) && !readBy(world, s, local);
  /** Manqué, et l'étape invite à le lire (`readHint`): lui seul se marque et s'ouvre d'abord. */
  const inviting = (world: ReadonlyWorld, s: ToldStory, local: PlayerIndex): boolean =>
    unread(world, s, local) && invitesToRead(content, s);

  const list = (world: ReadonlyWorld): readonly ToldStory[] =>
    quest === null ? [] : toldStories(world, content, quest);

  function heardText(world: ReadonlyWorld, story: ToldStory): string {
    const [a, b] = story.heard;
    if (story.kind === 'scene') return T.scene;
    if (a && b) return T.heardBoth;
    if (!a && !b) return T.talk;
    return fill(T.heardBy, { nom: world.players[a ? 0 : 1].name });
  }

  /** Le joueur qui parlait dans une conversation: celui qui l'a entendue, sinon « l'un de vous ». */
  function playerName(world: ReadonlyWorld, local: PlayerIndex, story: ToldStory): string {
    const [a, b] = story.heard;
    if (a === b) return T.oneOfYou;
    const who = a ? 0 : 1;
    return who === local ? TEXTS.dialogue.speakerPlayer : world.players[who].name;
  }

  function lineNodes(lines: readonly ToldLine[], player: string): HTMLElement[] {
    let last: string | null = null;
    return lines.map((line) => {
      if (line.kind === 'choice') {
        last = null;
        return el('div', { class: 'recit__choix' }, [
          el('p', { class: 'recit__au-choix', text: T.eitherOr }),
          ...line.options.map((o) =>
            el('div', { class: 'recit__option' }, [
              el('p', { class: 'recit__question', text: `«\u00a0${o.text}\u00a0»` }),
              ...lineNodes(o.lines, player),
            ]),
          ),
        ]);
      }
      const name =
        line.speaker === null ? null : line.speaker === 'player' ? player : line.speaker.name;
      // Le nom ne se répète pas tant que la même personne parle.
      const shown = name !== null && name !== last;
      last = name;
      return el('div', { class: `recit__ligne${name === null ? ' recit__ligne--voix' : ''}` }, [
        shown ? el('b', { class: 'recit__nom', text: name }) : null,
        el('p', { text: line.text }),
      ]);
    });
  }

  return {
    isOpen: () => quest !== null,
    counts(world, local, id) {
      const all = toldStories(world, content, id);
      const missed = all.filter((s) => inviting(world, s, local));
      const since = world.common.day - UI_TUNING.storyFreshDays;
      const recent = missed.filter((s) => toldDay(world, content, s) > since);
      return { all: all.length, missed: missed.length, recent: recent.length };
    },
    takeAnnounced(world, local) {
      // Trop vieille, la touche redevient celle du carnet: la marque de la suite prend le relais.
      const open = pending.filter(
        (p) => p.at === null || noticeTime.ms - p.at < UI_TUNING.storyOpenMs,
      );
      // Relu dans l'état du moment: une annonce d'une partie quittée n'ouvre rien dans la suivante.
      const next = open.findLast((p) =>
        toldStories(world, content, p.quest).some(
          (s) => keyOf(s) === p.key && unread(world, s, local),
        ),
      );
      pending = pending.filter((p) => p !== next);
      return next?.quest ?? null;
    },
    open(world, local, id) {
      const all = toldStories(world, content, id);
      if (all.length === 0) return;
      quest = id;
      // D'abord ce qu'on a manqué et pas encore relu, à commencer par ce qui invite à se lire; sinon
      // le dernier récit.
      const told = all.findIndex((s) => unread(world, s, local) && announced.get(id) === keyOf(s));
      const invited = all.findIndex((s) => inviting(world, s, local));
      const missed = all.findIndex((s) => unread(world, s, local));
      index = [told, invited, missed].find((i) => i >= 0) ?? all.length - 1;
      deps.invalidate();
    },
    close() {
      quest = null;
      shown = null;
    },
    render(world, local, title) {
      const all = list(world);
      index = Math.max(0, Math.min(all.length - 1, index));
      const story = all[index];
      if (story !== undefined && shown?.key !== keyOf(story))
        shown = {
          key: keyOf(story),
          at: now(),
          mark: unread(world, story, local)
            ? { type: 'story_read', place: story.place, dialogue: story.id }
            : null,
        };
      const rows = all.map((story, i) => {
        const missed = inviting(world, story, local);
        const row = el(
          'button',
          {
            class: `recit${i === index ? ' focus' : ''}${missed ? ' recit--manque' : ''}`,
            tabindex: '-1',
            'aria-pressed': i === index ? 'true' : 'false',
          },
          [
            icon(story.kind === 'scene' ? 'album' : 'gens'),
            el('span', { class: 'recit__corps' }, [
              el('b', { class: 'recit__titre', text: story.title }),
              el('span', { class: 'recit__qui', text: heardText(world, story) }),
            ]),
          ],
        );
        row.addEventListener('click', () => {
          index = i;
          deps.invalidate();
        });
        return row;
      });
      const step =
        story === undefined || quest === null
          ? null
          : stepText(world, content, local, quest, story.step);
      return {
        left: [
          el('h2', { class: 'recits__titre', text: T.title }),
          el('p', { class: 'recits__suite', text: title }),
          el('div', { class: 'recits', role: 'list' }, rows),
        ],
        right:
          story === undefined
            ? [null]
            : [
                el('article', { class: 'recit-page', 'data-page': `${story.kind}:${story.id}` }, [
                  el('h2', { text: story.title }),
                  step === null ? null : el('p', { class: 'recit-page__etape', text: step }),
                  ...lineNodes(
                    toldLines(world, content, local, story),
                    playerName(world, local, story),
                  ),
                ]),
              ],
        full: false,
      };
    },
    signature(world) {
      // Appelée à chaque image, carnet ouvert: c'est elle qui voit le temps passer.
      if (shown !== null && now() - shown.at >= UI_TUNING.storyReadMs && !read.has(shown.key)) {
        read.add(shown.key);
        if (shown.mark !== null) send(shown.mark);
      }
      return JSON.stringify([quest, index, list(world), read.size]);
    },
    key(code, world) {
      const dir = DIRECTION_KEYS[code];
      if (dir === undefined) return false;
      if (dir === 'left') {
        quest = null;
        shown = null;
      } else if (dir !== 'right') {
        const count = list(world).length;
        index = Math.max(0, Math.min(count - 1, index + (dir === 'down' ? 1 : -1)));
      }
      deps.invalidate();
      return true;
    },
    hints: () => [
      { codes: ['KeyW', 'KeyS'], label: T.pickKeys },
      { codes: ['KeyA'], label: T.backKeys },
    ],
  };
}
