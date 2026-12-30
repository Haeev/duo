/**
 * Remplit `{clé}` dans un texte; « de » et « que » s'élident devant un prénom (« le jeu d'Ada »).
 * Sans dépendance: l'interface, le réseau et la sauvegarde partagent la même règle.
 */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(
    /(?:\b(de|que) )?\{(\w+)\}/gi,
    (whole, link: string | undefined, key: string) => {
      const value = values[key];
      if (value === undefined) return whole;
      if (link === undefined) return String(value);
      // « y » (Yann, Yves) et les chiffres ne s'élident pas; œ et æ ne se décomposent pas.
      return /^[aeiouhœæ]/i.test(String(value).normalize('NFD'))
        ? `${link.slice(0, -1)}’${String(value)}`
        : `${link} ${String(value)}`;
    },
  );
}
