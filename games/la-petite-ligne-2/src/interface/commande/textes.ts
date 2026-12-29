/** Textes de l'écran de livraison et du carnet (commande de la semaine, courrier). Tutoiement. */
import type { OrderPay } from '../../donnees/schemas/commande';

export const ORDER_TEXTS = {
  title: 'Commande de la semaine',
  due: 'À livrer samedi, jour {jour}',
  dueToday: 'À livrer aujourd’hui, avant {heure}',
  /** Qui reçoit monte à bord avant le départ: les deux heures, pour qui a entendu l'autre. */
  dueBeforeTrain: 'À livrer aujourd’hui, avant {heure} : le train part à {depart}',
  dueClosed: 'Livraison finie pour aujourd’hui',
  /** Le guichet ferme pendant que l'écran est ouvert. */
  closing: 'C’est l’heure : on ne prend plus la commande. Le reste attendra samedi prochain.',
  closingDone: 'C’est l’heure : on ne prend plus la commande. Tout est livré.',
  rowClosed: 'Samedi prochain',
  pay: {
    chest: 'Payé à la livraison, au coffre commun',
    deliverer: 'Payé à la livraison, dans ta bourse',
  } satisfies Record<OrderPay, string>,
  /** En-têtes: « À l'unité » (prix d'une pièce) et « À recevoir » (ce que le reste rapportera). */
  columns: { asked: 'Livré', have: 'Tu as', unit: 'À l’unité', due: 'À recevoir' },
  bag: 'sac {n}',
  store: 'consigne {n}',
  delivered: 'Livré',
  deliveredOf: '{n} sur {max}',
  deliver: 'Livrer',
  deliverAll: 'Tout livrer',
  nothing: 'Il t’en manque {n}',
  rowReceived: 'reçu {montant}',
  rowAllReceived: 'tout reçu',
  toReceive: 'À recevoir',
  received: 'Déjà reçu : {montant}',
  empty: 'Rien à livrer cette semaine.',
  mailTitle: 'Courrier',
  mailWaiting: 'Prendre le courrier ({n})',
  mailNone: 'Pas de courrier en attente.',
  mailRead: 'Lettres reçues',
  enclosed: 'Dans l’enveloppe : {objet}',
  from: 'De : {nom}',
  keys: {
    pick: 'Choisir',
    act: 'Livrer, prendre, lire',
    read: 'Lire',
    all: 'Tout livrer',
    close: 'Fermer',
    back: 'Reposer la lettre',
  },
  carnet: {
    head: 'Commande du samedi, jour {jour}',
    headToday: 'Commande du samedi : le train est là',
    /** Rame encore à quai, mais qui reçoit y remonte. */
    headLate: 'Commande du samedi : {nom} remonte dans son train, c’est fini pour aujourd’hui',
    line: '{objet} × {n}',
    lineDone: '{objet} : c’est livré',
    mail: 'Courrier au train : {n}',
  },
  notice: 'Nouvelle commande du samedi au carnet',
  aria: {
    row: '{objet}, livré {livre} sur {demande}, {prix} l’unité, à recevoir {reste}, tu en as {as}',
    sum: 'À recevoir {montant}, déjà reçu {recu}',
  },
} as const;

/** Refus de l'écran de livraison (clés de la simulation). */
export const ORDER_REFUSALS: Readonly<Record<string, string>> = {
  'order-closed': 'On ne prend plus la commande',
  'order-nothing': 'Il t’en manque',
  'order-line-done': 'Déjà livré',
  'order-unknown-line': 'Pas dans la commande',
  'mail-none': 'Pas de courrier',
};
