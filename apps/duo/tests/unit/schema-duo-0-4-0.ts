// Ce que Duo 0.4.0 publié accepte sur le réseau: copie, sans retouche, des schémas de
// `apps/duo/src/main/liaison/local/wire.ts` au tag v0.4.0 (commit c0e65c35). Un état ou une
// intention que ces schémas refusent est jeté en entier par ce Duo-là. À ne pas mettre à jour.
import * as v from 'valibot';

const SeatsSchema = v.object({ host: v.boolean(), guest: v.boolean() });
const TimeSchema = v.nullable(v.number());

const SalonGameSchema = v.object({
  id: v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{1,31}$/)),
  version: v.pipe(v.string(), v.maxLength(32)),
  saveChoice: v.picklist(['continue', 'new']),
  save: v.nullable(v.object({ label: v.pipe(v.string(), v.maxLength(80)), writtenAt: v.number() })),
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
    v.object({
      matchId: v.pipe(v.string(), v.maxLength(64)),
      game: SalonGameSchema,
      reason: v.picklist(['stopped', 'crash', 'load-failed', 'end', 'guest-gone']),
      by: v.nullable(v.picklist(['host', 'guest'])),
      durationMs: v.pipe(v.number(), v.minValue(0)),
      summary: v.nullable(
        v.object({
          outcome: v.nullable(v.picklist(['success', 'failure', 'draw', 'win-host', 'win-guest'])),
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
  ),
});

export const GuestIntentSchema = v.variant('type', [
  v.object({ type: v.literal('join') }),
  v.object({ type: v.literal('leave') }),
  v.object({ type: v.literal('ready'), ready: v.boolean() }),
  v.object({ type: v.literal('loaded') }),
  v.object({ type: v.literal('pause') }),
  v.object({ type: v.literal('resume') }),
  v.object({
    type: v.literal('stop'),
    reason: v.picklist(['stopped', 'crash', 'load-failed', 'end']),
  }),
]);
