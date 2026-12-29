/**
 * L'Indicateur: seconde page de l'onglet Carte du carnet. À gauche, l'horaire de l'arrêt choisi
 * (Q et D, ou la souris); à droite, les rendez-vous donnés, avec la seule moitié d'énoncé de ce
 * joueur (`meetingsOf`: l'autre moitié ne passe jamais par ici).
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import type { Look } from '../../simulation/briques/types';
import { boardOf, meetingsOf, sightsOf } from '../../simulation/tramway/lecture';
import type { TabPages } from '../carnet/onglet';
import { el } from '../dom';
import { fill } from '../textes';
import { timetable } from './horaire';
import { bound, clock, TRAM_TEXTS } from './textes';
import './tramway.css';

const T = TRAM_TEXTS.book;

export interface Indicator {
  render(world: ReadonlyWorld, local: PlayerIndex): TabPages;
  signature(world: ReadonlyWorld, local: PlayerIndex): string;
  /** Passe à l'arrêt voisin. */
  move(world: ReadonlyWorld, by: 1 | -1): void;
}

/** Les détails vus par la vitre, dans l'ordre du trajet; ceux qui restent à voir disent où regarder. */
function sightPage(look: Look, local: PlayerIndex, other: string): HTMLElement[] {
  const sights = sightsOf(look);
  if (sights.length === 0) return [];
  const mine = sights.filter((sight) => sight.seen[local]).length;
  return [
    el('h2', {}, [
      T.sights,
      ' ',
      el('small', { text: fill(T.sightsCount, { vus: mine, n: sights.length }) }),
    ]),
    ...sights.map(({ stop, text, seen }) => {
      const [me, them] = [seen[local], seen[local === 0 ? 1 : 0]];
      if (!me)
        return el('p', {
          class: 'lpl-tram-sight lpl-tram-sight--todo',
          text: bound(fill(them ? T.seenOther : T.toSee, { arret: stop.name, nom: other })),
        });
      return el('p', { class: 'lpl-tram-sight' }, [
        `${bound(text)} `,
        el('small', { text: `(${them ? T.seenBoth : T.seenMe})` }),
      ]);
    }),
  ];
}

export function createIndicator(content: Content, invalidate: () => void): Indicator {
  let at = 0;
  const stopsOf = (world: ReadonlyWorld): readonly string[] => {
    const network = content.time.trams[world.common.place];
    if (network === undefined) return [];
    // Dans l'ordre où la première ligne les sert.
    const calls = Object.values(network.lines).flatMap((l) => l.services.flatMap((s) => s.calls));
    return [...new Set(calls.map((c) => c.stop))];
  };
  return {
    render(world, local) {
      const look = { content, world };
      const stops = stopsOf(world);
      at = Math.min(at, Math.max(0, stops.length - 1));
      const network = content.time.trams[world.common.place];
      const current = stops[at] ?? '';
      const closed = network?.stops[current]?.closed ?? null;
      const tabs = el(
        'div',
        { class: 'lpl-tram-stops', role: 'tablist' },
        stops.map((id, i) => {
          const button = el('button', {
            type: 'button',
            role: 'tab',
            class: `lpl-tram-stop${i === at ? ' lpl-tram-stop--on' : ''}`,
            'aria-selected': i === at ? 'true' : 'false',
            text: network?.stops[id]?.name ?? id,
          });
          button.addEventListener('click', () => {
            at = i;
            invalidate();
          });
          return button;
        }),
      );
      const other = world.players[local === 0 ? 1 : 0].name;
      const meetings = meetingsOf(look, local);
      return {
        left: [
          el('h2', { text: T.title }),
          el('p', { class: 'lpl-tram-lead', text: fill(T.lead, { heure: clock(world.minutes) }) }),
          tabs,
          closed === null
            ? null
            : el('p', { class: 'lpl-tram-closed' }, [
                el('b', { text: `${T.closedStop}. ` }),
                bound(closed),
              ]),
          timetable(boardOf(look, current)),
        ],
        right: [
          el('h2', { text: T.meetings }),
          ...(meetings.length === 0
            ? [el('p', { class: 'lpl-tram-lead', text: T.noMeeting })]
            : meetings.map((m) =>
                el('article', { class: 'lpl-tram-half' }, [
                  el('h3', { text: bound(m.half.title) }),
                  el('p', { class: 'lpl-tram-when', text: m.inDays === 0 ? T.today : T.tomorrow }),
                  ...m.half.lines.map((text) => el('p', { text: bound(text) })),
                  m.late ? el('p', { class: 'lpl-tram-note', text: T.late }) : null,
                  el('p', { class: 'lpl-tram-tell', text: bound(fill(T.half, { nom: other })) }),
                ]),
              )),
          ...sightPage(look, local, other),
        ],
        full: false,
      };
    },
    signature(world, local) {
      return JSON.stringify([
        at,
        Math.floor(world.minutes),
        meetingsOf({ content, world }, local).map((m) => [m.id, m.inDays, m.late]),
        sightsOf({ content, world }).map((s) => s.seen),
      ]);
    },
    move(world, by) {
      const count = stopsOf(world).length;
      if (count > 0) at = (at + by + count) % count;
    },
  };
}
