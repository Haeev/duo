/** Une demande que l'Atelier refuse (lieu inconnu, opération impossible): le pilote sort en code 1. */
export class AtelierError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AtelierError';
  }
}
