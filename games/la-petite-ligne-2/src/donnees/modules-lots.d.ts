/** Modules fournis par le greffon des lots par lieu (`outils/lots-lieux.ts`, ADR 0029). */
declare module 'virtual:lots/lieux' {
  /** Les deux lots d'un lieu, chacun un fichier du paquet lu à la demande. */
  interface PlaceLotSource {
    files(): Promise<Readonly<Record<string, unknown>>>;
    portraits(): Promise<Readonly<Record<string, string>>>;
  }
  const lots: Readonly<Record<string, PlaceLotSource>>;
  export default lots;
}
declare module 'virtual:lots/fiches' {
  const files: Readonly<Record<string, unknown>>;
  export default files;
}
declare module 'virtual:lots/portraits' {
  const drawings: Readonly<Record<string, string>>;
  export default drawings;
}
