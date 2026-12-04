/**
 * Mise en forme stable des fichiers du plan d'un lieu (ADR 0024): une ligne par élément. Déplacer
 * une chaise ne change qu'une ligne du fichier, et `grep <id>` montre l'élément entier. Les
 * fichiers du plan ne passent pas par Prettier (`.prettierignore`): c'est ce module qui les écrit.
 */

/** Un JSON sur une seule ligne, avec une espace après les virgules et les deux-points. */
export function enLigne(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(enLigne).join(', ')}]`;
  if (typeof value === 'object' && value !== null)
    return `{${Object.entries(value)
      .map(([key, item]) => `${JSON.stringify(key)}: ${enLigne(item)}`)
      .join(', ')}}`;
  const text = JSON.stringify(value);
  // `undefined` et les fonctions n'ont pas de forme JSON: une donnée du plan n'en contient pas.
  if (typeof text !== 'string') throw new Error('valeur sans forme JSON dans un fichier du plan');
  return text;
}

function isContainer(value: unknown): boolean {
  return typeof value === 'object' && value !== null;
}

/** Vrai pour une liste ou une table non vide dont chaque élément est lui-même une liste ou un objet. */
function isTable(value: unknown): value is readonly unknown[] | Readonly<Record<string, unknown>> {
  if (!isContainer(value)) return false;
  const items = Object.values(value as object);
  return items.length > 0 && items.every(isContainer);
}

/**
 * Le texte d'un fichier du plan: une clé par ligne; une liste (ou une table) d'éléments s'étale,
 * un élément par ligne; le reste tient sur sa ligne. Relire puis réécrire ne change rien.
 */
export function mettreEnForme(file: Readonly<Record<string, unknown>>): string {
  const lines = ['{'];
  const keys = Object.keys(file);
  keys.forEach((key, index) => {
    const value = file[key];
    const end = index < keys.length - 1 ? ',' : '';
    if (Array.isArray(value) && isTable(value)) {
      lines.push(` ${JSON.stringify(key)}: [`);
      value.forEach((item, i) =>
        lines.push(`  ${enLigne(item)}${i < value.length - 1 ? ',' : ''}`),
      );
      lines.push(` ]${end}`);
    } else if (!Array.isArray(value) && isTable(value)) {
      const entries = Object.entries(value);
      lines.push(` ${JSON.stringify(key)}: {`);
      entries.forEach(([name, item], i) =>
        lines.push(
          `  ${JSON.stringify(name)}: ${enLigne(item)}${i < entries.length - 1 ? ',' : ''}`,
        ),
      );
      lines.push(` }${end}`);
    } else lines.push(` ${JSON.stringify(key)}: ${enLigne(value)}${end}`);
  });
  lines.push('}');
  return `${lines.join('\n')}\n`;
}
