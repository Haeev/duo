/**
 * La police embarquée du lettrage du jeu (Grandstander), chargée une seule fois pour tout ce qui
 * dessine dans un canvas (ardoises, onomatopées): même rendu sur le Mac et sur le PC, hors ligne.
 */
import fontUrl from '../interface/polices/grandstander-latin-wght-normal.woff2?url';

const fontLoads = new Map<string, Promise<boolean>>();

/**
 * La police est ajoutée au document une seule fois, quel que soit le nombre d'appelants. Vrai
 * quand elle est prête; faux si elle manque (l'appelant garde alors son écriture de repli).
 */
export function sharedFont(family: string): Promise<boolean> {
  const known = fontLoads.get(family);
  if (known !== undefined) return known;
  let load: Promise<boolean>;
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') {
    load = Promise.resolve(false);
  } else {
    const face = new FontFace(family, `url(${fontUrl})`, { weight: '100 900' });
    load = face.load().then(
      (loaded) => {
        document.fonts.add(loaded);
        return true;
      },
      () => false,
    );
  }
  fontLoads.set(family, load);
  return load;
}
