/**
 * Carnet (interface.md, 5.3): onglet Sac (barre et sac, déplacer, poser, donner, manger; coffre
 * commun), les autres onglets présents et marqués « à venir ». Rangement d'un meuble: deux grilles
 * côte à côte, ouvert par l'événement `store_opened`.
 */
import type { GameAction } from '../actions';
import type { Content } from '../donnees/charger';
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { ReadonlyWorld } from '../etat/monde';
import type { GameEvent } from '../simulation/noyau/evenements';
import type { Intent } from '../simulation/noyau/entrees';
import { el, icon, onPointerHover } from './dom';
import { equipModel, equippedText } from './equiper';
import { stowedText, stowModel } from './ranger-maison';
import { eatRefusal, keptMeal } from '../simulation/besoins/manger';
import { stowedWasher } from '../simulation/logement/etat';
import {
  chestModel,
  gridMove,
  NEEDS,
  seasonDate,
  slotAt,
  slotCount,
  slotModel,
  type SlotModel,
  type SlotRefModel,
} from './modeles';
import { createCarnetTabs, type CarnetTabsOptions, type TabId } from './carnet/index';
import { CLOSE_KEYS, swallowedAtOpening } from './carnet/onglet';
import { factsRevision } from './carnet/revision-faits';
import { hasBoard } from './carnet/enquete';
import { MUSIC_TEXTS } from './musique/textes';
import { itemThumb } from './pictos';
import { UI_TUNING } from './reglages';
import { createKeyReader, type KeysOf } from './touches';
import { fill, refusalText, TEXTS } from './textes';
import { createScreenVoice, spokenKeys, spokenLines, type SpokenLine } from './voix-ecran';

const TABS = [
  ['bag', 'sac'],
  ['quests', 'plume'],
  ['villagers', 'gens'],
  ['collections', 'album'],
  ['strolls', 'losange'],
  ['board', 'info'],
  ['map', 'carte'],
  ['outfits', 'tenue'],
  ['settings', 'rouage'],
] as const;
const NEED_ICONS = { hunger: 'bol', sleep: 'lune', hygiene: 'goutte' } as const;

type Mode =
  | { readonly kind: 'closed' }
  | { readonly kind: 'notebook' }
  | { readonly kind: 'store'; readonly target: string };

/** Ce que le jeu branche aux onglets autres que le Sac (sources de lecture, réglages, éditeur). */
export type NotebookExtras = Pick<
  CarnetTabsOptions,
  'sources' | 'sourcesExtras' | 'settings' | 'openEditor' | 'follow' | 'listen'
>;

export interface Notebook {
  isOpen(): boolean;
  /** Ce qui est ouvert: le carnet ou un rangement (leurs sons diffèrent), `closed`: rien. */
  opened(): Mode['kind'];
  /**
   * Ouvre le carnet; `tab` choisit l'onglet (identifiant), sinon l'onglet Quêtes si un avis vient de
   * dire « À lire au carnet », sinon le dernier ouvert.
   */
  open(now: number, tab?: string): void;
  /** Réglages de la machine et suite suivie, tenus par les onglets. */
  readonly tabs: Pick<ReturnType<typeof createCarnetTabs>, 'follow' | 'settings'>;
  openStore(target: string, now: number): void;
  /**
   * Événements de la partie: le carnet ouvert sur le Sac y lit la réponse à ses boutons (sac
   * équipé, refus). Renvoie `true` s'il l'a affichée lui-même (le HUD n'a alors rien à dire).
   */
  onEvent(event: GameEvent, local: PlayerIndex): boolean;
  close(): void;
  frame(world: ReadonlyWorld, local: PlayerIndex): void;
  key(code: string, shift: boolean, now: number): boolean;
  dispose(): void;
}

export function createNotebook(
  root: HTMLElement,
  content: Content,
  emit: (intent: Intent) => void,
  keyLabel: (code: string) => string,
  openGuardMs: number,
  extras: NotebookExtras = {},
  keysOf?: KeysOf,
): Notebook {
  const pad = createKeyReader(keysOf, keyLabel);
  /** Première touche d'une action, pour les pieds de page (libellé selon la disposition réelle). */
  const first = (action: GameAction): string => pad.keysOf(action)[0] ?? '';
  const closeKeys = [...CLOSE_KEYS, ...pad.keysOf('notebook'), ...pad.keysOf('back')];
  const directionOf = (code: string): 'left' | 'right' | 'up' | 'down' | undefined =>
    code === 'ArrowLeft' || pad.is('left', code)
      ? 'left'
      : code === 'ArrowRight' || pad.is('right', code)
        ? 'right'
        : code === 'ArrowUp' || pad.is('up', code)
          ? 'up'
          : code === 'ArrowDown' || pad.is('down', code)
            ? 'down'
            : undefined;
  const layer = el('div', { class: 'carnet-layer' });
  layer.hidden = true;
  const voice = createScreenVoice('carnet-dit');
  root.append(layer, voice.node);

  let mode: Mode = { kind: 'closed' };
  let tab = 0;
  /** L'onglet d'avant le détour par une annonce « À lire »: le carnet y revient ensuite. */
  let tabBefore: number | null = null;
  /** Case au focus: dans ses affaires (indice linéaire, barre puis sac) ou dans le meuble. */
  let side: 'mine' | 'store' = 'mine';
  let focus = 0;
  let held: SlotRefModel | null = null;
  let openedAt = 0;
  /** Une touche a déjà été reçue depuis l'ouverture: un C qui suit n'est plus un double appui. */
  let keyedSinceOpen = false;
  /** L'ouverture (le carnet qui monte) ne se joue qu'une fois, pas à chaque redessin. */
  let entering = false;
  let drawn = '';
  /** Réponse à la dernière demande « Équiper »; s'efface dès qu'on change de case. */
  let equipNote: { readonly ok: boolean; readonly text: string } | null = null;
  /** La case (et l'onglet) dont parle cette réponse: ailleurs, elle cacherait la raison d'une autre. */
  let noteAt = '';
  const aimed = (): string => `${mode.kind}|${String(tab)}|${side}|${String(focus)}`;
  /** La dernière demande: sa case, et l'objet qu'elle portait. */
  let asked = { at: '', name: '' };
  const askedName = (intent: Intent): string => {
    // Le coffre commun ne porte sur aucune case.
    if (last === null || intent.type === 'chest_deposit' || intent.type === 'chest_withdraw')
      return '';
    // Un déplacement parle de ce qu'on tenait, pas de la case d'arrivée.
    if (intent.type === 'move_stack') {
      const { toolbar, bag } = last.world.players[last.local];
      const { area, index } = intent.from;
      const stack = area === 'toolbar' ? toolbar[index] : bag?.slots[index];
      return slotModel(content, stack ?? null)?.name ?? '';
    }
    if (mode.kind === 'store' && side === 'store')
      return storeSlots(last.world, mode.target)[focus]?.name ?? '';
    return focusedModel(last.world, last.local)?.model.name ?? '';
  };
  /** Une nouvelle demande: la réponse à la précédente s'en va. */
  function send(intent: Intent): void {
    equipNote = null;
    asked = { at: aimed(), name: askedName(intent) };
    emit(intent);
  }
  /** Défilement des zones, gardé d'un dessin à l'autre pour la même page. */
  let scrolls: {
    readonly key: string;
    readonly tops: readonly { readonly top: number; readonly page: string }[];
  } | null = null;
  let shownKey = '';
  let last: { world: ReadonlyWorld; local: PlayerIndex } | null = null;

  const tabs = createCarnetTabs({
    ...extras,
    content,
    send,
    keyLabel,
    invalidate: () => {
      redraw();
    },
    goto(target) {
      const at = TABS.findIndex(([id]) => id === target);
      if (at >= 0) tab = at;
      redraw();
    },
  });
  /** L'onglet Enquête n'existe qu'une fois un dossier d'archives entamé. */
  const hiddenTab = (at: number, world: ReadonlyWorld): boolean =>
    TABS[at]?.[0] === 'board' && !hasBoard(content, world);
  const tabId = (): TabId | null => {
    const id = TABS[tab]?.[0];
    return id === undefined || id === 'bag' ? null : id;
  };

  const keys = (codes: readonly string[], label: string): HTMLElement =>
    el('span', {}, [
      ...codes.map((c) => el('span', { class: 'key', text: keyLabel(c) })),
      ` ${label}`,
    ]);

  function storeSlots(world: ReadonlyWorld, target: string): readonly (SlotModel | null)[] {
    const slots = world.places[world.common.place]?.objects[target]?.store ?? [];
    return slots.map((s) => slotModel(content, s));
  }

  function tile(
    model: SlotModel | null,
    focused: boolean,
    isHeld: boolean,
    onClick: () => void,
    onHover: () => void,
  ): HTMLButtonElement {
    const label =
      model === null
        ? TEXTS.toolbar.empty
        : fill(TEXTS.notebook.slotLabel, { objet: model.name, n: model.count, max: model.limit }) +
          (model.full ? TEXTS.notebook.slotFull : '');
    const node = el('button', {
      class: `tile${model === null ? ' tile--empty' : ''}${focused ? ' focus' : ''}${isHeld ? ' tile--held' : ''}`,
      'aria-label': label,
      tabindex: '-1',
    });
    if (model !== null) {
      node.insertAdjacentHTML('beforeend', itemThumb(model.item, model.name));
      if (model.limit > 1)
        node.append(
          el('span', {
            class: `tile__badge pastille${model.full ? ' pastille--full' : ''}`,
            text: `${model.count}/${model.limit}`,
          }),
        );
      if (model.wear !== null) {
        const arc = el('span', { class: `wear${model.wear < 0.25 ? ' wear--low' : ''}` }, [
          el('i'),
        ]);
        const bar = arc.firstElementChild;
        if (bar instanceof HTMLElement) bar.style.width = `${Math.round(model.wear * 100)}%`;
        node.append(arc);
      }
      if (model.tune !== null && model.tune !== 'just')
        node.append(
          el('span', {
            class: `tile__tune tile__tune--${model.tune}`,
            text: MUSIC_TEXTS.tune[model.tune],
          }),
        );
      node.append(el('span', { class: 'nametag', text: model.name }));
    }
    node.addEventListener('click', onClick);
    onPointerHover(node, onHover);
    return node;
  }

  function mineGrid(world: ReadonlyWorld, local: PlayerIndex, focusable: boolean): HTMLElement {
    const me = world.players[local];
    const wrap = el('div', { class: 'mine' });
    const rack = el('div', { class: 'rack', role: 'group', 'aria-label': TEXTS.toolbar.label });
    const grid = el('div', { class: 'grid', role: 'grid' });
    const count = slotCount(world, local);
    for (let i = 0; i < count; i += 1) {
      const ref = slotAt(world, local, i);
      if (ref === null) continue;
      const stack = ref.area === 'toolbar' ? me.toolbar[ref.index] : me.bag?.slots[ref.index];
      const model = slotModel(content, stack ?? null);
      const node = tile(
        model,
        focusable && side === 'mine' && focus === i,
        held !== null && held.area === ref.area && held.index === ref.index,
        () => {
          side = 'mine';
          focus = i;
          activate();
        },
        () => {
          if (side === 'mine' && focus === i) return;
          side = 'mine';
          focus = i;
          redraw();
        },
      );
      if (ref.area === 'toolbar') {
        node.append(el('span', { class: 'slot__key', text: keyLabel(`Digit${ref.index + 1}`) }));
        if (me.selected === ref.index) node.classList.add('tile--inhand');
        rack.append(node);
      } else grid.append(node);
    }
    wrap.append(rack);
    if (me.bag === null) {
      wrap.append(
        el('div', { class: 'nobag', role: 'img', 'aria-label': TEXTS.notebook.noBag }, [
          icon('sac', 'ic nobag__sac'),
          el('div', { class: 'nobag__how' }, [icon('cadenas'), TEXTS.notebook.noBag]),
        ]),
      );
    } else {
      grid.setAttribute('aria-label', fill(TEXTS.notebook.bagLabel, { n: me.bag.slots.length }));
      const used = me.bag.slots.filter((s) => s !== null).length;
      wrap.append(
        el('div', { class: 'bag-head' }, [
          icon('sac'),
          el('span', { class: 'pastille', text: `${used}/${me.bag.slots.length}` }),
        ]),
        grid,
      );
    }
    return wrap;
  }

  function focusedModel(
    world: ReadonlyWorld,
    local: PlayerIndex,
  ): { ref: SlotRefModel; model: SlotModel } | null {
    const ref = slotAt(world, local, focus);
    if (ref === null) return null;
    const me = world.players[local];
    const stack = ref.area === 'toolbar' ? me.toolbar[ref.index] : me.bag?.slots[ref.index];
    const model = slotModel(content, stack ?? null);
    return model === null ? null : { ref, model };
  }

  function detailPage(world: ReadonlyWorld, local: PlayerIndex): HTMLElement {
    const page = el('div', { class: 'detail detail--sac' });
    const chosen = focusedModel(world, local);
    let refusedNote: string | null = null;
    let keptNote: string | null = null;
    if (chosen === null)
      page.append(el('p', { class: 'detail__none', text: TEXTS.notebook.nothing }));
    else {
      const { model } = chosen;
      const big = el('div', { class: 'v3d' });
      big.insertAdjacentHTML('beforeend', itemThumb(model.item, model.name));
      page.append(
        big,
        el('h2', { text: model.name }),
        el('p', {
          text:
            model.wear !== null
              ? fill(TEXTS.notebook.wear, { n: Math.round((1 - model.wear) * 100) })
              : model.tune !== null
                ? fill(TEXTS.notebook.tune, { mot: MUSIC_TEXTS.tune[model.tune] })
                : fill(TEXTS.notebook.count, { n: model.count, max: model.limit }),
        }),
      );
      const row = el('div', { class: 'row' });
      const equip = equipModel(content, model.item, world.players[local].bag?.id ?? null);
      const full = model.edible ? eatRefusal({ content, world }, local, model.item) : null;
      if (model.edible)
        row.append(button(first('confirm'), TEXTS.notebook.eat, true, full !== null));
      if (equip.kind !== 'none')
        row.append(button(first('confirm'), TEXTS.notebook.equip, true, equip.kind === 'refused'));
      // Un meuble (objet à fiche de meuble) se range dans l'inventaire de la maison, chez soi.
      const stow = stowModel(content, world, local, model.item);
      if (stow.kind !== 'none')
        row.append(button(first('confirm'), TEXTS.notebook.stow, true, stow.kind === 'refused'));
      row.append(
        button('KeyP', TEXTS.notebook.drop, false),
        button('KeyT', TEXTS.notebook.give, false),
      );
      page.append(row);
      // Un bouton refusé dit toujours pourquoi.
      if (full !== null) refusedNote = refusalText(full);
      // Gardé pour l'histoire: le bouton reste ouvert, la ligne prévient.
      else if (model.edible && keptMeal({ content, world }, local, model.item))
        keptNote = refusalText('quest-meal');
      if (equip.kind === 'refused') refusedNote = equip.text;
      if (stow.kind === 'refused') refusedNote = stow.text;
    }
    // La réponse de la partie d'abord (« Trop loin »), jusqu'à la case suivante: une mention permanente
    // la cacherait, et le HUD ne la redit pas.
    const kept = keptNote === null ? null : { ok: true, text: keptNote };
    const reason = equipNote ?? (refusedNote === null ? kept : { ok: false, text: refusedNote });
    if (reason !== null) page.append(noteNode(reason));
    return page;
  }

  /** La réponse à un bouton, ou ce qui l'empêche. */
  function noteNode(note: { readonly ok: boolean; readonly text: string }): HTMLElement {
    return el('div', { class: `equip-note equip-note--${note.ok ? 'ok' : 'refus'}` }, [
      icon(note.ok ? 'sac' : 'refus'),
      el('span', { text: note.text }),
    ]);
  }

  function chestBox(world: ReadonlyWorld, local: PlayerIndex): HTMLElement {
    const money = chestModel(world, local);
    return el('div', { class: 'chest' }, [
      el('div', { class: 'chest__row' }, [
        icon('coffre'),
        el('b', { text: TEXTS.notebook.chest }),
        el('span', { class: 'chest__n', text: money.chest }),
      ]),
      el('div', { class: 'chest__row' }, [
        el('span', { class: 'coin coin--sm' }),
        el('span', { text: TEXTS.notebook.purse }),
        el('span', { class: 'chest__n', text: money.purse }),
      ]),
      el('div', { class: 'row' }, [
        button('KeyV', TEXTS.notebook.deposit, false),
        button('KeyR', TEXTS.notebook.withdraw, false),
      ]),
    ]);
  }

  function button(
    code: string,
    label: string,
    primary: boolean,
    refused = false,
  ): HTMLButtonElement {
    const node = el(
      'button',
      {
        class: `btn${refused ? ' btn--off' : primary ? ' btn--primary' : ''}`,
        tabindex: '-1',
        ...(refused ? { 'aria-disabled': 'true' } : {}),
      },
      [el('span', { class: 'key', text: keyLabel(code) }), label],
    );
    node.addEventListener('click', () => {
      api.key(code, false, Number.POSITIVE_INFINITY);
    });
    return node;
  }

  function draw(world: ReadonlyWorld, local: PlayerIndex): void {
    rememberScroll();
    const me = world.players[local];
    if (mode.kind === 'store') {
      const target = mode.target;
      const store = storeSlots(world, target);
      const furniture = el('div', {
        class: 'grid',
        role: 'grid',
        'aria-label': TEXTS.store.furniture,
      });
      store.forEach((model, i) => {
        furniture.append(
          tile(
            model,
            side === 'store' && focus === i,
            false,
            () => {
              side = 'store';
              focus = i;
              activate();
            },
            () => {
              if (side === 'store' && focus === i) return;
              side = 'store';
              focus = i;
              redraw();
            },
          ),
        );
      });
      layer.replaceChildren(
        el(
          'section',
          {
            class: `carnet carnet--store${entering ? ' carnet--entre' : ''}`,
            'aria-label': TEXTS.store.label,
          },
          [
            el('div', { class: 'book' }, [
              el('section', { class: 'page page--g' }, [
                zone([
                  el('h2', { class: 'page__title', text: TEXTS.store.mine }),
                  mineGrid(world, local, true),
                ]),
                el('div', { class: 'foot' }, [
                  keys([first('act')], TEXTS.store.put),
                  keys([first('back')], TEXTS.notebook.close),
                ]),
              ]),
              el('section', { class: 'page page--d' }, [
                zone([
                  el('h2', { class: 'page__title', text: TEXTS.store.furniture }),
                  furniture,
                  equipNote === null ? null : noteNode(equipNote),
                ]),
                el('div', { class: 'foot' }, [keys([first('act')], TEXTS.store.take)]),
              ]),
            ]),
          ],
        ),
      );
      entering = false;
      settleScroll();
      return;
    }
    const signets = el('div', {
      class: 'signets',
      role: 'tablist',
      'aria-label': TEXTS.notebook.label,
    });
    const toRead = tabs.toRead(world, local);
    const mark = fill(TEXTS.told.toRead, { n: toRead });
    TABS.forEach(([id, ic], i) => {
      if (hiddenTab(i, world)) return;
      const marked = id === 'quests' && toRead > 0;
      const node = el(
        'button',
        {
          class: 'signet',
          role: 'tab',
          'aria-selected': i === tab ? 'true' : 'false',
          'aria-label': TEXTS.notebook.tabs[id] + (marked ? `, ${mark}` : ''),
          title: TEXTS.notebook.tabs[id],
          tabindex: '-1',
        },
        [
          icon(ic),
          el('span', { text: TEXTS.notebook.tabs[id] }),
          marked
            ? el('i', { class: 'signet__marque', 'aria-hidden': 'true', text: String(toRead) })
            : null,
        ],
      );
      node.addEventListener('click', () => {
        tab = i;
        redraw();
      });
      signets.append(node);
    });
    const who = el('div', { class: 'who' }, [
      el('span', { class: `token${local === 1 ? ' token--other' : ''}` }),
      me.name,
      el('span', {
        class: 'who__jour',
        text: fill(TEXTS.clock.day, { n: world.common.day }),
      }),
      el(
        'div',
        { class: 'needs needs--inline' },
        NEEDS.map((need) => {
          const tier = me.tiers[need];
          // Les mêmes règles que les médaillons du jeu (`NeedsWatcher`): à zéro, il se barre.
          const zero = tier === 'blocked';
          const low = me.needs[need] < UI_TUNING.lowNeed || tier === 'low' || zero;
          const label = `${TEXTS.needs[need]} : ${TEXTS.needs.state[tier]}`;
          // Le meuble pour se laver est rangé: l'aide de l'hygiène dit de le poser.
          const washer = need === 'hygiene' ? stowedWasher(content, world) : null;
          const hint =
            washer === null
              ? label
              : `${label}. ${fill(TEXTS.needs.washStowed, { meuble: washer.toLocaleLowerCase('fr') })}`;
          const node = el(
            'div',
            {
              class: `need${low ? ' need--low' : ''}${zero ? ' need--zero' : ''}${tier === 'bonus' ? ' need--bonus' : ''}`,
              role: 'img',
              'aria-label': hint,
              title: hint,
            },
            [icon(NEED_ICONS[need])],
          );
          node.style.setProperty('--val', String(Math.round(me.needs[need])));
          return node;
        }),
      ),
    ]);
    const id = tabId();
    const pages = id === null ? null : tabs.render(id, world, local);
    const hints = id === null ? [] : tabs.hints(id);
    const foot = el('div', { class: 'foot' }, [
      keys([first('camera-left'), first('camera-right')], TEXTS.notebook.tabsKeys),
      ...(id === null
        ? [keys([first('act')], TEXTS.notebook.move)]
        : hints.map((h) => keys(h.codes, h.label))),
      keys([first('back')], TEXTS.notebook.close),
    ]);
    const left =
      pages === null
        ? [who, mineGrid(world, local, true)]
        : [...(pages.full ? [] : [who]), ...pages.left];
    const book =
      pages?.full === true
        ? el('div', { class: 'book' }, [
            el('section', { class: 'page page--g page--pleine' }, [zone(left), foot]),
          ])
        : el('div', { class: 'book' }, [
            el('section', { class: 'page page--g' }, [zone(left), foot]),
            el('section', { class: 'page page--d' }, [
              zone(pages === null ? [detailPage(world, local)] : (pages.right ?? [])),
              ...(pages === null ? [chestBox(world, local)] : []),
            ]),
          ]);
    layer.replaceChildren(
      el(
        'section',
        { class: `carnet${entering ? ' carnet--entre' : ''}`, 'aria-label': TEXTS.notebook.label },
        [book, signets],
      ),
    );
    entering = false;
    settleScroll();
  }

  /** Ce que dit la page de gauche quand elle n'a rien à viser, lu une fois à son ouverture. */
  const UNREAD: { readonly at: string; readonly lines: readonly string[] } = { at: '', lines: [] };
  let emptyPage = UNREAD;

  /** Le nom de ce qu'on vise et sa place; deux voisins de même nom (« Case vide ») se distinguent. */
  function aimedLabel(focused: HTMLElement | null): { label: string; index: number } {
    if (focused === null) return { label: '', index: -1 };
    const named = (node: HTMLElement): string =>
      node.getAttribute('aria-label') ?? node.textContent.replace(/\s+/gu, ' ').trim();
    const row = [...(focused.parentElement?.children ?? [])].filter(
      (node): node is HTMLElement =>
        node instanceof HTMLElement && node.tagName === focused.tagName,
    );
    const index = row.indexOf(focused);
    const own = named(focused);
    const twin = row.some((node, i) => i !== index && named(node) === own);
    return {
      label: twin ? fill(TEXTS.notebook.twinSaid, { nom: own, i: index + 1, n: row.length }) : own,
      index,
    };
  }

  /**
   * Ce qu'entend un lecteur d'écran: l'onglet, la case ou la carte visée, puis la page de droite;
   * les touches, quand elles changent.
   */
  function speak(world: ReadonlyWorld, local: PlayerIndex): void {
    const store = mode.kind === 'store';
    const focused = layer.querySelector<HTMLElement>('.page .focus');
    const { label, index } = aimedLabel(focused);
    const id = TABS[tab]?.[0] ?? 'bag';
    const heldName =
      held === null
        ? ''
        : (slotModel(
            content,
            (held.area === 'toolbar'
              ? world.players[local].toolbar[held.index]
              : world.players[local].bag?.slots[held.index]) ?? null,
          )?.name ?? '');
    // Au Sac, la barre et le sac sont deux rangées: la place compte de l'une à l'autre.
    const at = store ? `${side}|${String(focus)}` : `${id}|${String(id === 'bag' ? focus : index)}`;
    const lines: SpokenLine[] = store
      ? [
          ['carnet', TEXTS.store.label],
          ['cote', side === 'mine' ? TEXTS.store.mine : TEXTS.store.furniture],
        ]
      : [
          ['carnet', TEXTS.notebook.label],
          ['onglet', TEXTS.notebook.tabs[id]],
        ];
    lines.push([at, label]);
    if (heldName !== '') lines.push(['prise', fill(TEXTS.notebook.heldSaid, { objet: heldName })]);
    const note = equipNote?.text ?? '';
    lines.push(['note', note]);
    // Rien à viser: la page dit pourquoi (aucune quête, pas de carte), une fois en l'ouvrant.
    if (focused !== null || store) emptyPage = UNREAD;
    else {
      const left = layer.querySelector<HTMLElement>('.page--g .page__zone');
      // L'onglet choisi dans la page (un arrêt de l'Indicateur) est ce qu'elle désigne.
      const picked = left?.querySelector('[role=tab][aria-selected=true]')?.textContent ?? '';
      if (picked !== '') lines.push([id, picked]);
      const shown = tabId();
      const topic = shown === null ? '' : tabs.topic(shown, world, local);
      const page = `${id}|${topic}|${picked}`;
      if (emptyPage.at !== page || emptyPage.lines.length === 0)
        emptyPage = {
          at: page,
          lines: [...(left?.children ?? [])]
            .filter((child) => child instanceof HTMLElement && !child.classList.contains('who'))
            .flatMap((child) => spokenLines(child as HTMLElement)),
        };
      for (const text of emptyPage.lines) lines.push([`vide|${page}`, text]);
    }
    const right = store ? null : layer.querySelector<HTMLElement>('.page--d .page__zone');
    // Une page unique (la carte) dit ce qu'elle désigne, pas tout ce qu'elle montre.
    const read = right ?? layer.querySelector<HTMLElement>('[data-dit]');
    if (read !== null)
      for (const text of spokenLines(read))
        if (!label.includes(text) && text !== note) lines.push([at, text]);
    // Une fois, à l'ouverture: l'horloge ne dit que la date de saison, le numéro du jour est ici.
    if (!store)
      lines.push([
        'jour',
        `${fill(TEXTS.clock.day, { n: world.common.day })}, ${seasonDate(content, world.common.day)}`,
      ]);
    // Ce qui ne dépend pas de la case: le coffre et la bourse, le sac qui manque, une décision
    // ouverte, la famille choisie.
    for (const node of layer.querySelectorAll<HTMLElement>(
      '.chest, .nobag, .decision-rappel--carnet, .famille--ouverte',
    ))
      for (const text of node.tagName === 'BUTTON'
        ? [node.getAttribute('aria-label') ?? node.textContent]
        : spokenLines(node))
        lines.push(['page', text]);
    for (const text of spokenKeys(layer)) lines.push(['touches', text]);
    voice.say(lines);
  }

  /** Zone d'une page: tout ce qui défile, le pied de page restant en dessous. */
  function zone(children: readonly (HTMLElement | null)[]): HTMLElement {
    return el('div', { class: 'page__zone' }, children);
  }

  const zones = (): HTMLElement[] => [...layer.querySelectorAll<HTMLElement>('.page__zone')];

  /** Identifie la page affichée: le défilement ne se garde que pour elle. */
  const scrollKey = (): string => `${mode.kind}:${tab}`;

  /** Texte affiché dans une zone (`data-page`): un autre texte se lit depuis le haut. */
  const pageOf = (z: HTMLElement): string =>
    z.querySelector<HTMLElement>('[data-page]')?.dataset.page ?? '';

  /** Mémorise le défilement avant que le dessin soit refait. */
  function rememberScroll(): void {
    scrolls = { key: shownKey, tops: zones().map((z) => ({ top: z.scrollTop, page: pageOf(z) })) };
  }

  /** Remet le défilement, puis fait suivre la case ou la carte au focus (au clavier comme au clic). */
  function settleScroll(): void {
    const all = zones();
    // Un indice de touches n'apparaît que si quelque chose défile vraiment; il s'ajoute d'abord,
    // car il agrandit le pied et réduit la zone.
    if (all.some((z) => z.scrollHeight > z.clientHeight + 1))
      layer
        .querySelector('.page--g .foot')
        ?.append(keys(['PageUp', 'PageDown'], TEXTS.notebook.scrollKeys));
    const saved = scrolls !== null && scrolls.key === scrollKey() ? scrolls.tops : [];
    all.forEach((z, i) => {
      const before = saved[i];
      z.scrollTop = before?.page === pageOf(z) ? before.top : 0;
      const target = z.querySelector<HTMLElement>('.focus');
      if (target === null) return;
      const margin = 8;
      const zr = z.getBoundingClientRect();
      const tr = target.getBoundingClientRect();
      // Le nom sous une case fait partie de ce qui doit rester visible.
      const tip = target.querySelector<HTMLElement>('.nametag');
      const bottom = Math.max(tr.bottom, tip?.getBoundingClientRect().bottom ?? 0);
      if (tr.top < zr.top + margin) z.scrollTop -= zr.top + margin - tr.top;
      else if (bottom > zr.bottom - margin) z.scrollTop += bottom - (zr.bottom - margin);
    });
    shownKey = scrollKey();
  }

  function redraw(): void {
    drawn = '';
    if (last !== null) api.frame(last.world, last.local);
  }

  /** Entrée sur un sac: envoie l'intention, sauf si le refus est déjà connu et expliqué à l'écran. */
  function equip(
    ref: SlotRefModel,
    itemId: string,
    world: ReadonlyWorld,
    local: PlayerIndex,
  ): void {
    const model = equipModel(content, itemId, world.players[local].bag?.id ?? null);
    if (model.kind === 'ready') send({ type: 'equip_bag', from: ref });
    const stow = stowModel(content, world, local, itemId);
    if (stow.kind === 'ready') send({ type: 'furniture_stow', housing: stow.housing, from: ref });
  }

  /** PageHaut et PageBas: fait défiler la zone qui déborde (la page de droite d'abord). */
  function scrollPage(direction: 1 | -1): void {
    const target = zones()
      .reverse()
      .find((z) => z.scrollHeight > z.clientHeight + 1);
    if (target === undefined) return;
    target.scrollBy({ top: direction * target.clientHeight * 0.8 });
  }

  /** Espace sur la case au focus: prendre puis poser (déplacer), ou ranger et reprendre. */
  function activate(): void {
    if (last === null) return;
    const { world, local } = last;
    if (mode.kind === 'store') {
      if (side === 'store') send({ type: 'store_take', target: mode.target, index: focus });
      else {
        const ref = slotAt(world, local, focus);
        if (ref !== null) send({ type: 'store_put', target: mode.target, from: ref });
      }
      return;
    }
    const ref = slotAt(world, local, focus);
    if (ref === null) return;
    if (held === null) {
      if (focusedModel(world, local) !== null) held = ref;
    } else {
      if (held.area !== ref.area || held.index !== ref.index)
        send({ type: 'move_stack', from: held, to: ref });
      held = null;
    }
    redraw();
  }

  const api: Notebook = {
    isOpen() {
      return mode.kind !== 'closed';
    },
    opened: () => mode.kind,
    tabs,
    open(now, target) {
      const wanted = TABS.findIndex(([id]) => id === target);
      const quests = TABS.findIndex(([id]) => id === 'quests');
      if (wanted >= 0) tab = wanted;
      if ((wanted < 0 || wanted === quests) && last !== null)
        if (tabs.showAnnounced(last.world, last.local)) {
          tabBefore = tab;
          tab = quests;
        }
      // L'onglet laissé ouvert n'existe peut-être plus (autre partie, aucun dossier): retour au Sac.
      if (last !== null && hiddenTab(tab, last.world)) tab = 0;
      entering = true;
      mode = { kind: 'notebook' };
      side = 'mine';
      held = null;
      equipNote = null;
      openedAt = now;
      keyedSinceOpen = false;
      emptyPage = UNREAD;
      layer.hidden = false;
      redraw();
    },
    openStore(target, now) {
      entering = true;
      mode = { kind: 'store', target };
      side = 'store';
      focus = 0;
      held = null;
      openedAt = now;
      keyedSinceOpen = false;
      emptyPage = UNREAD;
      layer.hidden = false;
      redraw();
    },
    onEvent(event, local) {
      if (mode.kind === 'closed' || (mode.kind === 'notebook' && tab !== 0)) return false;
      // Au rangement, le carnet couvre le HUD: lui seul peut dire qu'un appui n'a rien fait.
      if (mode.kind === 'store' && event.type !== 'refused') return false;
      if (event.type === 'bag_changed' && event.player === local)
        equipNote = { ok: true, text: equippedText(content, event.bag) };
      else if (event.type === 'furniture_stowed' && event.player === local)
        equipNote = { ok: true, text: stowedText(content, event.prop) };
      else if (event.type === 'refused' && event.player === local) {
        // Chez l'invité, la réponse arrive après un aller-retour: la case a pu changer entre-temps.
        // Elle dit alors de quel objet elle parle.
        const text = refusalText(event.reason);
        const late = asked.at !== '' && asked.at !== aimed() && asked.name !== '';
        equipNote = {
          ok: false,
          text: late ? fill(TEXTS.notebook.lateRefusal, { objet: asked.name, raison: text }) : text,
        };
      } else return false;
      asked = { at: '', name: '' };
      noteAt = aimed();
      voice.again('note', equipNote.text);
      redraw();
      return true;
    },
    close() {
      if (last !== null && mode.kind === 'notebook') tabs.closed(last.world, last.local);
      // Sauf si le joueur a choisi un autre onglet entre-temps.
      if (tabBefore !== null && TABS[tab]?.[0] === 'quests') tab = tabBefore;
      tabBefore = null;
      mode = { kind: 'closed' };
      held = null;
      equipNote = null;
      emptyPage = UNREAD;
      asked = { at: '', name: '' };
      shownKey = '';
      layer.hidden = true;
      layer.replaceChildren();
      voice.clear();
      drawn = '';
    },
    frame(world, local) {
      last = { world, local };
      if (mode.kind === 'closed') return;
      if (noteAt !== aimed()) equipNote = null;
      voice.tick();
      const me = world.players[local];
      const store =
        mode.kind === 'store'
          ? (world.places[world.common.place]?.objects[mode.target]?.store ?? [])
          : [];
      const shown = tabId();
      const tabSignature =
        shown === null || mode.kind !== 'notebook' ? '' : tabs.signature(shown, world, local);
      // Le bouton « Manger » se grise ou se rouvre avec les jauges, qui ne sont pas dans la barre.
      const chosen = mode.kind === 'notebook' && shown === null ? focusedModel(world, local) : null;
      const eating =
        chosen?.model.edible === true
          ? eatRefusal({ content, world }, local, chosen.model.item)
          : null;
      const signature = JSON.stringify([
        mode,
        tab,
        side,
        focus,
        held,
        me.toolbar,
        me.bag,
        me.selected,
        me.money,
        me.tiers,
        equipNote,
        eating,
        chosen?.model.edible === true && keptMeal({ content, world }, local, chosen.model.item),
        world.common.chest,
        store,
        tabSignature,
        // Ce qui reste à lire suit les faits, les étapes et le jour: la marque de l'onglet Quêtes.
        world.common.day,
        // L'onglet Quêtes la compte déjà dans la sienne: un seul passage sur la mémoire par image.
        shown === 'quests' ? '' : factsRevision(world),
        Object.values(world.progress.quests).reduce((n, q) => n + (q.passed?.length ?? 0), 0),
      ]);
      if (signature === drawn) return;
      drawn = signature;
      draw(world, local);
      speak(world, local);
    },
    key(code, shift, now) {
      if (mode.kind === 'closed' || last === null) return false;
      const firstKey = !keyedSinceOpen;
      keyedSinceOpen = true;
      if (swallowedAtOpening(mode.kind, code, now - openedAt, openGuardMs, firstKey, closeKeys))
        return true;
      const { world, local } = last;
      const current = tabId();
      if (
        current !== null &&
        mode.kind === 'notebook' &&
        tabs.key(current, code, shift, world, local)
      )
        return true;
      if (code === 'PageUp' || code === 'PageDown') {
        scrollPage(code === 'PageDown' ? 1 : -1);
        return true;
      }
      const dir = directionOf(code);
      if (dir !== undefined) {
        equipNote = null;
        const columns = UI_TUNING.gridColumns;
        if (side === 'mine') {
          const next = gridMove(focus, slotCount(world, local), columns, dir);
          // Au bord droit de ses affaires, on passe au meuble.
          if (
            mode.kind === 'store' &&
            dir === 'right' &&
            next === focus &&
            focus % columns === columns - 1
          ) {
            side = 'store';
            focus = Math.floor(focus / columns) * columns;
          } else focus = next;
        } else {
          const count = storeSlots(world, mode.kind === 'store' ? mode.target : '').length;
          const next = gridMove(focus, count, columns, dir);
          if (dir === 'left' && next === focus && focus % columns === 0) {
            side = 'mine';
            focus = Math.min(slotCount(world, local) - 1, focus + columns - 1);
          } else focus = next;
        }
        redraw();
        return true;
      }
      if (pad.is('act', code)) {
        activate();
        return true;
      }
      if (pad.is('back', code) || pad.is('notebook', code)) {
        if (held !== null && pad.is('back', code)) {
          held = null;
          redraw();
        } else api.close();
        return true;
      }
      if (mode.kind === 'store') return true;
      if (pad.is('camera-left', code) || pad.is('camera-right', code)) {
        const turn = pad.is('camera-right', code) ? 1 : TABS.length - 1;
        do tab = (tab + turn) % TABS.length;
        while (hiddenTab(tab, world));
        redraw();
        return true;
      }
      if (tab !== 0) return true;
      const chosen = focusedModel(world, local);
      if (chosen !== null) {
        if (
          pad.is('confirm', code) &&
          chosen.model.edible &&
          eatRefusal({ content, world }, local, chosen.model.item) === null
        )
          send({ type: 'eat', from: chosen.ref });
        if (pad.is('confirm', code) && !chosen.model.edible)
          equip(chosen.ref, chosen.model.item, world, local);
        if (code === 'KeyP') send({ type: 'drop', from: chosen.ref });
        if (code === 'KeyT') send({ type: 'give_stack', from: chosen.ref });
      }
      const step = shift ? UI_TUNING.chestBigStepCents : UI_TUNING.chestStepCents;
      if (code === 'KeyV') send({ type: 'chest_deposit', amount: step });
      if (code === 'KeyR') send({ type: 'chest_withdraw', amount: step });
      return true;
    },
    dispose() {
      layer.remove();
      voice.node.remove();
    },
  };
  return api;
}
