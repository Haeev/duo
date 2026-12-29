/**
 * Couleur de chaque personnage, dans l'ordre des personnages et non des places du soir: l'invité
 * d'hier qui héberge garde la sienne. Lue au moment du dessin, car l'état de l'invité peut arriver
 * après l'ouverture. Personnage de quelqu'un d'absent: l'ordre des places.
 */
interface Seated {
  readonly id: string;
  readonly colorHex: string;
}

export function characterColors(
  members: () => readonly [string, string] | null,
  host: Seated,
  guest: Seated,
): readonly [string, string] {
  const seats = [host, guest] as const;
  const colorOf = (index: 0 | 1): string => {
    const member = members()?.[index];
    return (seats.find((seat) => seat.id === member) ?? seats[index]).colorHex;
  };
  const colors: [string, string] = [host.colorHex, guest.colorHex];
  for (const index of [0, 1] as const)
    Object.defineProperty(colors, index, { get: () => colorOf(index), enumerable: true });
  return colors;
}
