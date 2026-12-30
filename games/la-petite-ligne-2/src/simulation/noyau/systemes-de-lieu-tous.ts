/**
 * Tous les systèmes de lieu d'un coup, sans attente: pour l'Atelier, les pages de démonstration et
 * les tests, qui lisent toutes les fiches ensemble. Le jeu ne l'importe jamais: il les chargerait
 * tous au démarrage.
 */
import * as foule from '../foule/moteur';
import { crowdSystem } from '../foule/porte';
import * as service from '../service/moteur';
import { restaurant } from '../service/porte';
import * as tramway from '../tramway/moteur';
import { tram } from '../tramway/porte';

crowdSystem.provide(foule);
tram.provide(tramway);
restaurant.provide(service);
