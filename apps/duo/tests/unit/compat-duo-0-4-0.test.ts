// HX01: tout ce que ce Duo envoie d'un salon ou d'une partie doit passer chez un Duo 0.4.0.
import * as v from 'valibot';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it } from 'vitest';
import {
  EMPTY_SESSION,
  reduceSession,
  type HostSession,
  type SessionInput,
} from '../../src/main/liaison/session-machine';
import {
  GuestIntentSchema,
  HostSessionSchema,
  intentToWire,
  sessionToWire,
} from '../../src/main/liaison/local/wire';
import {
  bootMachine,
  openSalon,
  play,
  settle,
  shutdown,
  tempDir,
  together,
  until,
  type Machine,
} from './aides-plateforme';
import * as published from './schema-duo-0-4-0';
import { onApp, type Reception } from './reception-duo-0-4-0';

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  if (running === null) return;
  for (const machine of running.machines) await shutdown(running.net, machine);
  running = null;
});

const game = { id: 'jeu-essai', version: '1.0.0', saveChoice: 'new', save: null } as const;
const tools = { newMatchId: () => 'partie-1', newSeed: () => 7 };
const json = (value: unknown): unknown => JSON.parse(JSON.stringify(value));
const REASONS = [
  'stopped',
  'disconnect-stop',
  'crash',
  'load-failed',
  'save-refused',
  'end',
] as const;

/** Une partie en cours, puis arrêtée pour cette raison. */
function ended(reason: (typeof REASONS)[number]): HostSession[] {
  const inputs: SessionInput[] = [
    { type: 'open', game },
    { type: 'join' },
    { type: 'ready', seat: 'host', ready: true },
    { type: 'tick' },
    { type: 'loaded', seat: 'host' },
    { type: 'loaded', seat: 'guest' },
    { type: 'pause', seat: 'guest' },
    { type: 'link', up: false },
    { type: 'link', up: true },
    { type: 'stop', seat: 'host', reason },
    {
      type: 'summary',
      matchId: 'partie-1',
      summary: { outcome: null, stats: [{ label: 'Jours', value: '4' }], progress: 0.5 },
    },
  ];
  const states: HostSession[] = [];
  let state = EMPTY_SESSION;
  for (const [index, input] of inputs.entries()) {
    state = reduceSession(state, input, index * 5000, tools);
    states.push(state);
  }
  return states;
}

describe('un Duo 0.4.0 en face comprend tout ce que celui-ci envoie', () => {
  for (const reason of REASONS)
    it(`partie arrêtée, raison « ${reason} »`, () => {
      const states = ended(reason);
      expect(states.at(-1)?.lastEnd?.reason).toBe(reason);
      for (const state of states) {
        const wire = json(sessionToWire(state));
        expect(v.safeParse(published.HostSessionSchema, wire).success).toBe(true);
        // Et ce Duo-ci retrouve la vraie raison.
        expect(json(v.parse(HostSessionSchema, wire))).toEqual(json(state));
      }
      const wire = json(intentToWire({ type: 'stop', reason }));
      expect(v.safeParse(published.GuestIntentSchema, wire).success).toBe(true);
      expect(v.parse(GuestIntentSchema, wire)).toEqual({ type: 'stop', reason });
    });

  it('sur la vraie liaison: arrêt pendant une coupure, tout ce qui part est lisible', async () => {
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, b] };
    await together(net, a, b);
    const sent: { type: string; body: Record<string, unknown> }[] = [];
    for (const machine of [a, b]) {
      const link = (
        machine.liaison as unknown as {
          link: { sendApp(type: string, body: Record<string, unknown>): boolean };
        }
      ).link;
      const send = link.sendApp.bind(link);
      link.sendApp = (type, body) => {
        sent.push({ type, body: json(body) as Record<string, unknown> });
        return send(type, body);
      };
    }
    await openSalon(net, a, b);
    await play(net, a, b);
    /** Le lien tombe, `stopper` arrête la partie de son côté, puis le lien revient. */
    const stopWhileCut = async (stopper: Machine): Promise<void> => {
      net.cut('192.168.1.10', '192.168.1.20');
      await until(net, 'coupure vue', () =>
        [a, b].every((machine) => machine.state().match?.phase === 'link-lost'),
      );
      await stopper.platform.handleIntent('match:stop', null);
      await until(net, 'arrêtée ici', () => stopper.state().match === null);
      net.restore('192.168.1.10', '192.168.1.20');
    };
    await stopWhileCut(b);
    await until(net, 'fin', () => a.state().match === null && b.state().match === null);
    // L'invité est rentré à l'accueil: il rejoint.
    await until(net, 'invitation', () => b.state().invitation !== null);
    await b.platform.handleIntent('salon:join', null);
    await until(net, 'revenu', () => a.state().salon?.peerSeat === 'joined');
    await play(net, a, b);
    await stopWhileCut(a);
    await until(net, 'fin', () => a.state().match === null && b.state().match === null);
    await settle(net, 300);
    const read = { session: published.HostSessionSchema, intent: published.GuestIntentSchema };
    const kinds = new Set<string>();
    for (const { type, body } of sent) {
      if (type !== 'session' && type !== 'intent') continue;
      kinds.add(type);
      expect(v.safeParse(read[type], body[type]).success, JSON.stringify(body)).toBe(true);
    }
    expect([...kinds].sort()).toEqual(['intent', 'session']);
    expect(b.journal.map((line) => line.event)).not.toContain('salon-invalide');
    expect((await b.history.all('jeu-essai'))[0]?.reason).toBe('disconnect-stop');
  });

  it('messages « save »: ignorés sans erreur, et le salon qui les entoure se lit', async () => {
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, b] };
    const sent: { type: string; body: Record<string, unknown> }[] = [];
    for (const machine of [a, b]) {
      const send = machine.liaison.sendSave.bind(machine.liaison);
      machine.liaison.sendSave = (message) => {
        sent.push({ type: 'save', body: json(message) as Record<string, unknown> });
        return send(message);
      };
    }
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.liaison.stopMatch('stopped');
    await until(net, 'fin', () => a.state().match === null && b.state().match === null);
    await settle(net, 300);
    expect(new Set(sent.map(({ body }) => body.k)).size).toBeGreaterThan(2);
    const old: Reception = { warnings: [], applied: [] };
    for (const { type, body } of sent) onApp(type, body, old);
    expect(old).toEqual({ warnings: [], applied: [] });
    // Le même récepteur lit bien ce qu'il connaît: le silence plus haut n'est pas le sien.
    onApp('intent', { intent: intentToWire({ type: 'join' }) }, old);
    expect(old).toEqual({ warnings: [], applied: ['intent'] });
  });
});
