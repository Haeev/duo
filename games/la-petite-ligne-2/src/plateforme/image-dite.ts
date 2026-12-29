/**
 * Ce que cette machine dit à l'hôte de son image (intention `picture`, `simulation/voyage/noir.ts`):
 * un message quand elle passe au noir ou revient, un autre quand on change de lieu ou de moment du
 * voyage au noir (l'hôte y a tout oublié). Éclairée depuis le début, elle ne dit rien.
 */
import type { ReadonlyWorld } from '../etat/monde';
import type { Intent } from '../simulation/noyau/entrees';

export interface PictureTeller {
  /** Une fois par pas; `world` nul: rien à dire, l'hôte ne nous connaît pas encore. */
  step(world: ReadonlyWorld | null, dark: boolean): void;
  /**
   * Reprise après une pause: l'hôte a pu oublier ce noir, ou l'apprendre après coup (message en
   * route à l'arrêt). L'état présent est redit, quel qu'il soit.
   */
  readonly resync: () => void;
}

export function createPictureTeller(send: (intent: Intent) => void): PictureTeller {
  /** Moment du noir déjà dit (`''`: éclairée), `null`: à redire. */
  let told: string | null = '';
  return {
    step(world, dark) {
      if (world === null) return;
      const { place, phase } = world.common;
      const now = dark ? `${place}|${phase === 'travel' ? 'trajet' : 'lieu'}` : '';
      if (now === told) return;
      told = now;
      send({ type: 'picture', ready: !dark });
    },
    resync: () => {
      told = null;
    },
  };
}
