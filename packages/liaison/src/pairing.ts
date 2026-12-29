import { createHash, createHmac } from 'node:crypto';
import * as v from 'valibot';
import { toBase64Url } from './random.ts';

/**
 * Rattachement d'une machine qui ne prouve pas la clé d'un duo, alors qu'un partenaire est déjà connu
 * (reseau.md, section 6.3). Les joueurs comparent un code sur leurs deux écrans; rien d'autre ne passe
 * avant leurs deux accords.
 */

/**
 * `known`: machine d'un partenaire connu, sans sa clé; `unknown`: jamais vue; `asked`: ici, rien n'est
 * connu, c'est l'autre qui ne nous reconnaît pas (Duo réinstallé ici).
 */
export interface PairingView {
  readonly kind: 'known' | 'unknown' | 'asked';
  readonly machine: string;
  readonly pseudo: string;
  /** Six chiffres, les mêmes des deux côtés; `null` tant que l'autre n'a pas répondu. */
  readonly code: string | null;
  readonly accepted: boolean;
  readonly peerAccepted: boolean;
  /** L'autre Duo ne répond pas à la demande: il est trop ancien pour la connaître. */
  readonly silent: boolean;
}

/** Fin d'une demande: reliés, codes déclarés différents (ici ou en face), ou l'autre est parti. */
export type PairingEnd = 'done' | 'refused' | 'gone';

export interface PairingApi {
  view(): PairingView | null;
  subscribe(listener: (view: PairingView | null, end: PairingEnd | null) => void): () => void;
  /** `code`: celui que le joueur a sous les yeux; sans effet si la demande a changé depuis. */
  accept(code: string): void;
  refuse(): void;
}

const bytes32 = v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]{43}$/));
export const PairAskSchema = v.object({ commit: bytes32 });
export const PairOpenSchema = v.object({ nonce: bytes32 });

/** Engagement: chacun fixe son tirage avant de voir celui de l'autre, qui ne peut plus chercher un code égal. */
export function commitTo(nonce: string): string {
  return toBase64Url(new Uint8Array(createHash('sha256').update(nonce, 'utf8').digest()));
}

export function pairingCode(key: Uint8Array, first: string, second: string): string {
  const digest = createHmac('sha256', key).update(`duo/code/1\n${first}\n${second}`).digest();
  return String(digest.readUInt32BE(0) % 1_000_000).padStart(6, '0');
}
