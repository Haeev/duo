// Ce que Duo 0.4.0 publié fait d'un message reçu: copie de `onApp`, dans
// `apps/duo/src/main/liaison/network-liaison.ts` au tag v0.4.0, sans l'état qu'elle change. Un type
// qu'il ne connaît pas traverse sans rien écrire au journal. À ne pas mettre à jour.
import * as v from 'valibot';
import { GuestIntentSchema, HostSessionSchema } from './schema-duo-0-4-0';

const SessionMessageSchema = v.object({ session: HostSessionSchema, sentAt: v.number() });
const IntentMessageSchema = v.object({ intent: GuestIntentSchema });

export interface Reception {
  /** Lignes de journal « warn » de ce Duo-là. */
  readonly warnings: string[];
  readonly applied: string[];
}

export function onApp(type: string, body: Readonly<Record<string, unknown>>, to: Reception): void {
  if (type === 'session') {
    const parsed = v.safeParse(SessionMessageSchema, body);
    if (!parsed.success) {
      to.warnings.push('salon-invalide');
      return;
    }
    to.applied.push(type);
    return;
  }
  if (type === 'intent') {
    const parsed = v.safeParse(IntentMessageSchema, body);
    if (!parsed.success) {
      to.warnings.push('intention-invalide');
      return;
    }
    to.applied.push(type);
  }
}
