/** L'horaire d'un arrêt, dessiné: le même au panneau de la rue et dans l'Indicateur du carnet. */
import type { BoardLine } from '../../simulation/tramway/lecture';
import { el } from '../dom';
import { fill } from '../textes';
import { bound, clock, price, TRAM_TEXTS } from './textes';

const T = TRAM_TEXTS.board;

export function lineBadge(letter: string, color: string): HTMLElement {
  return el('span', { class: 'lpl-tram-badge', text: letter, style: `background:${color}` });
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Ce qu'il faut savoir avant de monter: en tête, jamais en petit. */
function key(text: string): HTMLElement {
  return el('p', { class: 'lpl-tram-key', text: bound(text) });
}

/** Le premier départ de la journée (minute du jour). */
function firstOf({ bands }: BoardLine): number {
  const [band] = bands;
  return band === undefined ? 0 : band.from * 60 + (band.minutes[0] ?? 0);
}

/** `street`: dire le prix et où l'on descend (la rue; le carnet le dit arrêt par arrêt). */
export function timetable(lines: readonly BoardLine[], street = false): HTMLElement {
  const notes = [...new Set(lines.flatMap((line) => line.notes))];
  return el('div', { class: 'lpl-tram-table' }, [
    ...lines.map((line) =>
      el('section', { class: 'lpl-tram-line' }, [
        el('h3', {}, [
          lineBadge(line.letter, line.color),
          capital(line.name),
          el('small', {
            text: fill(T.towards, { arrets: line.towards.join(', ') }),
          }),
        ]),
        // Fermée, elle dit pourquoi, et c'est tout ce qu'il faut savoir.
        ...(line.closed === null ? [] : [key(line.closed)]),
        ...(street && line.open && line.only !== null && line.only.length > 0
          ? [
              key(
                fill(line.tour === null || line.next[0] === undefined ? T.only : T.tour, {
                  arrets: line.only.join(' », « '),
                  minutes: line.tour ?? 0,
                  depart: clock(line.next[0] ?? 0),
                  heure: clock((line.next[0] ?? 0) + (line.tour ?? 0)),
                }),
              ),
            ]
          : []),
        ...(street && line.open && line.cents > 0
          ? [
              el('p', {
                class: 'lpl-tram-next',
                text: bound(fill(line.ticket ? T.fare : T.fareAboard, { prix: price(line.cents) })),
              }),
            ]
          : []),
        el('p', { class: 'lpl-tram-next' }, [
          bound(line.next.length === 0 ? '' : `${T.next}: `),
          el('b', {
            text: bound(
              line.next.length === 0
                ? fill(T.none, { heure: clock(firstOf(line)) })
                : line.next.map(clock).join(', '),
            ),
          }),
        ]),
        el(
          'dl',
          { class: 'lpl-tram-bands' },
          line.bands.flatMap((band) => [
            el('dt', {
              text: fill(band.from === band.to ? T.hour : T.band, { de: band.from, a: band.to }),
            }),
            el('dd', { text: band.minutes.map((m) => String(m).padStart(2, '0')).join('  ') }),
          ]),
        ),
      ]),
    ),
    ...notes.map((text) => el('p', { class: 'lpl-tram-note', text: bound(text) })),
  ]);
}
