// Réglages gardés par le jeu sur cette machine (pont 1.3, ADR 0030): lus dans `init`, renvoyés en
// entier à la plateforme à chaque changement, une fois par tour de boucle au plus.
import { storageFits, type GameMessage, type StorageEntries } from '@duo/protocol';
import type { GameStorage } from './api';

/** Le peu de `localStorage` qui sert de repli quand Duo ne garde pas les réglages. */
type PageStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function createStorage(
  offered: StorageEntries | undefined,
  send: (message: GameMessage) => void,
  page: PageStorage | null,
): GameStorage {
  if (offered === undefined) return createPageStorage(page);
  let entries = new Map(Object.entries(offered));
  let queued = false;
  const commit = (next: Map<string, string>): void => {
    entries = next;
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      send({ type: 'storageWrite', entries: Object.fromEntries(entries) });
    });
  };
  return {
    durable: true,
    getItem: (key) => entries.get(key) ?? null,
    setItem(key, value) {
      if (entries.get(key) === value) return;
      const next = new Map(entries).set(key, value);
      if (!storageFits(Object.fromEntries(next)))
        throw new RangeError('Duo: réglages du jeu trop gros (32 clés, 64 Kio en tout)');
      commit(next);
    },
    removeItem(key) {
      if (!entries.has(key)) return;
      const next = new Map(entries);
      next.delete(key);
      commit(next);
    },
  };
}

/** Sans Duo 1.3: le stockage de la page s'il répond, sinon la mémoire de la partie. */
function createPageStorage(page: PageStorage | null): GameStorage {
  const memory = new Map<string, string>();
  const attempt = <T>(use: (storage: PageStorage) => T, otherwise: T): T => {
    if (page === null) return otherwise;
    try {
      return use(page);
    } catch {
      return otherwise;
    }
  };
  return {
    durable: false,
    getItem: (key) => memory.get(key) ?? attempt((storage) => storage.getItem(key), null),
    setItem(key, value) {
      memory.set(key, value);
      attempt((storage) => {
        storage.setItem(key, value);
      }, undefined);
    },
    removeItem(key) {
      memory.delete(key);
      attempt((storage) => {
        storage.removeItem(key);
      }, undefined);
    },
  };
}
