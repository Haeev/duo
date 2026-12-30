// C17 et C18 (audit du 28 décembre 2026), côté jeu: une sauvegarde refusée n'est jamais remplacée
// par une partie neuve, et une écriture qui échoue ne reste pas muette, que Duo sache le dire
// (pont 1.3) ou non (Duo 0.4, déjà installé chez les joueurs).
import { createMemoryStore, startLocalDuo } from '@duo/sdk-dev';
import type { HostContext } from '@duo/sdk';
import { describe, expect, it, vi } from 'vitest';
import manifest from '../duo-game.json';
import type { GameAction } from '../src/actions';
import { DATA_SCHEMA } from '../src/etat/monde';
import { createSaveNotice } from '../src/sauvegarde/avis';
import { createSaveTrigger } from '../src/sauvegarde/declencheur';
import { createSession, type SessionAlert } from '../src/session';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { gameContent } from './aides';
import { createVirtualLink } from './aides-reseau';

const content = gameContent();
type Host = HostContext<GameAction>;

async function damagedStore() {
  const store = createMemoryStore();
  await store.write(manifest.id, {
    slot: 1,
    label: 'Aubrune, jour 40',
    dataSchema: DATA_SCHEMA,
    gameVersion: '0.24.0',
    moment: 'exit',
    savedAt: '2026-12-27T20:00:00.000Z',
    data: '{"schema":2,"abime":true}',
  });
  return store;
}

/** Le contexte réel, dont les sauvegardes se comportent comme devant un Duo 0.4. */
function facingOldDuo(duo: Host): Host {
  return new Proxy(duo, {
    get: (target, key) =>
      key === 'saves'
        ? { ...target.saves, guarded: false, refuse: () => false }
        : (Reflect.get(target, key) as unknown),
  });
}

function guestOnOldDuo<T extends object>(duo: T): T {
  return new Proxy(duo, {
    get: (target, key) => (key === 'savesGuarded' ? false : (Reflect.get(target, key) as unknown)),
  });
}

function hostOf(duo: { hostGame: unknown }): Host {
  return duo.hostGame as Host;
}

describe('sauvegarde refusée (C17)', () => {
  it('Duo 1.3: rendue à la plateforme, rien ne démarre ni ne s’écrit', async () => {
    const store = await damagedStore();
    const duo = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
    try {
      const refuse = vi.spyOn(hostOf(duo).saves, 'refuse');
      const provide = vi.spyOn(hostOf(duo).saves, 'provide');
      const host = createSession({ duo: duo.hostGame, content });
      expect(refuse).toHaveBeenCalledWith(expect.stringContaining('abîmée'));
      expect(refuse).toHaveReturnedWith(true);
      expect(host.blocked()).toBe(true);
      // Sans fournisseur, ni la sauvegarde périodique, ni celle de pause ou de sortie ne partent.
      expect(provide).not.toHaveBeenCalled();
      expect(await host.saveNow()).toBe('refused');
      host.dispose();
    } finally {
      duo.dispose();
    }
    expect((await store.read(manifest.id, 1))?.label).toBe('Aubrune, jour 40');
  });

  it('Duo 0.4: partie neuve annoncée comme non enregistrée, l’ancienne reste intacte', async () => {
    const store = await damagedStore();
    const duo = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
    try {
      const provide = vi.spyOn(hostOf(duo).saves, 'provide');
      const host = createSession({ duo: facingOldDuo(hostOf(duo)), content });
      expect(host.blocked()).toBe(false);
      expect(host.notice?.message).toMatch(/abîmée.*ne sera pas enregistrée/);
      expect(provide).not.toHaveBeenCalled();
      expect(await host.saveNow()).toBe('refused');
      host.dispose();
    } finally {
      duo.dispose();
    }
    expect((await store.read(manifest.id, 1))?.label).toBe('Aubrune, jour 40');
  });
});

describe('Duo 0.4, séance non enregistrée (HR09)', () => {
  it('le dit aux deux joueurs, jusqu’à un clic, et le redit à chaque pause', async () => {
    const duo = await startLocalDuo<GameAction>({
      manifest,
      seed: 5,
      store: await damagedStore(),
    });
    try {
      const host = createSession({ duo: facingOldDuo(hostOf(duo)), content });
      const guest = createSession({ duo: duo.guestGame, content });
      const seen: [string[], string[]] = [[], []];
      host.onAlert((alert) => seen[0].push(`${alert.kind}: ${alert.text}`));
      guest.onAlert((alert) => seen[1].push(`${alert.kind}: ${alert.text}`));
      await duo.start();
      await vi.waitFor(() => {
        expect(seen.map((alerts) => alerts.length)).toEqual([1, 1]);
      });
      for (const [alert] of seen) expect(alert).toMatch(/^save: .*ne s’enregistre pas/);
      duo.host.pause();
      await vi.waitFor(() => {
        expect(seen.map((alerts) => alerts.length)).toEqual([2, 2]);
      });
      host.dispose();
      guest.dispose();
    } finally {
      duo.dispose();
    }
  });
});

describe('écriture en échec (C18)', () => {
  async function alertsWith(old: boolean): Promise<SessionAlert[]> {
    const store = createMemoryStore();
    store.write = () => Promise.reject(new Error('disque plein'));
    const duo = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
    const alerts: SessionAlert[] = [];
    try {
      const context = old ? facingOldDuo(hostOf(duo)) : duo.hostGame;
      const host = createSession({ duo: context, content });
      host.onAlert((alert) => alerts.push(alert));
      expect(await host.saveNow()).toBe('write-error');
      host.dispose();
    } finally {
      duo.dispose();
    }
    return alerts;
  }

  it('Duo 0.4: le jeu le dit lui-même à l’écran', async () => {
    expect(await alertsWith(true)).toEqual([
      { kind: 'save', text: expect.stringContaining('n’a pas pu être écrite') as unknown },
    ]);
  });

  it('Duo 0.4: un nouvel échec après une écriture réussie est redit (HR22)', async () => {
    const store = createMemoryStore();
    const write = store.write.bind(store);
    let broken = true;
    store.write = (...args) =>
      broken ? Promise.reject(new Error('disque plein')) : write(...args);
    const duo = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
    try {
      const alerts: SessionAlert[] = [];
      const host = createSession({ duo: facingOldDuo(hostOf(duo)), content });
      host.onAlert((alert) => alerts.push(alert));
      expect(await host.saveNow()).toBe('write-error');
      broken = false;
      expect(await host.saveNow()).toBe('ok');
      expect(alerts).toHaveLength(1);
      broken = true;
      expect(await host.saveNow()).toBe('write-error');
      expect(alerts).toHaveLength(2);
      host.dispose();
    } finally {
      duo.dispose();
    }
  });

  // HB01: un Duo 0.4 ne porte pas l'avis de l'autre, quelle que soit sa place.
  for (const [who, oldHost, oldGuest, seenByGuest] of [
    ['hôte ancien', true, false, 1],
    ['invité ancien', false, true, 1],
    ['deux anciens', true, true, 1],
    ['deux neufs: Duo le dit déjà', false, false, 0],
  ] as const)
    it(`échec d’écriture dit à l’invité: ${who}`, async () => {
      const store = createMemoryStore();
      store.write = () => Promise.reject(new Error('disque plein'));
      const duo = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
      try {
        const host = createSession({
          duo: oldHost ? facingOldDuo(hostOf(duo)) : duo.hostGame,
          content,
        });
        const guest = createSession({
          duo: oldGuest ? guestOnOldDuo(duo.guestGame) : duo.guestGame,
          content,
        });
        const heard: string[] = [];
        guest.onAlert((alert) => heard.push(alert.text));
        const mine: string[] = [];
        host.onAlert((alert) => mine.push(alert.text));
        await duo.start();
        expect(await host.saveNow()).toBe('write-error');
        if (seenByGuest > 0)
          await vi.waitFor(() => {
            expect(heard).toHaveLength(1);
          });
        else await new Promise((resolve) => setTimeout(resolve, 200));
        expect(heard).toHaveLength(seenByGuest);
        for (const text of heard) {
          expect(text).toContain('chez l’hôte');
          expect(text).not.toContain('cet ordinateur');
        }
        expect(mine).toHaveLength(oldHost ? 1 : 0);
        host.dispose();
        guest.dispose();
      } finally {
        duo.dispose();
      }
    });

  it('Duo 1.3: Duo le dit, le jeu ne le répète pas', async () => {
    expect(await alertsWith(false)).toEqual([]);
  });

  it('HY10: le jeu n’arrive pas à la préparer: dit aux deux, sans accuser le disque', async () => {
    const duo = await startLocalDuo<GameAction>({ manifest, seed: 5 });
    try {
      const host = createSession({ duo: duo.hostGame, content });
      const guest = createSession({ duo: duo.guestGame, content });
      const seen: [string[], string[]] = [[], []];
      host.onAlert((alert) => seen[0].push(alert.text));
      guest.onAlert((alert) => seen[1].push(alert.text));
      await duo.start();
      const world = host.view.world();
      if (world === null) throw new Error('monde absent');
      Object.defineProperty(world, 'minutes', {
        get: () => {
          throw new Error('état impossible à résumer');
        },
      });
      expect(await host.saveNow()).toBe('write-error');
      await vi.waitFor(() => {
        expect(seen.map((alerts) => alerts.length)).toEqual([1, 1]);
      });
      for (const [text] of seen) {
        expect(text).toContain('préparer la sauvegarde');
        expect(text).not.toContain('disque');
      }
      host.dispose();
      guest.dispose();
    } finally {
      duo.dispose();
    }
  });

  it('un instantané qui lève une erreur est signalé, pas seulement journalisé', async () => {
    const failed = vi.fn();
    const trigger = createSaveTrigger({
      target: { write: () => Promise.resolve('ok') },
      snapshot: () => {
        throw new Error('boum');
      },
      warn: () => undefined,
      failed,
    });
    expect(await trigger.saveNow()).toBe('write-error');
    expect(failed).toHaveBeenCalledTimes(1);
  });
});

describe('ordinateur de l’invité remplacé (HE03)', () => {
  it('même prénom: les deux lisent que le personnage est à recréer', async () => {
    const store = createMemoryStore();
    const first = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
    const session = createSession({ duo: first.hostGame, content });
    const world = session.view.world();
    if (world === null) throw new Error('monde absent');
    // Même personne, identifiant de machine changé.
    (world.players[1] as { member: string }).member = 'ancien-ordinateur';
    expect(await session.saveNow()).toBe('ok');
    session.dispose();
    first.dispose();

    const duo = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
    try {
      const host = createSession({ duo: duo.hostGame, content });
      const guest = createSession({ duo: duo.guestGame, content });
      const seen: string[] = [];
      guest.onAlert((alert) => seen.push(alert.text));
      expect(host.notice?.message).toMatch(/nouvel ordinateur.*à recréer/);
      await duo.start();
      await vi.waitFor(() => {
        expect(seen).toEqual([host.notice?.message]);
      });
      host.dispose();
      guest.dispose();
    } finally {
      duo.dispose();
    }
  });
});

describe('un avis qui échoue n’arrête jamais les sauvegardes (JC01, JC04)', () => {
  const dawn: GameEvent = { type: 'day_started', day: 2, slept: false };
  const boom = (): never => {
    throw new Error('avis cassé');
  };

  it.each([
    ['le disque refuse, le journal lève', 'write-error', { warn: boom }],
    ['trop lourde, le journal lève', 'too-large', { warn: boom }],
    ['l’écriture rejette, le journal et le bandeau lèvent', 'reject', { warn: boom, failed: boom }],
    ['l’instantané échoue, le bandeau lève', 'snapshot', { failed: boom }],
  ] as const)('%s: l’aube suivante s’écrit quand même', async (_, how, notices) => {
    let broken = true;
    const written: string[] = [];
    const deferred: (() => void)[] = [];
    const trigger = createSaveTrigger({
      target: {
        write: (moment) => {
          if (!broken) {
            written.push(moment);
            return Promise.resolve('ok');
          }
          if (how === 'reject') return Promise.reject(new Error('liaison'));
          return Promise.resolve(how === 'snapshot' ? 'ok' : how);
        },
      },
      snapshot: () => {
        if (broken && how === 'snapshot') throw new Error('instantané');
        return { label: 'Jour 2', dataSchema: 1, data: {} };
      },
      warn: () => undefined,
      ...notices,
      defer: (run) => deferred.push(run),
    });
    const wake = async (): Promise<void> => {
      trigger.notify([dawn]);
      deferred.shift()?.();
      await trigger.idle();
    };
    await wake();
    // À la demande: un statut, jamais une promesse rejetée; et le vrai, pas un autre.
    expect(await trigger.saveNow()).toBe(
      how === 'reject' || how === 'snapshot' ? 'write-error' : how,
    );
    broken = false;
    await wake();
    expect(written).toEqual(['auto']);
    trigger.dispose();
  });

  it('le bandeau de l’hôte casse: l’échec d’écriture se dit quand même à l’invité', async () => {
    const store = createMemoryStore();
    store.write = () => Promise.reject(new Error('disque plein'));
    const duo = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
    try {
      const host = createSession({ duo: facingOldDuo(hostOf(duo)), content });
      const guest = createSession({ duo: duo.guestGame, content });
      host.onAlert(boom);
      const heard: string[] = [];
      guest.onAlert((alert) => heard.push(alert.text));
      await duo.start();
      await host.saveNow();
      await vi.waitFor(() => {
        expect(heard).toEqual([expect.stringContaining('chez l’hôte')]);
      });
      host.dispose();
      guest.dispose();
    } finally {
      duo.dispose();
    }
  });

  it('le bandeau de l’hôte casse: les autres avis passent aussi', () => {
    const link = createVirtualLink({ latencyMs: 0, jitterMs: 0, lossPercent: 0 }, 1, () => 0);
    const read: string[] = [];
    createSaveNotice(link.guest, (message) => read.push(message.kind));
    const host = createSaveNotice(link.host, boom);
    for (const kind of ['heavy', 'unprepared'] as const)
      expect(() => {
        host.announce(kind);
      }).toThrow('avis cassé');
    link.deliver(1);
    expect(read).toEqual(['heavy', 'unprepared']);
  });
});
