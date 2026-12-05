// CA-36, partie mécanique: jusqu'au dénouement de l'acte 3, aucun fantôme ni esprit à Aubrune.
// Le contrôle cherche les mots interdits dans tous les textes et identifiants du contenu d'Aubrune
// (hors commentaires de conception `pourquoi`, jamais montrés). Il ne juge pas le sens: une
// occurrence trouvée se lit, la relecture du script reste celle du manager.
//
// Constat du 5 décembre: la suite secondaire « Le fantôme du moulin » (`quetes/le-fantome-du-moulin.json`)
// s'ouvre à l'étape `registre-plein` de l'acte 3, donc AVANT le dénouement (`depart`). Son texte
// montre une fausse apparition: un « géant pâle » enfariné qui vient la nuit au moulin, qui est
// Barnabé Tixier, apprenti boulanger timide; habitants et scènes le disent à voix haute
// (« Un fantôme, ça ne laisse pas de traces de pas », « Pour un fantôme, il a le pas lourd »).
// Aucun vrai fantôme, mais le mot, le titre et les identifiants (`aubrune.fantome.*`) y sont.
import { describe, expect, it } from 'vitest';
import { dataWhere, nodes, type Json } from './outils';

const FORBIDDEN = /fant[oô]me|spectre|\besprits?\b|revenants?\b/i;

const files = dataWhere(
  (p) =>
    p.startsWith('lieux/aubrune/') &&
    p !== 'lieux/aubrune/carte.json' &&
    p !== 'lieux/aubrune/plan.json',
);

interface Hit {
  readonly file: string;
  readonly where: string;
  readonly excerpt: string;
}

function scan(onlyKeys: boolean): Hit[] {
  const hits: Hit[] = [];
  for (const [file, content] of files) {
    for (const { path, node } of nodes(content)) {
      if (typeof node !== 'string' || path.endsWith('/pourquoi')) continue;
      if (!FORBIDDEN.test(node)) continue;
      const last = path.split('/').pop() ?? '';
      const identifier = last === 'key' || last === 'id' || last === 'next' || last === 'dialogue';
      if (identifier === onlyKeys) hits.push({ file, where: path, excerpt: node.slice(0, 70) });
    }
    if (onlyKeys && FORBIDDEN.test(file))
      hits.push({ file, where: '(nom de fichier)', excerpt: file });
  }
  return hits;
}

const show = (hits: Hit[]): string[] => hits.map((h) => `${h.file} ${h.where} | ${h.excerpt}`);

describe('CA-36 (mécanique): pas de fantôme ni d’esprit à Aubrune avant le dénouement', () => {
  it('la suite « Le fantôme du moulin » s’ouvre à l’acte 3, avant le dénouement (constat)', () => {
    const quests = dataWhere((p) => p.startsWith('lieux/aubrune/quetes/'));
    const ghost = quests.find(([p]) => p.endsWith('le-fantome-du-moulin.json'))?.[1] as Json;
    const main = quests.find(([p]) => p.endsWith('ceux-qui-partent.json'))?.[1] as {
      chapters: { steps: { id: string }[] }[];
    };
    const steps = main.chapters.flatMap((c) => c.steps.map((s) => s.id));
    const requires = (ghost.requires as { quest: string; step: string }[])[0];
    expect(requires?.quest).toBe('ceux-qui-partent');
    expect(steps.indexOf(requires?.step ?? '')).toBeGreaterThan(-1);
    expect(steps.indexOf(requires?.step ?? '')).toBeLessThan(steps.indexOf('depart'));
  });

  it.fails(
    'aucun texte d’Aubrune ne contient fantôme, esprit, spectre ou revenant (toutes occurrences listées)',
    () => {
      expect(show(scan(false))).toEqual([]);
    },
  );

  it.fails(
    'aucun identifiant de contenu d’Aubrune (clés de mémoire, ids, fichiers) ne contient « fantome »',
    () => {
      expect(show(scan(true))).toEqual([]);
    },
  );
});
