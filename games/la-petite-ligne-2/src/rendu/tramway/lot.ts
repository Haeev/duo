/**
 * Le lot du rendu du tramway (`index.ts` le demande). `TramLayer` pose les rames dans la rue;
 * `CrowdYield` retient les passants au bord de la voie; `RideScene` montre la ville par les vitres
 * entre deux quartiers.
 */
export { rideAhead, rideMoment } from './moment';
export { CrowdYield } from './passants';
export { TramLayer, type TramStats } from './rames';
export { RideScene } from './voyage-scene';
