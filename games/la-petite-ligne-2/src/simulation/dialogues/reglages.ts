/** Réglages des dialogues (identifiants réservés du moteur; les textes sont dans les données). */

export interface DialogueTuning {
  /**
   * Page « boutique » ajoutée à la fin d'une conversation avec un commerçant (`commerce.ts`):
   * nœud réservé (refusé dans les fichiers de dialogue) et identifiants de ses deux options.
   */
  readonly shopOffer: { readonly node: string; readonly open: string; readonly leave: string };
  /**
   * Page dite à la place de l'offre quand un événement ferme le commerce (`lines.closed` de la
   * fiche: « Fermé pour la fête »): nœud réservé, une réplique du commerçant, puis la fin.
   */
  readonly shopClosed: { readonly node: string };
  /**
   * Page « livrer la commande » ajoutée à la fin d'une conversation avec qui reçoit la commande de
   * la semaine (`commande.json` du lieu, `simulation/commandes/`): nœud réservé et deux options.
   */
  readonly orderOffer: { readonly node: string; readonly open: string; readonly leave: string };
  /**
   * Page dite quand un don (`give_item`) ne tient pas dans les poches: rien n'est donné, l'habitant
   * le dit (`pocketsFull` de sa fiche, sinon `dialogue.pocketsFull` de `reglages.json`), puis la
   * conversation se ferme; elle reprendra au don la prochaine fois. Nœud réservé.
   */
  readonly giftRefused: { readonly node: string };
  /**
   * Page dite au second quand les deux font le même échange en même temps et que le dialogue ne
   * prévoit rien (`dialogue.alreadyDone` de `reglages.json`), puis la conversation se ferme.
   */
  readonly alreadyDone: { readonly node: string };
  /**
   * Page dite quand un échange d'histoire, atteint sans choix, est refusé à qui est trop sale: la
   * remarque d'hygiène de l'habitant (elle dit où se laver), sinon `dialogue.tooDirty` de
   * `reglages.json`, puis la conversation se ferme et reprendra à l'échange.
   */
  readonly tooDirty: { readonly node: string };
  /** Dialogues dont le don passe même à qui est trop sale, avec la raison (contrôlée par un essai). */
  readonly givenEvenDirty: Readonly<Record<string, string>>;
  /**
   * Priorité à partir de laquelle un dialogue a quelque chose à dire (histoire, quête, souvenir,
   * première rencontre, remarque sur l'hygiène): l'offre de la boutique ne le suit pas à sa
   * première écoute du jour. En dessous: conversation ordinaire (quotidien). Ce qui passe avant la
   * boutique au comptoir tenu ne dépend pas de la priorité: c'est l'histoire seule (`histoire.ts`).
   */
  readonly pendingPriority: number;
  /**
   * Fait daté « entendu » d'un dialogue qui se répète (`once` nul) et qui a quelque chose à dire:
   * `<préfixe>.<lieu>.<dialogue>.j<joueur>`, qui compte les écoutes du jour (daté du jour).
   * Entendue dans la journée, une réplique d'histoire ne repasse plus avant la boutique du
   * comptoir tenu; réentendue en face du commerçant, elle est suivie de l'offre de la boutique
   * (`commerce.ts`).
   */
  readonly heardPrefix: string;
  /**
   * Fait daté « échange refusé »: `<préfixe>.<lieu>.<dialogue>.j<joueur>`, qui retient le nœud. Écrit
   * au refus (sale, poches pleines), effacé quand l'échange passe.
   */
  readonly refusedPrefix: string;
  /** `remise-a-plus-tard.<lieu>.j<joueur>`: petite demande remise à plus tard pendant une fête. */
  readonly postponedPrefix: string;
}

export const DIALOGUES: DialogueTuning = {
  shopOffer: { node: 'offre-du-commerce', open: 'voir-le-commerce', leave: 'au-revoir' },
  shopClosed: { node: 'commerce-ferme' },
  orderOffer: { node: 'offre-de-la-commande', open: 'livrer-la-commande', leave: 'pas-maintenant' },
  giftRefused: { node: 'don-sans-place' },
  alreadyDone: { node: 'deja-fait-a-deux' },
  tooDirty: { node: 'trop-sale' },
  givenEvenDirty: {
    'controleur-papiers': 'le train de nuit n’a pas de point d’eau, et l’histoire attend ce billet',
  },
  pendingPriority: 10,
  heardPrefix: 'entendu',
  refusedPrefix: 'refus',
  postponedPrefix: 'remise-a-plus-tard',
};
