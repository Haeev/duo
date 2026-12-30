// Pont 1.3 (ADR 0030): réglages gardés par le jeu (C26), échecs d'écriture jamais muets (C18),
// refus d'une sauvegarde (C17), et le repli face à un Duo plus ancien.
import type { GameMessage, InitMessage, PlatformMessage } from '@duo/protocol';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connect, type DuoContext, type HostContext } from '../src/index';

const manifest = {
  schema: 1,
  id: 'essai-gardes',
  name: 'Essai',
  version: '1.0.0',
  sdk: '1.0',
  view: '3d',
  engine: 'three',
  mode: 'coop',
  play: 'session',
  durationMinutes: [10, 60],
  network: 'host-authority',
  entry: 'index.html',
  thumbnail: 'v.png',
  description: 'Essai.',
  whatsNew: '',
  actions: [{ id: 'act', label: 'Agir', keys: ['Space'] }],
  saves: { slots: 1, maxBytes: 64, moments: ['auto', 'exit'], autosaveSeconds: 300 },
  credits: null,
};

function init(role: 'host' | 'guest', more: Partial<InitMessage> = {}): InitMessage {
  return {
    type: 'init',
    bridge: '1.3',
    matchId: 'partie-1',
    role,
    localPlayerId: role === 'host' ? 'a' : 'b',
    players: [
      { id: 'a', role: 'host', name: 'Alex', color: 'orb', colorHex: '#5CE1E6', local: false },
      { id: 'b', role: 'guest', name: 'Sacha', color: 'sun', colorHex: '#FC663F', local: false },
    ],
    seed: 1,
    game: { id: 'essai-gardes', version: '1.0.0' },
    settings: {
      volumes: { master: 1, music: 1, effects: 1, interface: 1 },
      uiScale: 1,
      reducedMotion: false,
      bindings: {},
    },
    saveSlot: role === 'host' ? 1 : null,
    save: null,
    clockOffsetMs: 0,
    ...more,
  };
}

const opened: { duo: DuoContext; port: MessagePort }[] = [];
afterEach(() => {
  for (const { duo, port } of opened.splice(0)) {
    duo.dispose();
    port.close();
  }
});

async function open(message: InitMessage) {
  const channel = new MessageChannel();
  const received: GameMessage[] = [];
  channel.port1.onmessage = (event: MessageEvent<GameMessage>) => {
    received.push(event.data);
    if (event.data.type === 'hello') channel.port1.postMessage(message);
  };
  const duo = await connect({ manifest, port: channel.port2, timeoutMs: 2000 });
  opened.push({ duo, port: channel.port1 });
  const send = (out: PlatformMessage): void => {
    channel.port1.postMessage(out);
  };
  const last = <T extends GameMessage['type']>(type: T) =>
    received.findLast((m): m is Extract<GameMessage, { type: T }> => m.type === type);
  return { duo, received, send, last };
}

function asHost(duo: DuoContext): HostContext {
  if (duo.role !== 'host') throw new Error('hôte attendu');
  return duo;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('réglages gardés par le jeu (C26)', () => {
  it('relit ceux de la dernière partie et renvoie chaque changement, invité compris', async () => {
    const { duo, received, last } = await open(
      init('guest', { storage: { 'jeu.reglages': '{"volume":40}' } }),
    );
    expect(duo.storage.durable).toBe(true);
    expect(duo.storage.getItem('jeu.reglages')).toBe('{"volume":40}');
    expect(duo.storage.getItem('absent')).toBeNull();
    // Un curseur glissé: plusieurs valeurs dans le même tour, un seul message, le dernier état.
    for (const volume of [41, 42, 43]) duo.storage.setItem('jeu.reglages', `{"volume":${volume}}`);
    duo.storage.setItem('jeu.qualite', 'basse');
    expect(duo.storage.getItem('jeu.reglages')).toBe('{"volume":43}');
    await settle();
    expect(received.filter((m) => m.type === 'storageWrite')).toHaveLength(1);
    expect(last('storageWrite')?.entries).toEqual({
      'jeu.reglages': '{"volume":43}',
      'jeu.qualite': 'basse',
    });
    duo.storage.removeItem('jeu.qualite');
    await settle();
    expect(last('storageWrite')?.entries).toEqual({ 'jeu.reglages': '{"volume":43}' });
  });

  it('refuse de dépasser les limites sans rien perdre', async () => {
    const { duo, received } = await open(init('host', { storage: { a: '1' } }));
    expect(() => {
      duo.storage.setItem('gros', 'é'.repeat(40_000));
    }).toThrow(RangeError);
    expect(duo.storage.getItem('gros')).toBeNull();
    expect(duo.storage.getItem('a')).toBe('1');
    await settle();
    expect(received.some((m) => m.type === 'storageWrite')).toBe(false);
  });

  it('face à Duo 0.4 (pont 1.1): les réglages valent pour la partie, aucun message inconnu', async () => {
    const { duo, received } = await open(init('host', { bridge: '1.1' }));
    expect(duo.storage.durable).toBe(false);
    duo.storage.setItem('a', '1');
    expect(duo.storage.getItem('a')).toBe('1');
    await settle();
    expect(received.some((m) => m.type === 'storageWrite')).toBe(false);
  });
});

describe('échec d’écriture (C18)', () => {
  it('trop grosse ou impossible à fabriquer: Duo et le jeu l’apprennent', async () => {
    const { duo, send, last } = await open(init('host'));
    const host = asHost(duo);
    const failures: string[] = [];
    host.saves.onFailure((failure) => failures.push(`${failure.moment}:${failure.status}`));
    host.saves.provide(() => ({ label: 'gros', dataSchema: 1, data: 'x'.repeat(200) }));
    send({ type: 'saveRequest', moment: 'auto' });
    await vi.waitFor(() => {
      expect(last('saveFailed')).toEqual({
        type: 'saveFailed',
        moment: 'auto',
        status: 'too-large',
      });
    });
    host.saves.provide(() => {
      throw new Error('boum');
    });
    send({ type: 'saveRequest', moment: 'exit' });
    await vi.waitFor(() => {
      expect(last('saveFailed')?.status).toBe('write-error');
    });
    expect(failures).toEqual(['auto:too-large', 'exit:write-error']);
  });

  it('refusée par la plateforme: le jeu l’apprend, Duo le sait déjà', async () => {
    const { duo, send, received, last } = await open(init('host', { bridge: '1.1' }));
    const host = asHost(duo);
    expect(host.saves.guarded).toBe(false);
    const failures: string[] = [];
    host.saves.onFailure((failure) => failures.push(failure.status));
    const written = host.saves.write('auto', { label: 'a', dataSchema: 1, data: 1 });
    await vi.waitFor(() => {
      expect(last('saveWrite')).toBeDefined();
    });
    send({
      type: 'saveResult',
      requestId: last('saveWrite')?.requestId ?? 0,
      status: 'write-error',
    });
    expect(await written).toBe('write-error');
    expect(failures).toEqual(['write-error']);
    expect(received.some((m) => m.type === 'saveFailed')).toBe(false);
  });
});

describe('sauvegarde que le jeu ne peut pas reprendre (C17)', () => {
  it('Duo 1.3: refusée à la plateforme; Duo plus ancien: le jeu décide seul', async () => {
    const recent = await open(init('host'));
    expect(asHost(recent.duo).saves.refuse('Format inconnu.')).toBe(true);
    await vi.waitFor(() => {
      expect(recent.last('saveRefused')?.message).toBe('Format inconnu.');
    });
    const old = await open(init('host', { bridge: '1.2' }));
    expect(asHost(old.duo).saves.refuse('Format inconnu.')).toBe(false);
    await settle();
    expect(old.received.some((m) => m.type === 'saveRefused')).toBe(false);
  });

  it('HR07: un contenu qui n’est pas du JSON est refusé, pas pris pour une partie neuve', async () => {
    const save = {
      slot: 1,
      label: 'Jour 3',
      dataSchema: 1,
      gameVersion: '1.0.0',
      data: new Uint8Array(new TextEncoder().encode('{"tronq')).buffer,
    };
    const recent = await open(init('host', { save, storage: {} }));
    await settle();
    expect(recent.last('saveRefused')?.message).toContain('abîmée');
    expect(asHost(recent.duo).saves.loaded).toBeNull();
    const old = await open(init('host', { bridge: '1.2', save }));
    await settle();
    expect(old.last('saveRefused')).toBeUndefined();
  });
});

describe('résumé de la séance avec chaque sauvegarde (HR13)', () => {
  it('pont 1.3: part juste avant elle; pont 1.2: jamais, son schéma le refuserait', async () => {
    const snapshot = { label: 'Jour 3', dataSchema: 1, data: { jour: 3 } };
    for (const bridge of ['1.3', '1.2']) {
      const { duo, received } = await open(init('host', { bridge }));
      asHost(duo).results.provideSummary(() => ({
        progress: 0.4,
        stats: [{ label: 'Jours vécus', value: '3' }],
      }));
      void asHost(duo).saves.write('auto', snapshot);
      await settle();
      const kinds = received
        .map((m) => m.type)
        .filter((type) => type === 'sessionProgress' || type === 'saveWrite');
      expect(kinds).toEqual(bridge === '1.3' ? ['sessionProgress', 'saveWrite'] : ['saveWrite']);
      if (bridge === '1.3')
        expect(received.find((m) => m.type === 'sessionProgress')).toEqual({
          type: 'sessionProgress',
          progress: 0.4,
          stats: [{ label: 'Jours vécus', value: '3' }],
        });
    }
  });

  it('l’invité sait si son Duo porte les avis de sauvegarde', async () => {
    for (const [bridge, expected] of [
      ['1.1', false],
      ['1.3', true],
    ] as const) {
      const { duo } = await open(init('guest', { bridge }));
      expect(duo.role === 'guest' && duo.savesGuarded).toBe(expected);
    }
  });
});

describe('le poids d’une sauvegarde (`weighed`)', () => {
  const snapshot = { label: 'Jour 3', dataSchema: 1, data: { nom: 'Élise' } };
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot.data)).byteLength;

  it('dit les octets de chaque écriture, demandée par le jeu ou par Duo, même refusée', async () => {
    const { duo, send, last } = await open(init('host'));
    const told: number[] = [];
    const weighed = (n: number): void => void told.push(n);
    void asHost(duo).saves.write('auto', { ...snapshot, weighed });
    expect(told).toEqual([bytes]);
    asHost(duo).saves.provide(() => ({ ...snapshot, weighed }));
    send({ type: 'saveRequest', moment: 'exit' });
    await settle();
    expect(told).toEqual([bytes, bytes]);
    expect(last('saveWrite')?.moment).toBe('exit');
    const heavy = { ...snapshot, data: 'x'.repeat(100), weighed };
    expect(await asHost(duo).saves.write('auto', heavy)).toBe('too-large');
    expect(told.at(-1)).toBe(102);
  });

  it('rien ne change pour Duo: le même message part, avec ou sans lui', async () => {
    const messages: unknown[] = [];
    for (const more of [{}, { weighed: () => undefined }]) {
      const { duo, last } = await open(init('host'));
      void asHost(duo).saves.write('auto', { ...snapshot, ...more });
      await settle();
      const sent = last('saveWrite');
      expect(sent).toBeDefined();
      messages.push(sent);
    }
    expect(messages[1]).toEqual(messages[0]);
  });

  it('un rappel qui lève n’empêche ni la sauvegarde ni la sortie, et le journal le dit', async () => {
    const { duo, send, received, last } = await open(init('host'));
    const stopped = vi.fn();
    duo.on('stop', stopped);
    const weighed = (): void => {
      throw new Error('rappel cassé');
    };
    const written = asHost(duo).saves.write('auto', { ...snapshot, weighed });
    await settle();
    const first = last('saveWrite');
    if (first === undefined) throw new Error('rien d’écrit');
    send({ type: 'saveResult', requestId: first.requestId, status: 'ok' });
    expect(await written).toBe('ok');
    asHost(duo).saves.provide(() => ({ ...snapshot, weighed }));
    // Une partie prête: en plein chargement, la sortie n'écrit rien.
    void duo.ready();
    send({ type: 'stop', reason: 'quit', save: true });
    await settle();
    const exit = last('saveWrite');
    if (exit?.moment !== 'exit') throw new Error('pas de sauvegarde de sortie');
    send({ type: 'saveResult', requestId: exit.requestId, status: 'ok' });
    await settle();
    expect(last('sessionEnd')).toBeDefined();
    expect(stopped).toHaveBeenCalledTimes(1);
    const told = received.filter((m) => m.type === 'log' && m.message.includes('weighed'));
    expect(told).toHaveLength(2);
  });
});

describe('la sortie va au bout, même si le jeu lève une erreur', () => {
  const snapshot = { label: 'Jour 3', dataSchema: 1, data: { jour: 3 } };
  const boom = (): never => {
    throw new Error('cassé');
  };

  /** Une partie prête, puis arrêtée; Duo répond `status` à la sauvegarde de sortie. */
  async function leave(setup: (host: HostContext) => void, status: 'ok' | 'write-error' = 'ok') {
    const { duo, send, last, received } = await open(init('host'));
    const failed = vi.fn();
    setup(asHost(duo));
    asHost(duo).saves.onFailure(failed);
    const stopped = vi.fn();
    duo.on('stop', stopped);
    void duo.ready();
    send({ type: 'stop', reason: 'quit', save: true });
    await settle();
    const exit = last('saveWrite');
    if (exit !== undefined) {
      send({ type: 'saveResult', requestId: exit.requestId, status });
      await settle();
    }
    const logged = received.flatMap((m) =>
      m.type === 'log' && m.level === 'error' ? [m.message] : [],
    );
    return { failed, stopped, logged, ended: last('sessionEnd'), told: last('saveFailed') };
  }

  it.each([
    ['trop lourde', { ...snapshot, data: 'x'.repeat(100) }, 'ok', 'too-large'],
    ['refusée par le disque', snapshot, 'write-error', 'write-error'],
  ] as const)('écouteur d’échec qui lève, sauvegarde %s', async (_, data, answer, status) => {
    const out = await leave(({ saves }) => {
      saves.onFailure(boom);
      saves.provide(() => data);
    }, answer);
    expect(out.ended).toBeDefined();
    expect(out.stopped).toHaveBeenCalledTimes(1);
    expect(out.failed).toHaveBeenCalledWith({ moment: 'exit', status });
    expect(out.logged.join()).toContain('écouteur d’échec');
  });

  it('écouteur d’échec et fournisseur qui lèvent tous les deux', async () => {
    const out = await leave(({ saves }) => {
      saves.onFailure(boom);
      saves.provide(boom);
    });
    expect(out.ended).toBeDefined();
    expect(out.stopped).toHaveBeenCalledTimes(1);
    expect(out.failed).toHaveBeenCalledWith({ moment: 'exit', status: 'write-error' });
  });

  it('instantané sans libellé: l’échec se dit, la sortie se fait', async () => {
    const out = await leave(({ saves }) => {
      saves.provide(() => ({ ...snapshot, label: undefined }) as never);
    });
    expect(out.ended).toBeDefined();
    expect(out.stopped).toHaveBeenCalledTimes(1);
    expect(out.failed).toHaveBeenCalledWith({ moment: 'exit', status: 'write-error' });
    expect(out.told).toMatchObject({ moment: 'exit', status: 'write-error' });
  });

  it('un écouteur de `stop` qui lève n’empêche pas les suivants', async () => {
    const out = await leave((host) => {
      host.saves.provide(() => snapshot);
      host.on('stop', boom);
    });
    expect(out.stopped).toHaveBeenCalledTimes(1);
    expect(out.logged.join()).toContain('stop');
  });
});
