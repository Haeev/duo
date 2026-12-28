/**
 * La ville du voyage en tramway: ses morceaux, son déroulé et ses réglages. Un lot à part, sans
 * Three.js, chargé à l'entrée d'un lieu qui a un réseau et donné à `RideScene`.
 */
export { RideDecor, sceneryModels } from './voyage-decor';
export { clearBench } from './voyage-formes';
export { RIDE_SETTINGS } from './voyage-reglages';
export {
  cameraDepth,
  chunkAt,
  chunkUnder,
  createRideFrame,
  layerShare,
  planRide,
  quietHour,
  rideMotion,
  seeded,
  viewWidth,
  walkerShare,
  wrap,
} from './voyage-sequence';
