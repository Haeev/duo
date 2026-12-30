/**
 * Une seule session par fichier d'attente: avant d'en lancer une, le pilote sait si la précédente
 * vit, travaille (fabriquer bloque son processus, elle ne répond pas au ping), finit, ou est morte.
 */
export type Ping = 'oui' | 'muette' | 'refusee';

export interface Voisine {
  /** `muette`: la connexion se fait, sans réponse à temps; `refusee`: personne n'écoute. */
  readonly ping: () => Promise<Ping>;
  readonly processusLa: () => boolean;
  /** Son fichier de session existe encore: elle le retire en dernier. */
  readonly fichierLa: () => boolean;
  readonly dormir: (ms: number) => Promise<void>;
  readonly maintenant: () => number;
}

export const FIN = {
  /** Une commande longue la rend muette jusqu'à ce temps (ms). */
  muetteMs: 200_000,
  /** Plus personne n'écoute: elle ferme son navigateur. Au-delà, ce processus n'est pas elle. */
  fermetureMs: 20_000,
  pasMs: 100,
} as const;

/** Vrai: elle vit et répond. Faux: elle est finie, on peut en lancer une. Lève: elle travaille encore. */
export async function attendreVoisine(voisine: Voisine): Promise<boolean> {
  const debut = voisine.maintenant();
  let sourde: number | null = null;
  for (;;) {
    if (!voisine.processusLa() || !voisine.fichierLa()) return false;
    const reponse = await voisine.ping();
    if (reponse === 'oui') return true;
    const now = voisine.maintenant();
    if (reponse === 'refusee') {
      sourde ??= now;
      if (now - sourde > FIN.fermetureMs) return false;
    } else sourde = null;
    if (now - debut > FIN.muetteMs)
      throw new Error(
        'la session de l’Atelier travaille encore et ne répond pas; recommence dans un instant (deux sessions se partageraient les opérations en attente)',
      );
    await voisine.dormir(FIN.pasMs);
  }
}

/** Après « arreter »: attend qu'elle ait fini d'écrire. Lève si elle ne finit pas. */
export async function attendreFin(voisine: Omit<Voisine, 'ping'>): Promise<void> {
  const debut = voisine.maintenant();
  while (voisine.processusLa() && voisine.fichierLa()) {
    if (voisine.maintenant() - debut > FIN.muetteMs)
      throw new Error('la session de l’Atelier ne se ferme pas; recommence dans un instant');
    await voisine.dormir(FIN.pasMs);
  }
}
