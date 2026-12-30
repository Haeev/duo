// Les champs qui nomment un objet de sac se tirent des schémas (`ItemIdSchema`), pas de la mémoire de
// quelqu'un: la règle des réserves (`outils/lieu/citations.ts`) suit exactement. Elle est lue par Node
// tel quel, qui ne sait pas charger les schémas: sa liste est écrite, et tenue ici.
import { describe, expect, it } from 'vitest';
import { CLES_D_OBJET } from '../outils/lieu/citations';
import { ItemIdSchema, PropIdSchema } from '../src/donnees/schemas/communs';
import { dataFiles } from './aides';

const modules = import.meta.glob<Record<string, unknown>>('../src/donnees/schemas/*.ts', {
  eager: true,
});

/** Les champs sous lesquels ce schéma se trouve, dans tous les schémas de données. */
function champsDe(cible: unknown): string[] {
  const champs = new Set<string>();
  const vus = new Map<unknown, Set<string>>();
  const visiter = (node: unknown, champ: string): void => {
    if (typeof node !== 'object' || node === null) return;
    if (node === cible) {
      champs.add(champ);
      return;
    }
    const deja = vus.get(node) ?? new Set();
    if (deja.has(champ)) return;
    vus.set(node, deja.add(champ));
    // Un schéma qui se cite lui-même (les conditions) ne se donne que par sa fonction.
    if ('getter' in node && typeof node.getter === 'function')
      visiter((node.getter as (entree: unknown) => unknown)(undefined), champ);
    for (const [nom, valeur] of Object.entries(node) as [string, unknown][])
      if (nom === 'entries' && typeof valeur === 'object' && valeur !== null)
        for (const [cle, schema] of Object.entries(valeur) as [string, unknown][])
          visiter(schema, cle);
      else visiter(valeur, champ);
  };
  for (const module of Object.values(modules))
    for (const [nom, schema] of Object.entries(module)) visiter(schema, nom);
  return [...champs].filter((champ) => !champ.endsWith('Schema')).sort();
}

/**
 * Champs d'objet de sac que leur schéma ne dit pas encore, et pourquoi. L'exception s'efface d'elle-même:
 * dès que le schéma le dit, l'essai demande de la retirer d'ici.
 */
const A_DIRE: Readonly<Record<string, string>> = {
  ticket:
    '`fare.ticket` de `schemas/tramway.ts` (« objet qui vaut un trajet ») y reste en `IdSchema`: le fichier est tenu par la session du tramway (décision de la maître, 30 décembre 2026), qui le passera en `ItemIdSchema`.',
};

describe('champs qui nomment un objet de sac', () => {
  it('FL02: la règle des réserves suit les schémas, ni plus ni moins', () => {
    const dits = champsDe(ItemIdSchema);
    expect(dits.length, 'schémas lus').toBeGreaterThan(8);
    expect(
      Object.keys(A_DIRE).filter((champ) => dits.includes(champ)),
      'le schéma le dit maintenant: retire l’exception de A_DIRE',
    ).toEqual([]);
    expect([...CLES_D_OBJET].sort()).toEqual([...dits, ...Object.keys(A_DIRE)].sort());
  });

  it('FL02: aucun ne nomme aussi un meuble, qui échapperait alors à la règle', () => {
    const meubles = champsDe(PropIdSchema);
    expect(meubles).toEqual(['firstHouseRecord', 'prop', 'stock', 'type']);
    expect(meubles.filter((champ) => CLES_D_OBJET.has(champ))).toEqual([]);
  });

  it('FL02: dans les données livrées, ces champs ne nomment jamais un meuble qui n’est pas un objet', () => {
    const files = dataFiles();
    const nom = (file: string): string => file.replace(/^.*\/|\.json$/g, '');
    const fiches = (dossier: string): Set<string> =>
      new Set(Object.keys(files).flatMap((f) => (f.startsWith(dossier) ? [nom(f)] : [])));
    const [objets, meubles] = [fiches('commun/objets/'), fiches('commun/meubles/')];
    let lus = 0;
    const fautes: string[] = [];
    const visiter = (file: string, node: unknown, champ: string): void => {
      if (typeof node === 'string') {
        if (!CLES_D_OBJET.has(champ)) return;
        lus += 1;
        if (meubles.has(node) && !objets.has(node)) fautes.push(`${file}: ${champ}: ${node}`);
      } else if (typeof node === 'object' && node !== null)
        for (const [cle, valeur] of Object.entries(node))
          visiter(file, valeur, Array.isArray(node) ? champ : cle);
    };
    for (const [file, data] of Object.entries(files)) visiter(file, data, '');
    expect(lus).toBeGreaterThan(200);
    expect(fautes).toEqual([]);
  });
});
