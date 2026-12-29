// Messages de la liaison provisoire, validés à l'arrivée (ADR 0003, point 10).
// Ce format n'est pas celui de dev-reseau (ADR 0007): il disparaît à la fusion.
import * as v from 'valibot';
import { DuoDataMessageSchema } from '../../data/duo-data-wire';
import { ProfileSchema } from '../../data/store';
import type { EndReason, HostSession, StopReason } from '../session-machine';

/**
 * Raisons que Duo 0.4.0 ne connaît pas: il jetterait tout le message, donc le salon avec. Elles
 * partent sous la raison publiée la plus proche, avec un champ facultatif qu'il ignore.
 */
const DETAILS = {
  'disconnect-stop': { reason: 'stopped', detail: 'cut' },
  'save-refused': { reason: 'load-failed', detail: 'save' },
} as const;
const DetailSchema = v.fallback(v.optional(v.picklist(['cut', 'save'])), undefined);

function told(reason: EndReason): { readonly reason: EndReason; readonly detail?: 'cut' | 'save' } {
  return reason === 'disconnect-stop' || reason === 'save-refused' ? DETAILS[reason] : { reason };
}

function understood<R extends string>(
  reason: R,
  detail: 'cut' | 'save' | undefined,
): R | keyof typeof DETAILS {
  if (reason === 'stopped' && detail === 'cut') return 'disconnect-stop';
  if (reason === 'load-failed' && detail === 'save') return 'save-refused';
  return reason;
}

const SeatsSchema = v.object({ host: v.boolean(), guest: v.boolean() });
const TimeSchema = v.nullable(v.number());

const SalonGameSchema = v.object({
  id: v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{1,31}$/)),
  version: v.pipe(v.string(), v.maxLength(32)),
  saveChoice: v.picklist(['continue', 'new']),
  save: v.nullable(v.object({ label: v.pipe(v.string(), v.maxLength(80)), writtenAt: v.number() })),
  picked: v.fallback(v.optional(v.pipe(v.number(), v.safeInteger(), v.minValue(0))), undefined),
});

export const HostSessionSchema = v.object({
  rev: v.pipe(v.number(), v.integer(), v.minValue(0)),
  salon: v.nullable(
    v.object({
      game: SalonGameSchema,
      guestJoined: v.boolean(),
      ready: SeatsSchema,
      countdownEndsAt: TimeSchema,
    }),
  ),
  match: v.nullable(
    v.object({
      matchId: v.pipe(v.string(), v.maxLength(64)),
      seed: v.pipe(v.number(), v.integer()),
      game: SalonGameSchema,
      phase: v.picklist(['loading', 'playing', 'paused', 'resuming']),
      loaded: SeatsSchema,
      pausedBy: SeatsSchema,
      resumeReady: SeatsSchema,
      resumeEndsAt: TimeSchema,
      linkLost: v.boolean(),
      playedMs: v.pipe(v.number(), v.minValue(0)),
      playingSince: TimeSchema,
    }),
  ),
  lastEnd: v.nullable(
    v.pipe(
      v.object({
        matchId: v.pipe(v.string(), v.maxLength(64)),
        game: SalonGameSchema,
        reason: v.picklist(['stopped', 'crash', 'load-failed', 'end', 'guest-gone']),
        detail: DetailSchema,
        by: v.nullable(v.picklist(['host', 'guest'])),
        durationMs: v.pipe(v.number(), v.minValue(0)),
        summary: v.nullable(
          v.object({
            outcome: v.nullable(
              v.picklist(['success', 'failure', 'draw', 'win-host', 'win-guest']),
            ),
            stats: v.pipe(
              v.array(
                v.object({
                  label: v.pipe(v.string(), v.maxLength(32)),
                  value: v.pipe(v.string(), v.maxLength(16)),
                }),
              ),
              v.maxLength(3),
              v.readonly(),
            ),
            // Duo 0.4; objet non strict: une application plus ancienne retire ce champ sans erreur.
            progress: v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(1))),
          }),
        ),
      }),
      v.transform(({ detail, ...end }) => ({ ...end, reason: understood(end.reason, detail) })),
    ),
  ),
});

/** Ce qui part sur le réseau: lisible par tous les Duo publiés. */
export function sessionToWire(session: HostSession): unknown {
  const { lastEnd } = session;
  return {
    ...session,
    lastEnd: lastEnd === null ? null : { ...lastEnd, ...told(lastEnd.reason) },
  };
}

export const GuestIntentSchema = v.variant('type', [
  v.object({ type: v.literal('join') }),
  v.object({ type: v.literal('leave') }),
  v.object({
    type: v.literal('ready'),
    ready: v.boolean(),
    seen: v.optional(
      v.object({
        picked: v.pipe(v.number(), v.integer(), v.minValue(0)),
        saveChoice: v.picklist(['continue', 'new']),
        writtenAt: v.nullable(v.number()),
      }),
    ),
  }),
  v.object({ type: v.literal('loaded') }),
  v.object({ type: v.literal('pause') }),
  v.object({ type: v.literal('resume') }),
  v.pipe(
    v.object({
      type: v.literal('stop'),
      reason: v.picklist(['stopped', 'crash', 'load-failed', 'end']),
      detail: DetailSchema,
    }),
    v.transform(({ type, reason, detail }): { type: 'stop'; reason: StopReason } => ({
      type,
      reason: understood(reason, detail),
    })),
  ),
]);

export type GuestIntent = v.InferOutput<typeof GuestIntentSchema>;

export function intentToWire(intent: GuestIntent): unknown {
  return intent.type === 'stop' ? { type: 'stop', ...told(intent.reason) } : intent;
}

export const WireSchema = v.variant('t', [
  v.object({
    t: v.literal('hello'),
    app: v.literal('duo'),
    protocol: v.literal(1),
    machineId: v.pipe(v.string(), v.uuid()),
    instanceId: v.pipe(v.string(), v.uuid()),
    appVersion: v.pipe(v.string(), v.maxLength(32)),
    profile: ProfileSchema,
  }),
  v.object({ t: v.literal('hb') }),
  v.object({ t: v.literal('profile'), profile: ProfileSchema }),
  v.object({ t: v.literal('session'), session: HostSessionSchema }),
  v.object({ t: v.literal('intent'), intent: GuestIntentSchema }),
  v.object({
    t: v.literal('game'),
    channel: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(15)),
    mode: v.picklist(['reliable', 'latest']),
    // Texte JSON produit par le SDK de l'émetteur, relayé sans être décodé (64 Kio au plus).
    data: v.pipe(v.string(), v.maxLength(65_536)),
  }),
  v.object({ t: v.literal('save'), save: DuoDataMessageSchema }),
  v.object({ t: v.literal('bye') }),
]);

export type WireMessage = v.InferOutput<typeof WireSchema>;

/** Message prêt à partir. */
export function encodeWire(message: WireMessage): string {
  if (message.t === 'session')
    return JSON.stringify({ t: 'session', session: sessionToWire(message.session) });
  if (message.t === 'intent')
    return JSON.stringify({ t: 'intent', intent: intentToWire(message.intent) });
  return JSON.stringify(message);
}

/** Une ligne JSON par message; au-delà, la connexion est fermée. */
export const MAX_LINE_BYTES = 1024 * 1024;

export function decodeWire(line: string): WireMessage | null {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return null;
  }
  const parsed = v.safeParse(WireSchema, raw);
  return parsed.success ? parsed.output : null;
}
