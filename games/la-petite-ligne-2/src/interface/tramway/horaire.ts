/** L'horaire d'un arrêt, dessiné: le même au panneau de la rue et dans l'Indicateur du carnet. */
import type { BoardLine } from '../../simulation/tramway/lecture';
import { el } from '../dom';
import { fill } from '../textes';
import { bound, clock, TRAM_TEXTS } from './textes';

const T = TRAM_TEXTS.board;

export function lineBadge(letter: string, color: string): HTMLElement {
  return el('span', { class: 'lpl-tram-badge', text: letter, style: `background:${color}` });
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `trial`: dire où l'on descend pendant le tour d'essai (la rue; le carnet le dit arrêt par arrêt). */
export function timetable(lines: readonly BoardLine[], trial = false): HTMLElement {
  const notes = [...new Set(lines.flatMap((line) => line.notes))];
  return el('div', { class: 'lpl-tram-table' }, [
    ...lines.map((line) =>
      el('section', { class: 'lpl-tram-line' }, [
        el('h3', {}, [
          lineBadge(line.letter, line.color),
          capital(line.name),
          el('small', {
            text: `${fill(T.towards, { arrets: line.towards.join(', ') })}${line.open ? '' : ` (${T.closedLine})`}`,
          }),
        ]),
        // Une ligne réservée dit déjà qu'on n'y monte pas.
        ...(trial && line.open && line.only !== null && line.only.length > 0
          ? [
              el('p', {
                class: 'lpl-tram-note',
                text: bound(fill(T.only, { arrets: line.only.join(' », « ') })),
              }),
            ]
          : []),
        el('p', { class: 'lpl-tram-next' }, [
          `${T.next}: `,
          el('b', { text: line.next.length === 0 ? T.none : line.next.map(clock).join(', ') }),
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
