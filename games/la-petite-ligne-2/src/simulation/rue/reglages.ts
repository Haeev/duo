/**
 * Réglages des briques de la rue (cahier de densité d'Hautefonte, 12-densite.md 2.1 et 2.2),
 * typés et réunis pour le game designer. Les éléments eux-mêmes (affiches, pigeons, bancs
 * d'abri, vitrines) sont des données: rien de ce fichier ne nomme un meuble.
 */

export interface StreetSettings {
  /**
   * Règle commune des petits gains de rue (12-densite.md 2.2, CA-H23): tout ce que la rue
   * rapporte en argent (pièce au caniveau, objet perdu rapporté, musique de rue) passe par
   * `streetEarn` (`gains.ts`), plafonné pour le duo et par jour. Au plus le gain moyen d'un
   * service de Midi pile.
   */
  readonly earnings: {
    /** Plafond du duo par jour de jeu, en centimes. */
    readonly dailyCapCents: number;
    /** Fait du duo: centimes déjà gagnés dans la rue ce jour-là (le jour est celui du fait). */
    readonly memoryKey: string;
  };
  readonly read: {
    /** Jours d'une « semaine » de rotation des textes (le calendrier compte 7 jours). */
    readonly weekDays: number;
  };
  readonly feed: {
    /** Écart (s) sous lequel deux joueurs nourrissent « en même temps »: le groupe est plus grand. */
    readonly togetherSeconds: number;
    /** Préfixe du fait du duo qui compte les jours nourris d'un animal nommé (`<préfixe>.<bond>`). */
    readonly bondPrefix: string;
  };
  readonly wait: {
    /**
     * À deux qui attendent le même passage, le temps de jeu file `together` fois plus vite
     * (jamais au-delà du passage). Seul, il passe à son rythme: aucune pénalité.
     */
    readonly together: number;
    /** Au-delà de cette distance (m) au meuble, ou en marchant, on n'attend plus. */
    readonly leaveDistance: number;
    /** Vitesse (m/s) au-dessus de laquelle le joueur est réputé repartir. */
    readonly leaveSpeed: number;
  };
  readonly browse: {
    /** Préfixe du fait par joueur d'une envie notée (`<préfixe>.<objet>.j<n>`). */
    readonly wishPrefix: string;
    /** Envies notées au plus, par joueur (la mémoire des faits est bornée). */
    readonly maxWishes: number;
    /** Distance (m) à la vitrine au-delà de laquelle on ne note plus rien. */
    readonly reach: number;
  };
}

export const STREET: StreetSettings = {
  earnings: { dailyCapCents: 1000, memoryKey: 'rue.gains' },
  read: { weekDays: 7 },
  feed: { togetherSeconds: 10, bondPrefix: 'rue.lien' },
  wait: { together: 12, leaveDistance: 2.5, leaveSpeed: 0.2 },
  browse: { wishPrefix: 'envies', maxWishes: 24, reach: 2.5 },
};
