// Deux machines décalées se taisent ensemble (`../aides-decalage.ts`), sur quarante-cinq graines.
import { decalages } from '../aides-decalage';

decalages(Array.from({ length: 45 }, (_, i) => i + 1));
