// Les avis d'étape disent un fait vrai pour les deux joueurs (BH01 à BH07, BJ02 à BJ05): les textes
// arrêtés après relecture, et les tournures qui n'ont plus à revenir.
import { describe, expect, it } from 'vitest';
import { gameContent } from './aides';

const facts = new Map<string, string>(
  Object.values(gameContent().places.aubrune?.quests ?? {}).flatMap((q) =>
    q.chapters.flatMap((c) =>
      c.steps.flatMap((s) =>
        s.doneText === undefined
          ? []
          : [[`${q.id}/${s.id}`, s.doneText.replaceAll('\u00a0', ' ')] as const],
      ),
    ),
  ),
);

/** Remplis par un seul joueur: l'avis ne dit pas à l'autre que c'est fait pour lui. */
const FOR_ONE = {
  'le-train-de-5h12/pompe': 'La toilette est faite. La pompe sert aux deux.',
  'le-train-de-5h12/outils': 'Basile prête hache et bêche à qui passe le voir.',
  'le-train-de-5h12/besaces': 'Une besace est donnée. La seconde est chez Solange.',
  'la-minute-d-ecart/veille-du-train': 'Repos et toilette : à vous deux, le compte y est.',
  'la-minute-d-ecart/hache-forgee': 'Hache reforgée. Seconde : hache, pierres et bûches.',
  'faire-connaissance/honorine': "Honorine a donné une moitié d'histoire à chacun.",
  'la-guerre-de-la-soupe/legumes': 'Margot est prévenue : ses légumes iront à la soupe.',
  'faire-connaissance/mado': 'Mado attend deux paires de bras à son soufflet.',
  'faire-connaissance/bruit-demain': 'Jeanne tient un autre pari : va le lui demander.',
};

/** Une révélation se dit, elle ne s'annonce pas. */
const TOLD = {
  'la-minute-d-ecart/version-ambroise': "Ambroise jure que sa pendule n'a jamais varié.",
  'la-minute-d-ecart/version-firmin': "Firmin l'a vu : la pendule avançait d'une minute.",
  'la-minute-d-ecart/confidence': "Ambroise avait l'ordre d'avancer la pendule.",
  'la-minute-d-ecart/marthe-oeuf': "Pour Honorine : Marthe dit qu'il manquait de sel.",
  'la-minute-d-ecart/aveu-firmin': 'Firmin pardonne à Ambroise, pas à la Compagnie.',
  'la-minute-d-ecart/wagon': 'Dans le wagon, quarante et un bâtons et « 5 h 12 ».',
  'la-robe-et-la-cloche/honorine': 'Honorine croit que Marthe a caché la robe de noces.',
  'la-robe-et-la-cloche/version': "Marthe croit qu'Honorine a vendu ou donné la robe.",
  'ceux-qui-partent/repas': 'Colette a son pot-au-feu.',
  'faire-connaissance/bruit-ambroise-dementi': 'Ambroise a lu le constat. Il a sa version du képi.',
  'faire-connaissance/bruit-honorine-dementi':
    'Honorine a lu le constat. Elle a une autre version.',
  'ceux-qui-partent/registre': "Firmin avoue : six semaines du registre, c'est lui.",
  'ceux-qui-partent/marthe-manque': "Émile n'est pas gravé : Marthe dit qu'on l'attend.",
  'la-baronne/legende': "Personne n'avait encore tenté la Baronne à deux.",
  'les-lettres-en-retard/marthe': 'Marthe avait posté à sa sœur quatre francs vingt.',
  'ceux-qui-partent/troisieme-lettre': 'É. L. écrit de Hautefonte : merci pour la lanterne.',
};

describe('avis d’étape d’Aubrune', () => {
  it.each(Object.entries({ ...FOR_ONE, ...TOLD }))('%s', (step, text) => {
    expect(facts.get(step)).toBe(text);
  });

  it('chacun sa part: ces étapes, et elles seules, n’envoient pas lire celle de l’autre (BO04, BX05)', () => {
    const quiet = Object.values(gameContent().places.aubrune?.quests ?? {}).flatMap((q) =>
      q.chapters.flatMap((c) =>
        c.steps.flatMap((s) => (s.readHint === false ? [`${q.id}/${s.id}`] : [])),
      ),
    );
    expect(quiet).toEqual([
      'faire-connaissance/honorine',
      'faire-connaissance/bruit-ambroise-dementi',
      'faire-connaissance/bruit-honorine-dementi',
      'la-veille-du-toit/pain-firmin',
      'la-veille-du-toit/pain-ambroise',
    ]);
  });

  it('l’avis d’une part à raconter ne vend pas ce que l’habitant a révélé (CC, CD)', () => {
    const place = gameContent().places.aubrune;
    // Les mots pleins que seul l'habitant dit: ni dans l'avis, ni dans l'objectif de l'étape.
    const told = {
      'faire-connaissance/honorine': /valise|tasses|train/i,
      'faire-connaissance/bruit-ambroise-dementi': /avalé|trait|mâché/i,
      'faire-connaissance/bruit-honorine-dementi': /recraché|tête/i,
      'la-veille-du-toit/pain-firmin': /train|registre/i,
      'la-veille-du-toit/pain-ambroise': /onze|minutes|croûte/i,
    };
    for (const [id, words] of Object.entries(told)) {
      const [quest = '', step] = id.split('/');
      const def = place?.quests[quest]?.chapters.flatMap((c) => c.steps).find((s) => s.id === step);
      if (def === undefined) throw new Error(id);
      expect(def.readHint, id).toBe(false);
      expect(def.doneText, id).not.toMatch(words);
      expect(def.objective, id).not.toMatch(words);
    }
  });

  it('un fait à deux-points tient aussi dans l’avis groupé: 51 signes au plus', () => {
    expect([...facts].filter(([, text]) => text.includes(' :') && text.length > 51)).toEqual([]);
  });

  // Hautefonte devra y entrer à son ouverture: ses fiches ne sont pas encore parmi les lieux livrés.
  it('tout fait d’étape des lieux livrés tient en 51 signes, deux-points ou non (DH06)', () => {
    const long = Object.values(gameContent().places)
      .filter((place) => !place.def.id.startsWith('essai-'))
      .flatMap((place) => Object.values(place.quests))
      .flatMap((q) => q.chapters.flatMap((c) => c.steps.map((s) => [q.id, s.id, s.doneText ?? ''])))
      .filter(([, , text = '']) => text.length > 51);
    expect(facts.size).toBeGreaterThan(100);
    expect(long).toEqual([]);
  });

  it('ni mot de studio, ni compte rendu creux, ni deux fois le même fait', () => {
    const hollow =
      /\ble duo\b|a donné sa version|a dit la vérité|a eu lieu|est (atteinte?|lue?)\b|est trouvé[ .]/;
    expect([...facts].filter(([, text]) => hollow.test(text))).toEqual([]);
    expect(new Set(facts.values()).size).toBe(facts.size);
  });

  it('les avis du réveil suivent la typographie de l’interface', () => {
    for (const bed of ['lit-simple', 'lit-double']) {
      const alarm = gameContent().props[bed]?.bricks.find((b) => b.brick === 'alarm');
      if (alarm?.brick !== 'alarm') throw new Error(bed);
      for (const text of Object.values(alarm.says)) expect(text).not.toMatch(/[^\u00a0]:(?!\d)/);
    }
  });
});
