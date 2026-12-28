/**
 * Balisage de l'écran de la basse-cour, pur (chaînes HTML): la scène, les pastilles, la bulle et la
 * rangée de cartes. Tout texte venu d'un joueur ou des données passe par `escapeHtml`.
 */
import type { AnimalView, ShelterView } from '../../simulation/elevage/abri';
import { formatEuros } from '../../simulation/sac/argent';
import type { CoopModel } from './modele';
import { COOP_TUNING } from './reglages';
import { COOP_TEXTS } from './textes';

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

const K = 'stroke="#2a2522" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const S =
  'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

/** Pictos de la basse-cour (créations du studio, d'après la maquette). */
const PICTOS: Readonly<Record<string, string>> = {
  grain: `<g ${S}><path d="M6 8h12l-1.5 12a2 2 0 0 1-2 1.5h-5a2 2 0 0 1-2-1.5z"/><path d="M8 8c0-3 2-5 4-5s4 2 4 5"/><path d="M10 13h.01M14 13h.01M12 16h.01"/></g>`,
  oeuf: `<path ${S} d="M12 3c4 0 7 6 7 11a7 7 0 0 1-14 0c0-5 3-11 7-11z"/>`,
  coeur: `<path fill="currentColor" d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z"/>`,
  poule: `<g ${S}><path d="M4 13c0 4 3 7 8 7s8-3 8-7c0-2-1-3-3-3h-3l-1-4a3 3 0 0 0-6 0v2"/><path d="M7 6l-3 1 3 1"/><path d="M14 10c-2 0-4 1-4 3"/></g>`,
  plus: `<path ${S} d="M12 5v14M5 12h14"/>`,
  sortie: `<g ${S}><path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h10"/></g>`,
  barre: `<path ${S} d="M4 4l16 16"/>`,
};

function picto(id: string, cls = ''): string {
  return `<svg class="lpl-coop-p ${cls}" viewBox="0 0 24 24" aria-hidden="true">${PICTOS[id] ?? ''}</svg>`;
}

function hearts(n: number, max: number): string {
  return Array.from(
    { length: max },
    (_, i) => `<span class="lpl-coop-h${i < n ? '' : ' off'}">${picto('coeur')}</span>`,
  ).join('');
}

/** Coordonnées de la scène (viewBox 1366 x 768), reprises de la maquette. */
const FEEDER = { x: 300, y: 300 };
const NEST = { x: 1075, y: 380 };
const FLOOR = { left: 420, right: 900, y: 625 };

function animalX(index: number, count: number): number {
  if (count <= 1) return (FLOOR.left + FLOOR.right) / 2;
  return FLOOR.left + ((FLOOR.right - FLOOR.left) * index) / (count - 1);
}

/** Écart au sol (unités de la scène) sous lequel les bêtes rapetissent pour ne pas se couvrir. */
const HEN_ROOM = 115;

function henScale(count: number): number {
  return count <= 1 ? 1 : Math.min(1, (FLOOR.right - FLOOR.left) / (count - 1) / HEN_ROOM);
}

function hen(
  x: number,
  y: number,
  color: string,
  flip: boolean,
  id: number,
  scale: number,
): string {
  const s = Number(((0.95 + (id % 3) * 0.06) * scale).toFixed(3));
  return (
    `<g transform="translate(${String(x)} ${String(y)}) scale(${String(flip ? -s : s)} ${String(s)})">` +
    `<g class="lpl-coop-hen" style="animation-delay:${String(-((id * 0.53) % 1.6))}s" ${K}>` +
    `<path d="M-8 0v22M10 0v22M-16 22h12M4 22h12" fill="none" stroke="#c98a2b"/>` +
    `<path d="M-50 -40c-14 -22 -6 -40 6 -36c6 14 14 22 24 26z" fill="${color}"/>` +
    `<ellipse cx="0" cy="-30" rx="46" ry="36" fill="${color}"/>` +
    `<circle cx="38" cy="-66" r="22" fill="${color}"/>` +
    `<path d="M30 -86c2 -12 12 -12 12 -2c6 -8 14 -2 8 8z" fill="#c9483f"/>` +
    `<path d="M58 -66l18 6l-18 6z" fill="#f4c542"/><circle cx="44" cy="-70" r="3.5" fill="#2a2522" stroke="none"/>` +
    `<path d="M-22 -34q18 22 40 0" fill="none"/></g></g>`
  );
}

function egg(x: number, y: number, item: string): string {
  const fill = item.includes('roux') ? '#d9a06a' : '#fbf1dc';
  return `<ellipse cx="${String(x)}" cy="${String(y)}" rx="13" ry="17" fill="${fill}" ${K}/>`;
}

/** La scène dessinée (provisoire): l'abri en coupe, le grain à son niveau, les œufs, les bêtes. */
export function sceneMarkup(view: ShelterView): string {
  let boards = '';
  for (let i = 0; i < 9; i++)
    boards += `<path d="M${String(150 + i * 120)} 250v330" stroke="#b98b55" stroke-width="3"/>`;
  // Trémie: le grain monte de 0 à 84 px selon la part remplie.
  const h = Math.round(84 * view.feeder.fill);
  const top = 414 - h;
  const inset = (14 * h) / 84;
  const grain =
    h === 0
      ? ''
      : `<path d="M${String(262 - inset)} ${String(top)}h${String(76 + 2 * inset)}l${String(-inset)} ${String(h)}h-76z" fill="#e2b84a" stroke="none"/>` +
        `<path d="M228 506q72 -26 144 0z" fill="#e2b84a" ${K}/>`;
  const items = view.nest.items.flatMap((stack) =>
    Array.from({ length: stack.count }, () => stack.item),
  );
  let eggs = '';
  let k = 0;
  view.nest.boxes.forEach((n, box) => {
    const cx = 985 + box * 90;
    for (let i = 0; i < n; i++, k++)
      eggs += egg(cx - 14 + ((i * 17) % 40), 474 - Math.floor(i / 3) * 12, items[k] ?? 'oeuf');
  });
  const hens = view.animals
    .map((animal, i) =>
      hen(
        animalX(i, view.animals.length),
        FLOOR.y - (i % 2) * 20,
        animal.color,
        i % 2 === 1 && henScale(view.animals.length) === 1,
        animal.id,
        henScale(view.animals.length),
      ),
    )
    .join('');
  return (
    `<svg class="lpl-coop-scene" viewBox="0 0 1366 768" aria-hidden="true">` +
    `<rect width="1366" height="768" fill="#a9d3e6"/><path d="M0 330q340 -50 700 -16t666 -24V768H0z" fill="#9cba6a"/>` +
    `<g ${K}>` +
    `<path d="M84 250h1198l-110 -112H194z" fill="#a4463b"/><path d="M194 138h978" fill="none" stroke-width="8"/>` +
    `<path d="M110 250h1146v340H110z" fill="#d3a66d"/>${boards}` +
    `<path d="M70 590h1226l40 110H30z" fill="#e8cf8a"/>` +
    `<path d="M110 250v340l-40 0v-300zM1256 250v340l40 0v-300z" fill="#a97749"/>` +
    `<rect x="560" y="290" width="150" height="110" rx="8" fill="#bfe0ee"/><path d="M635 290v110M560 345h150" fill="none"/>` +
    `<path d="M236 300h128l-22 130h-84z" fill="#fbf6e9" fill-opacity=".75"/>${grain}` +
    `<path d="M236 300h128l-22 130h-84z" fill="none"/><rect x="226" y="286" width="148" height="18" rx="6" fill="#765130"/>` +
    `<path d="M200 506h200l-16 44H216z" fill="#765130"/>` +
    `<path d="M940 380h270v130H940z" fill="#8a5a33"/><path d="M1030 380v130M1120 380v130" fill="none"/>` +
    `<path d="M948 496q36 -34 74 0zM1038 496q36 -34 74 0zM1128 496q36 -34 74 0z" fill="#e8cf8a"/>${eggs}` +
    `<path d="M930 510h290v22H930z" fill="#765130"/><path d="M950 532v60M1200 532v60" stroke-width="10" stroke="#765130"/>` +
    `</g>` +
    `<g stroke="#c9a94e" stroke-width="3" fill="none"><path d="M180 640l40 -10M420 660l50 6M700 630l44 -8M930 664l50 -6M1150 640l40 8M560 690l40 -6"/></g>` +
    hens +
    `</svg>`
  );
}

/** Zone du focus dans la scène (anneau, bulle, saisie); `null`: la place libre, dans les cartes. */
function zoneAt(model: CoopModel): { x: number; y: number; r: number } | null {
  const { focus, view } = model;
  if (focus.kind === 'free') return null;
  if (focus.kind === 'feeder') return { x: FEEDER.x, y: 440, r: 95 };
  if (focus.kind === 'nest') return { x: NEST.x, y: 450, r: 150 };
  const index = view.animals.findIndex((animal) => animal.id === focus.animal);
  const scale = henScale(view.animals.length);
  return {
    x: animalX(index, view.animals.length),
    y: FLOOR.y - 40 * scale - (index % 2) * 20,
    r: 85 * scale,
  };
}

const pct = (value: number, of: number): string => `${((100 * value) / of).toFixed(2)}%`;

function card(animal: AnimalView, focused: boolean): string {
  const hungry = animal.mood === 'hungry';
  const label = COOP_TEXTS.aria.animal(
    animal.name,
    animal.hearts,
    animal.maxHearts,
    animal.laidToday,
    hungry,
  );
  return (
    `<div class="lpl-coop-card${focused ? ' sel' : ''}" role="listitem" aria-label="${escapeHtml(label)}">` +
    `<span class="lpl-coop-face" style="--robe:${escapeHtml(animal.color)}">${picto('poule')}</span>` +
    `<span class="lpl-coop-name">${escapeHtml(animal.name)}</span>` +
    `<span class="lpl-coop-hearts">${hearts(animal.hearts, animal.maxHearts)}</span>` +
    (animal.laidToday ? `<span class="lpl-coop-badge">${picto('oeuf')}</span>` : '') +
    (hungry ? `<span class="lpl-coop-badge alert">??</span>` : '') +
    `</div>`
  );
}

/** Un effet passager du dernier geste, et ce que l'écran attend. */
export interface BoardState {
  /** Libellé d'une touche (disposition réelle). */
  readonly key: (code: string) => string;
  /** Code de la touche qui ferme l'écran. */
  readonly back: string;
  readonly flash?: 'pet' | 'fill' | 'collect' | 'refused' | null;
  /** Achat parti, réponse de l'hôte attendue. */
  readonly buying?: boolean;
  /** Saisie d'un nom en cours: la bulle lui laisse la place. */
  readonly naming?: boolean;
}

const VERB_PICTOS = { fill: 'grain', pet: 'coeur', collect: 'oeuf', buy: 'poule' } as const;

/** La bulle du focus: la touche, le geste (barré s'il est refusé), son prix, et la raison. */
function prompt(m: CoopModel, state: BoardState, cls: string, style: string): string {
  const note =
    state.buying === true
      ? COOP_TEXTS.arriving
      : m.refusal === null
        ? null
        : (COOP_TEXTS.refusals[m.refusal] ?? null);
  const price = m.gesture === 'buy' ? ` <span class="price">${formatEuros(m.price)}</span>` : '';
  return (
    `<div class="lpl-coop-prompt${cls}${m.refusal === null ? '' : ' off'}${state.flash === 'refused' ? ' shake' : ''}"${style}>` +
    `<span class="key">${escapeHtml(state.key('Space'))}</span><span class="lpl-coop-pi">${picto(VERB_PICTOS[m.gesture])}${m.refusal === null ? '' : picto('barre', 'bar')}</span>` +
    `<span class="say"><span>${COOP_TEXTS.verbs[m.gesture]}${price}</span>${note === null ? '' : `<small>${escapeHtml(note)}</small>`}</span></div>`
  );
}

/** Les places libres; une seule prend le focus, et elle reste, barrée, quand l'abri est plein. */
function freeCards(m: CoopModel, state: BoardState): string {
  const free = Math.max(0, m.view.places - m.view.animals.length);
  const focused = m.focus.kind === 'free';
  const label = free === 0 ? COOP_TEXTS.refusals['shelter-full'] : COOP_TEXTS.aria.free;
  return Array.from({ length: Math.max(1, free) }, (_, i) => {
    const sel = focused && i === 0;
    return (
      `<div class="lpl-coop-card free${free === 0 ? ' full' : ''}${sel ? ' sel' : ''}" role="listitem" aria-label="${label ?? ''}">${picto('plus')}` +
      `${sel ? prompt(m, state, free <= 1 ? ' card edge' : ' card', '') : ''}</div>`
    );
  }).join('');
}

function keysBar(m: CoopModel, state: BoardState): string {
  const key = (code: string): string => `<span class="key">${escapeHtml(state.key(code))}</span>`;
  if (state.naming === true)
    return (
      `<div class="lpl-coop-keys"><span>${key('Enter')} ${COOP_TEXTS.naming.save}</span>` +
      `<span><span class="key">${COOP_TEXTS.naming.escape}</span> ${COOP_TEXTS.naming.cancel}</span></div>`
    );
  return (
    `<div class="lpl-coop-keys"><span>${key('KeyA')}${key('KeyD')} ${COOP_TEXTS.neighbour}</span>` +
    `<span class="${m.focus.kind === 'animal' ? '' : 'dim'}">${key(COOP_TUNING.renameKey)} ${COOP_TEXTS.rename}</span>` +
    `<span>${key(state.back)}${picto('sortie')}</span></div>`
  );
}

/** Où poser la saisie du nom: au-dessus de la bête qui a le focus, en % de la scène. */
export function namingAt(m: CoopModel): { left: string; top: string } | null {
  const z = zoneAt(m);
  return z === null ? null : { left: pct(z.x, 1366), top: pct(z.y - z.r * 0.7, 768) };
}

export function boardMarkup(m: CoopModel, state: BoardState): string {
  const { view: shelter } = m;
  const z = zoneAt(m);
  const days = shelter.feeder.days;
  const focusedAnimal = m.focus.kind === 'animal' ? m.focus.animal : -1;
  const emotes = shelter.animals
    .map((animal, i) => {
      if (animal.mood !== 'hungry') return '';
      const x = animalX(i, shelter.animals.length);
      return `<div class="lpl-coop-emote" style="left:${pct(x + 30, 1366)};top:${pct(FLOOR.y - 130 * henScale(shelter.animals.length) - (i % 2) * 20, 768)}">${escapeHtml(animal.sound)}</div>`;
    })
    .join('');
  const heart =
    state.flash === 'pet' && z !== null
      ? `<div class="lpl-coop-heartup" style="left:${pct(z.x, 1366)};top:${pct(z.y - 110, 768)}">${picto('coeur')}</div>`
      : '';
  const focus =
    z === null
      ? ''
      : `<div class="lpl-coop-ring" style="left:${pct(z.x, 1366)};top:${pct(z.y, 768)};width:${pct(2 * z.r, 1366)}"></div>`;
  const bubble =
    z === null || state.naming === true
      ? ''
      : prompt(
          m,
          state,
          '',
          ` style="left:${pct(z.x, 1366)};top:${pct(m.focus.kind === 'feeder' ? 338 : z.y - z.r * 0.7, 768)}"`,
        );
  return (
    `<div class="lpl-coop-stage${state.flash === 'fill' ? ' peck' : ''}${state.flash === 'collect' ? ' fly' : ''}">` +
    sceneMarkup(shelter) +
    focus +
    `<button class="lpl-coop-zone${shelter.feeder.level === 'empty' ? ' alert' : ''}" style="left:${pct(FEEDER.x, 1366)};top:${pct(272, 768)}" aria-label="${COOP_TEXTS.aria.feeder(days)}">` +
    `<span class="lpl-coop-gauge${shelter.feeder.level === 'low' ? ' low' : ''}" style="--val:${String(Math.round(shelter.feeder.fill * 100))}">${picto('grain')}</span>` +
    `${days === null ? '' : `${String(days)} <small>${COOP_TEXTS.days(days)}</small>`}</button>` +
    `<button class="lpl-coop-zone egg${shelter.nest.count === 0 ? ' none' : ''}${shelter.nest.full ? ' alert' : ''}" style="left:${pct(NEST.x, 1366)};top:${pct(300, 768)}" aria-label="${COOP_TEXTS.aria.nest(shelter.nest.count)}">` +
    `${picto('oeuf')}${String(shelter.nest.count)}${shelter.nest.full ? ' <b>!!</b>' : ''}</button>` +
    emotes +
    heart +
    bubble +
    `</div>` +
    keysBar(m, state) +
    `<div class="lpl-coop-cards" role="list" aria-label="${COOP_TEXTS.aria.list}">` +
    shelter.animals.map((animal) => card(animal, animal.id === focusedAnimal)).join('') +
    freeCards(m, state) +
    `</div>` +
    `<div class="provisoire lpl-coop-prov">${COOP_TEXTS.provisional}</div>`
  );
}
