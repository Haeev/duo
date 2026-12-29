/**
 * Volume général du son du jeu (curseur « Volume » du carnet), commun aux effets et à la musique.
 * Le moteur des effets le tient (`moteur.ts`, réglage `master`), la régie de musique le suit. Un
 * volume par sortie audio de la plateforme: l'ordre de création des deux ne compte pas.
 */
export interface GeneralVolume {
  /** De 0 à 1; 0 quand tout est coupé. */
  get(): number;
  set(value: number): void;
  /** Prévient à chaque changement; rend de quoi ne plus l'être. */
  onChange(listener: () => void): () => void;
}

const volumes = new WeakMap<object, GeneralVolume>();

export function generalVolumeOf(host: object): GeneralVolume {
  const known = volumes.get(host);
  if (known !== undefined) return known;
  let value = 1;
  const listeners = new Set<() => void>();
  const volume: GeneralVolume = {
    get: () => value,
    set(next) {
      if (next === value) return;
      value = next;
      for (const listener of listeners) listener();
    },
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  volumes.set(host, volume);
  return volume;
}
