// Sons du tramway: chaque événement passe par les tables, chez les deux joueurs ou chez un seul;
// une rame qui passe ne joue que ce que le contrat prévoit, et la boucle du trajet est déclarée.
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { soundsForEvent, type EventSound } from '../src/audio/regles';
import { loadTables } from '../src/audio/table';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { RAME_MOMENTS, TRAM_EVENTS, type RameMoment } from '../src/simulation/tramway/evenements';

const PLAYERS = [0, 1] as const;
const { sounds, events: table } = loadTables();
const EventSchema = v.variant('type', TRAM_EVENTS);
type TramEvent = v.InferOutput<typeof EventSchema>;

/** Les sons de tram que `player` entend, après contrôle de la forme de l'événement. */
const hits = (event: TramEvent, player: PlayerIndex): EventSound[] =>
  soundsForEvent(table, v.parse(EventSchema, event), player).filter((s) =>
    s.sound.startsWith('rue-tram-'),
  );
const heard = (event: TramEvent, player: PlayerIndex): string[] =>
  hits(event, player).map((s) => s.sound.slice('rue-tram-'.length));

const moved = (what: RameMoment): TramEvent => ({
  type: 'tram_moved',
  what,
  line: 'ligne-1',
  stop: 'gare',
  target: 'quai-gare',
});

describe('les sons du tramway', () => {
  it('une rame s’annonce chez les deux, dans l’ordre de sa halte', () => {
    const expected: Record<RameMoment, readonly string[]> = {
      approach: ['freinage'],
      stopped: [],
      'doors-open': ['portes'],
      bell: ['sonnette'],
      'doors-close': ['portes'],
      leaves: ['depart', 'perche'],
      curve: ['courbe'],
    };
    for (const p of PLAYERS)
      for (const what of RAME_MOMENTS) {
        expect(heard(moved(what), p), what).toEqual(expected[what]);
        // Placé à l'objet du quai (`target`): on l'entend de sa rue, pas de toute la ville.
        expect(
          hits(moved(what), p).some((s) => s.placed),
          what,
        ).toBe(expected[what].length > 0);
      }
  });

  it('le poinçon s’entend chez les deux, placé sur celui qui poinçonne', () => {
    for (const player of PLAYERS)
      for (const local of PLAYERS) {
        const [hit, ...rest] = hits({ type: 'tram_punched', player, paid: 'ticket' }, local);
        expect(rest).toEqual([]);
        expect(hit).toMatchObject({
          sound: 'rue-tram-poincon',
          actor: player,
          placed: true,
          own: player === local,
        });
      }
  });

  it('le panneau d’horaire reste privé, le rendez-vous réussi est partagé', () => {
    const read: TramEvent = { type: 'tram_board_read', player: 1, stop: 'gare' };
    expect(heard(read, 1)).toEqual(['tableau']);
    expect(heard(read, 0)).toEqual([]);
    for (const p of PLAYERS)
      expect(heard({ type: 'rendezvous_met', id: 'kiosque' }, p)).toEqual(['rendez-vous']);
  });

  it('les autres événements du tramway sont muets', () => {
    const silent: readonly TramEvent[] = [
      { type: 'tram_boarded', player: 0, line: 'ligne-1', stop: 'gare' },
      { type: 'tram_alighted', player: 0, stop: 'gare' },
      { type: 'tram_hurry', player: 0, on: true },
      { type: 'rendezvous_opened', id: 'kiosque' },
      { type: 'rendezvous_missed', id: 'kiosque' },
    ];
    for (const event of silent)
      for (const p of PLAYERS) expect(heard(event, p), event.type).toEqual([]);
  });

  it('la boucle du trajet est déclarée et aucune règle ne la lance', () => {
    expect(sounds['rue-tram-trajet']?.loop).toEqual({ from: 0.5, to: 7.7 });
    expect(table.rules.some((r) => r.sound === 'rue-tram-trajet')).toBe(false);
  });
});
