/**
 * Onglet Collections (interface.md, 5.3): huit familles en signets internes, chacune avec son
 * compteur, une grille de 6 colonnes (non trouvé: silhouette en pointillé), et la fiche de l'entrée
 * choisie avec les conditions découvertes (moment, météo, saison, lieu). Communes aux deux joueurs.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import { el } from '../dom';
import { gridMove, shortName } from '../modeles';
import { itemThumb } from '../pictos';
import { fill } from '../textes';
import { CARNET_TUNING } from './parametres';
import {
  COLLECTION_FAMILIES,
  type CollectionEntryRead,
  type CollectionFamily,
  type CollectionRead,
} from './lectures';
import { DIRECTION_KEYS, type Tab, type TabDeps } from './onglet';
import { CARNET_TEXTS } from './textes';

const T = CARNET_TEXTS.collections;

export interface FamilyModel {
  readonly family: CollectionFamily;
  readonly label: string;
  readonly found: number;
  readonly total: number;
  readonly counter: string;
  readonly complete: boolean;
}

export interface EntryCellModel {
  readonly id: string;
  /** Identifiant de la vignette (le plat d'une recette). */
  readonly thumb: string;
  readonly found: boolean;
  /** `null` tant que l'entrée n'est pas trouvée (silhouette). */
  readonly name: string | null;
  readonly rarity: 1 | 2 | 3;
}

export interface EntryDetailModel {
  readonly id: string;
  readonly thumb: string;
  readonly found: boolean;
  readonly name: string | null;
  readonly rarity: string;
  /** Les lignes de conditions : libellé, valeur (« ? » si pas encore su). */
  readonly clues: readonly {
    readonly label: string;
    readonly value: string;
    readonly known: boolean;
  }[];
  readonly firstBy: { readonly kind: 'player' | 'duo'; readonly index: 0 | 1 | null } | null;
  /**
   * Bouton d'écoute d'un air trouvé: `play` (Écouter), `stop` (cet air joue: Arrêter),
   * `missing` (pas encore d'enregistrement) et `waiting` (une cloche ou un instrument sonne): bouton
   * éteint, raison écrite; `none` (pas un air).
   */
  readonly listen: 'none' | 'play' | 'stop' | 'missing' | 'waiting';
}

/**
 * Écoute des airs du carnet, locale au joueur (`audio/musique/regie.ts`: `listen`,
 * `stopListening`). Absente (démonstration sans son, tests): les airs sont dits sans enregistrement.
 */
export interface ListenPort {
  /** L'air a-t-il un enregistrement (morceau de la table, nommé comme l'entrée) ? */
  can(trackId: string): boolean;
  play(trackId: string): void;
  stop(): void;
  /** Air écouté, `null`: aucun. */
  current(): string | null;
  /** Des coups de cloche ou un instrument joué à portée passent d'abord. Absent: jamais. */
  waits?(): boolean;
}

export interface CollectionsModel {
  readonly families: readonly FamilyModel[];
  readonly familyIndex: number;
  readonly cells: readonly EntryCellModel[];
  readonly selected: number;
  readonly detail: EntryDetailModel | null;
}

function clueList(
  values: readonly string[] | null,
  names: Readonly<Record<string, string>>,
): { value: string; known: boolean } {
  if (values === null || values.length === 0) return { value: T.unknownClue, known: false };
  return { value: values.map((v) => names[v] ?? v).join(', '), known: true };
}

function listenState(
  entry: CollectionEntryRead,
  family: CollectionFamily,
  listen: ListenPort | null,
): EntryDetailModel['listen'] {
  if (family !== 'music' || !entry.found) return 'none';
  if (listen?.can(entry.id) !== true) return 'missing';
  if (listen.waits?.() === true) return 'waiting';
  return listen.current() === entry.id ? 'stop' : 'play';
}

function detailOf(
  entry: CollectionEntryRead,
  family: CollectionFamily,
  listen: ListenPort | null,
): EntryDetailModel {
  const moments = clueList(entry.clues.moments, T.moments);
  const weathers = clueList(entry.clues.weathers, T.weathers);
  const seasons = clueList(entry.clues.seasons, T.seasons);
  return {
    id: entry.id,
    thumb: entry.thumb ?? entry.id,
    found: entry.found,
    name: entry.found ? shortName(entry.name) : null,
    rarity: entry.found ? T.rarity[entry.rarity] : '',
    clues: [
      { label: T.when, ...moments },
      { label: T.weather, ...weathers },
      { label: T.season, ...seasons },
      {
        label: T.place,
        value: entry.clues.where ?? T.unknownClue,
        known: entry.clues.where !== null,
      },
    ],
    firstBy:
      entry.firstBy === null
        ? null
        : entry.firstBy === 'duo'
          ? { kind: 'duo', index: null }
          : { kind: 'player', index: entry.firstBy },
    listen: listenState(entry, family, listen),
  };
}

export function collectionsModel(
  read: readonly CollectionRead[],
  familyIndex: number,
  selected: number,
  listen: ListenPort | null = null,
): CollectionsModel {
  const families = COLLECTION_FAMILIES.map((family) => {
    const entries = read.find((c) => c.family === family)?.entries ?? [];
    const found = entries.filter((e) => e.found).length;
    return {
      family,
      label: T.families[family],
      found,
      total: entries.length,
      counter: fill(T.counter, { n: found, max: entries.length }),
      complete: entries.length > 0 && found === entries.length,
    };
  });
  const index = Math.max(0, Math.min(families.length - 1, familyIndex));
  const family = COLLECTION_FAMILIES[index] ?? 'fish';
  const entries = read.find((c) => c.family === family)?.entries ?? [];
  const at = Math.max(0, Math.min(entries.length - 1, selected));
  const chosen = entries[at];
  return {
    families,
    familyIndex: index,
    cells: entries.map((e) => ({
      id: e.id,
      thumb: e.thumb ?? e.id,
      found: e.found,
      name: e.found ? shortName(e.name) : null,
      rarity: e.rarity,
    })),
    selected: at,
    detail: chosen === undefined ? null : detailOf(chosen, family, listen),
  };
}

export function moveEntry(
  count: number,
  selected: number,
  dir: 'left' | 'right' | 'up' | 'down',
  columns: number = CARNET_TUNING.collectionColumns,
): number {
  return gridMove(selected, count, columns, dir);
}

// ---------- Affichage ----------

const F =
  'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const FAMILY_PICTOS: Readonly<Record<CollectionFamily, string>> = {
  fish: `<g ${F}><path d="M3 12c4-6 11-6 15 0-4 6-11 6-15 0z"/><path d="M18 12l4-4v8z"/><circle cx="8" cy="11" r=".6"/></g>`,
  insects: `<g ${F}><ellipse cx="12" cy="14" rx="3" ry="5"/><path d="M12 9V6M9 4l3 2 3-2M9 12l-5-3M9 15l-5 1M15 12l5-3M15 15l5 1"/></g>`,
  fossils: `<g ${F}><path d="M12 12m-1.5 0a1.5 1.5 0 1 1 3 0 3 3 0 1 1-6 0 5 5 0 1 1 10 0 7 7 0 1 1-14 0"/></g>`,
  flowers: `<g ${F}><circle cx="12" cy="10" r="2"/><path d="M12 8a3 3 0 1 0-3-3M12 8a3 3 0 1 1 3-3M10 10a3 3 0 1 0-4 3M14 10a3 3 0 1 1 4 3M12 12v9M12 17c-2-3-4-3-5-2"/></g>`,
  outfits: `<path ${F} d="M8 3l4 2 4-2 5 4-3 3-2-1v11H8V9l-2 1-3-3z"/>`,
  recipes: `<g ${F}><path d="M3 11h18a9 9 0 0 1-18 0z"/><path d="M9 7c0-2 2-2 2-4M14 7c0-2 2-2 2-4"/></g>`,
  postcards: `<g ${F}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M14 9h4v4h-4zM6 10h5M6 14h5"/></g>`,
  music: `<g ${F}><path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></g>`,
};

/** Case non trouvée : forme grise en pointillé, jamais dite par la seule couleur. */
function silhouette(): string {
  return '<svg class="obj" viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="5" width="38" height="38" rx="12" fill="#d9ccab" stroke="#8a6a43" stroke-width="2.5" stroke-dasharray="4 3"/></svg>';
}

export function familyIcon(family: CollectionFamily, className = 'ic'): SVGSVGElement {
  const wrap = document.createElement('span');
  wrap.innerHTML = `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true">${FAMILY_PICTOS[family]}</svg>`;
  return wrap.firstElementChild as SVGSVGElement;
}

export function createCollectionsTab(
  deps: TabDeps,
  read: (world: ReadonlyWorld, local: PlayerIndex) => readonly CollectionRead[],
  names: (index: 0 | 1, world: ReadonlyWorld) => string,
  listen: ListenPort | null = null,
): Tab {
  let familyIndex = 0;
  let selected = 0;

  function toggleListen(id: string, state: EntryDetailModel['listen']): void {
    if (listen === null) return;
    if (state === 'stop') listen.stop();
    else if (state === 'play') listen.play(id);
    deps.invalidate();
  }

  return {
    render(world, local) {
      const model = collectionsModel(read(world, local), familyIndex, selected, listen);
      const tabs = el('div', { class: 'familles', role: 'tablist' });
      model.families.forEach((f, i) => {
        const node = el(
          'button',
          {
            class: `famille${i === model.familyIndex ? ' famille--ouverte' : ''}${f.complete ? ' famille--complete' : ''}`,
            role: 'tab',
            tabindex: '-1',
            'aria-selected': i === model.familyIndex ? 'true' : 'false',
            'aria-label': `${f.label}, ${f.counter}`,
          },
          [el('span', { class: 'famille__pastille pastille', text: f.counter })],
        );
        node.prepend(familyIcon(f.family, 'ic famille__ic'));
        node.append(el('span', { class: 'nametag', text: f.label }));
        node.addEventListener('click', () => {
          familyIndex = i;
          selected = 0;
          deps.invalidate();
        });
        tabs.append(node);
      });
      const grid = el('div', { class: 'cases', role: 'grid' });
      model.cells.forEach((c, i) => {
        const node = el('button', {
          class: `case${c.found ? ` case--r${c.rarity}` : ' case--vide'}${i === model.selected ? ' focus' : ''}`,
          tabindex: '-1',
          'aria-label': c.name ?? T.unfound,
        });
        if (c.found && c.name !== null) {
          node.insertAdjacentHTML('beforeend', itemThumb(c.thumb, c.name));
          node.append(el('span', { class: 'nametag', text: c.name }));
        } else node.insertAdjacentHTML('beforeend', silhouette());
        node.addEventListener('click', () => {
          selected = i;
          deps.invalidate();
        });
        grid.append(node);
      });
      const current = model.families[model.familyIndex];
      const stamp =
        current?.complete === true
          ? el('span', { class: 'tampon tampon--or', text: T.complete })
          : null;
      const left = [
        el('h2', { class: 'page__title' }, [
          current?.label ?? '',
          ' ',
          el('span', { class: 'compteur', text: current?.counter ?? '' }),
          stamp,
        ]),
        tabs,
        grid,
      ];
      const d = model.detail;
      const right: (HTMLElement | null)[] = [];
      if (d !== null) {
        const big = el('div', { class: `v3d${d.found ? '' : ' v3d--vide'}` });
        big.insertAdjacentHTML(
          'beforeend',
          d.found && d.name !== null ? itemThumb(d.thumb, d.name) : silhouette(),
        );
        const clues = el('dl', { class: 'indices' });
        for (const c of d.clues)
          clues.append(
            el('dt', { text: c.label }),
            el('dd', { class: c.known ? '' : 'inconnu', text: c.value }),
          );
        const page = el('div', { class: 'detail detail--collection' }, [
          big,
          el('h2', { text: d.name ?? T.unfound }),
          ...(d.rarity === '' ? [] : [el('p', { text: d.rarity })]),
          clues,
        ]);
        if (d.firstBy !== null) {
          const who =
            d.firstBy.kind === 'duo'
              ? T.firstByDuo
              : fill(T.firstBy, { nom: names(d.firstBy.index ?? 0, world) });
          page.append(
            el('p', { class: 'premier' }, [
              d.firstBy.kind === 'duo'
                ? null
                : el('i', { class: `token${d.firstBy.index === 1 ? ' token--other' : ''}` }),
              who,
            ]),
          );
        }
        if (d.listen !== 'none') {
          const playing = d.listen === 'stop';
          const off = d.listen === 'missing' || d.listen === 'waiting';
          const button = el(
            'button',
            {
              class: `btn ecoute${playing ? ' ecoute--joue' : off ? '' : ' btn--primary'}`,
              tabindex: '-1',
              'aria-pressed': playing ? 'true' : 'false',
            },
            [
              el('span', { class: 'key', text: deps.keyLabel('Enter') }),
              el('span', { class: 'ecoute__ic', 'aria-hidden': 'true' }),
              playing ? T.stop : T.listen,
            ],
          );
          const why = d.listen === 'missing' ? T.noRecording : T.listenWaits;
          button.disabled = off;
          button.addEventListener('click', () => {
            toggleListen(d.id, d.listen);
          });
          page.append(button);
          if (off)
            page.append(
              el('p', {
                class: 'ecoute__why',
                text: why,
                // Il s'éteint sous le doigt: la raison se dit. Un air sans enregistrement l'a toujours été.
                ...(d.listen === 'waiting' ? { role: 'status' } : {}),
              }),
            );
          else if (playing)
            page.append(el('p', { class: 'ecoute__why', role: 'status', text: T.playing }));
        }
        right.push(page);
      }
      return { left, right, full: false };
    },
    signature(world, local) {
      return JSON.stringify([
        read(world, local),
        familyIndex,
        selected,
        listen?.current() ?? null,
        listen?.waits?.() ?? false,
      ]);
    },
    key(code, shift, world, local) {
      const model = collectionsModel(read(world, local), familyIndex, selected, listen);
      const dir = DIRECTION_KEYS[code];
      if (dir !== undefined) {
        selected = moveEntry(model.cells.length, model.selected, dir);
        deps.invalidate();
        return true;
      }
      if (code === 'Tab') {
        const count = COLLECTION_FAMILIES.length;
        familyIndex = (model.familyIndex + (shift ? count - 1 : 1)) % count;
        selected = 0;
        deps.invalidate();
        return true;
      }
      if (code === 'Enter') {
        const d = model.detail;
        if (d !== null && (d.listen === 'play' || d.listen === 'stop'))
          toggleListen(d.id, d.listen);
        return true;
      }
      return false;
    },
    hints() {
      return [
        { codes: ['KeyW', 'KeyA', 'KeyS', 'KeyD'], label: CARNET_TEXTS.villagers.keys },
        { codes: ['Tab'], label: T.familyKeys },
        { codes: ['Enter'], label: T.listenKeys },
      ];
    },
    closed() {
      selected = 0;
      // Fermer le carnet arrête l'écoute: l'ambiance revient.
      if (listen !== null && listen.current() !== null) listen.stop();
    },
  };
}
