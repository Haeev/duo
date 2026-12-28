// Tout ce que porte le type `save` de la liaison: sauvegardes et historique (ADR 0030).
import * as v from 'valibot';
import { HistoryMessageSchema } from './history-wire';
import { SaveMessageSchema } from './save-wire';

export const DuoDataMessageSchema = v.variant('k', [SaveMessageSchema, HistoryMessageSchema]);
