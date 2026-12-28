/**
 * Tous les systèmes de lieu d'un coup, sans attente: pour l'Atelier, les pages de démonstration et
 * les tests, qui lisent toutes les fiches ensemble. Le jeu ne l'importe jamais: il les chargerait
 * tous au démarrage.
 */
import * as tramway from '../tramway/moteur';
import { tram } from '../tramway/porte';

tram.provide(tramway);
