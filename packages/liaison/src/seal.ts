import { createCipheriv, createDecipheriv, createHash, hkdfSync } from 'node:crypto';
import { fromBase64Url, toBase64Url } from './random.ts';
import type { RandomSource } from './random.ts';
import type { Connection, ConnectionHandlers, Frame } from './transport.ts';

/**
 * Trames scellées (ADR 0007, amendement du 2026-12-29): après `welcome`, tout voyage chiffré et
 * authentifié. Une machine qui relaie les trames entre les deux ordinateurs ne peut ni les lire, ni
 * les changer, ni en rejouer une: elle peut seulement couper.
 */

/**
 * Fin du tirage d'un Duo qui sait sceller. Duo 0.4 la prend pour du hasard, et la preuve couvre déjà
 * le tirage: un relais ne peut pas la retirer pour faire croire à un Duo ancien.
 */
const MARK = Uint8Array.of(0xd5, 0x5e, 0xa1, 0x01);
const NONCE_BYTES = 16;

export function markedNonce(random: RandomSource): string {
  const drawn = random.bytes(NONCE_BYTES - MARK.byteLength);
  return toBase64Url(new Uint8Array([...drawn, ...MARK]));
}

export function canSeal(nonce: string): boolean {
  const bytes = fromBase64Url(nonce);
  return (
    bytes.byteLength === NONCE_BYTES &&
    MARK.every((byte, index) => bytes[NONCE_BYTES - MARK.byteLength + index] === byte)
  );
}

export interface SealKeys {
  readonly send: Uint8Array;
  readonly receive: Uint8Array;
}

const sha256 = (data: string | Uint8Array): Buffer => createHash('sha256').update(data).digest();

/**
 * Une clé par sens et par connexion. Les deux trames d'ouverture y entrent telles qu'elles ont
 * circulé: retouchées en route (reprise, versions, joueurs), elles donnent des clés différentes.
 */
export function sealKeys(
  key: Uint8Array,
  hello: string,
  welcome: string,
  role: 'appelant' | 'appele',
): SealKeys {
  const salt = sha256(Buffer.concat([sha256(hello), sha256(welcome)]));
  const derive = (from: 'appelant' | 'appele'): Uint8Array =>
    new Uint8Array(hkdfSync('sha256', key, salt, `duo/sceau/1/${from}`, 32));
  const [caller, callee] = [derive('appelant'), derive('appele')];
  return role === 'appelant'
    ? { send: caller, receive: callee }
    : { send: callee, receive: caller };
}

const CIPHER = 'aes-256-gcm';
const TAG_BYTES = 16;
const TEXT = 0;
const BINARY = 1;
/** Ce que le sceau ajoute à une trame. */
export const SEAL_OVERHEAD_BYTES = 1 + TAG_BYTES;
/** Fermeture d'une connexion dont une trame ne s'ouvre pas. */
export const SEAL_BROKEN = 4005;

/** Rang de la trame dans son sens: jamais transmis, donc une trame rejouée ou retirée ne s'ouvre pas. */
function rank(count: number): Uint8Array {
  const iv = Buffer.alloc(12);
  iv.writeBigUInt64BE(BigInt(count), 4);
  return iv;
}

/** La même connexion, scellée. Rien n'en sort en clair, rien n'y entre sans son contrôle. */
export function sealConnection(connection: Connection, keys: SealKeys): Connection {
  let sent = 0;
  let received = 0;
  let broken = false;
  let handlers: ConnectionHandlers = { onFrame: () => undefined, onClose: () => undefined };

  const open = (frame: Frame): Frame | null => {
    if (typeof frame === 'string' || frame.byteLength < SEAL_OVERHEAD_BYTES) return null;
    try {
      const decipher = createDecipheriv(CIPHER, keys.receive, rank(received), {
        authTagLength: TAG_BYTES,
      });
      decipher.setAuthTag(frame.subarray(frame.byteLength - TAG_BYTES));
      const body = frame.subarray(0, frame.byteLength - TAG_BYTES);
      const plain = Buffer.concat([decipher.update(body), decipher.final()]);
      received += 1;
      const content = plain.subarray(1);
      if (plain[0] === TEXT) return content.toString('utf8');
      return plain[0] === BINARY ? new Uint8Array(content) : null;
    } catch {
      return null;
    }
  };

  connection.setHandlers({
    onFrame: (frame) => {
      if (broken) return;
      const plain = open(frame);
      if (plain !== null) {
        handlers.onFrame(plain);
        return;
      }
      broken = true;
      connection.close(SEAL_BROKEN, 'sceau');
      handlers.onClose({ code: SEAL_BROKEN, reason: 'sceau' });
    },
    onClose: (info) => {
      if (!broken) handlers.onClose(info);
    },
  });

  return {
    remote: connection.remote,
    direction: connection.direction,
    get bufferedAmount() {
      return connection.bufferedAmount;
    },
    setHandlers: (next) => {
      handlers = next;
    },
    send: (frame) => {
      if (broken) return;
      const text = typeof frame === 'string';
      const cipher = createCipheriv(CIPHER, keys.send, rank(sent), { authTagLength: TAG_BYTES });
      sent += 1;
      connection.send(
        new Uint8Array(
          Buffer.concat([
            cipher.update(Uint8Array.of(text ? TEXT : BINARY)),
            text ? cipher.update(frame, 'utf8') : cipher.update(frame),
            cipher.final(),
            cipher.getAuthTag(),
          ]),
        ),
      );
    },
    close: (code, reason) => {
      connection.close(code, reason);
    },
  };
}
