/** Modules fournis par le greffon des lots par lieu (`outils/lots-lieux.ts`, ADR 0029). */
declare module 'virtual:lots/lieux' {
  /** Les deux lots d'un lieu, chacun un fichier du paquet lu à la demande. */
  interface PlaceLotSource {
    files(): Promise<Readonly<Record<string, unknown>>>;
    portraits(): Promise<Readonly<Record<string, string>>>;
    /** Ressources à récolter que ce lot réserve. */
    readonly reserved: readonly string[];
    /** Fichiers GLB de décors que seul ce lieu montre. */
    readonly decors: readonly string[];
  }
  const lots: Readonly<Record<string, PlaceLotSource>>;
  export default lots;
}
/** Pour les outils seulement: ce que `donnees/` ne garde pas d'un lieu à lots (`outils/lieu/entiers.ts`). */
declare module 'virtual:lots/entiers' {
  const entiers: {
    readonly fichiers: Readonly<Record<string, unknown>>;
    readonly manques: Readonly<Record<string, string>>;
    /** Ressources mal réservées dans un `lot.json`: la fabrication du jeu les refuserait. */
    readonly fautes?: readonly string[];
    readonly anciens?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  };
  export default entiers;
}
declare module 'virtual:lots/fiches' {
  const files: Readonly<Record<string, unknown>>;
  export default files;
}
declare module 'virtual:lots/portraits' {
  const drawings: Readonly<Record<string, string>>;
  export default drawings;
}
