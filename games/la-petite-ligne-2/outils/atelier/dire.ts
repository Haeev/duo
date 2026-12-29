/** L'avis d'une réponse (opérations reprises, lieu périmé), une fois par commande: rien ne le mange. */
export function direUneFois(
  ecrire: (ligne: string) => void,
): (avis: string | null | undefined) => void {
  const dits = new Set<string>();
  return (avis) => {
    if (typeof avis !== 'string' || dits.has(avis)) return;
    dits.add(avis);
    ecrire(`atelier: ${avis}\n`);
  };
}
