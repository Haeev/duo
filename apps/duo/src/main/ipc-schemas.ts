// Schémas d'entrée des canaux de la vue plateforme (ADR 0003, point 4).
import * as v from 'valibot';
import type { IntentArgs, IntentChannel } from '../shared/ipc';
import { ProfileSchema, SettingsSchema } from './data/store';

const NoArgument = v.null();
const ShaSchema = v.pipe(v.string(), v.regex(/^[0-9a-f]{64}$/));

export const INTENT_SCHEMAS: {
  readonly [C in IntentChannel]: v.GenericSchema<unknown, IntentArgs[C]>;
} = {
  'profile:save': ProfileSchema,
  'setup:network-accept': NoArgument,
  'setup:complete': NoArgument,
  'settings:update': v.partial(SettingsSchema),
  'salon:open': v.object({ gameId: v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{1,31}$/)) }),
  'salon:close': NoArgument,
  'salon:save-choice': v.object({ choice: v.picklist(['continue', 'new']) }),
  'salon:restore-save': v.object({ id: v.pipe(v.string(), v.regex(/^[0-9a-f]{64}$/)) }),
  'salon:keep-save': v.nullable(v.object({ id: v.pipe(v.string(), v.regex(/^[0-9a-f]{64}$/)) })),
  'salon:history': v.object({ open: v.boolean() }),
  'salon:retry-saves': NoArgument,
  'salon:accept-older': NoArgument,
  'salon:await-older': NoArgument,
  'salon:choose-save': v.object({
    keep: v.picklist(['here', 'there']),
    here: v.optional(ShaSchema),
    there: v.optional(ShaSchema),
  }),
  'salon:join': NoArgument,
  'salon:leave': NoArgument,
  'salon:ready': v.object({ ready: v.boolean() }),
  'match:pause': NoArgument,
  'match:resume': NoArgument,
  'match:stop': NoArgument,
  'match:panel-close': NoArgument,
  'end:dismiss': NoArgument,
  'notice:dismiss': NoArgument,
  'toast:dismiss': v.object({ id: v.pipe(v.number(), v.safeInteger()) }),
  'pairing:accept': v.object({ code: v.pipe(v.string(), v.regex(/^\d{6}$/)) }),
  'pairing:refuse': NoArgument,
  'pairing:later': NoArgument,
  'pairing:open': NoArgument,
  'app:quit-confirm': NoArgument,
  'app:quit-cancel': NoArgument,
  'window:toggle-fullscreen': NoArgument,
  'window:set-fullscreen': v.object({ fullscreen: v.boolean() }),
  'library:install-file': NoArgument,
  'library:install-older': NoArgument,
  'library:opened': NoArgument,
  'update:retry': NoArgument,
  'update:play-anyway': v.object({ gameId: v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{1,31}$/)) }),
  'app-update:download': NoArgument,
  'app-update:later': NoArgument,
};

export type IntentCheck<C extends IntentChannel> =
  | { readonly ok: true; readonly value: IntentArgs[C] }
  | { readonly ok: false; readonly error: string };

export function checkIntent<C extends IntentChannel>(channel: C, raw: unknown): IntentCheck<C> {
  const schema = INTENT_SCHEMAS[channel] as v.GenericSchema<unknown, IntentArgs[C]>;
  const parsed = v.safeParse(schema, raw);
  if (parsed.success) return { ok: true, value: parsed.output };
  return { ok: false, error: parsed.issues.map((issue) => issue.message).join('; ') };
}
