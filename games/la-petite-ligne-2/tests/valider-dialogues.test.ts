// Contrôles croisés des dialogues et des étapes (audit du 28 décembre: C01, C03, C12, C46): chaque
// défaut remis dans les données est refusé, et le graphe d'Aubrune n'en a plus d'autre.
import { describe, expect, it } from 'vitest';
import type { DialogueDef } from '../src/donnees/schemas/dialogue';
import type { Effect } from '../src/donnees/schemas/regles';
import { checkDialogues, DIALOGUE_EXCEPTIONS } from '../src/simulation/quetes/valider-dialogues';
import { givesNotice } from '../src/simulation/quetes/valider';
import { contentWith } from './aides-l3';
import { gameContent, gameDataFiles } from './aides';

type Json = Record<string, unknown>;
const FOLDER = 'lieux/aubrune/dialogues';

/** Les données refusées, avec le message du chargement; vide si tout passe. */
function problems(edit: (dialogue: (id: string) => DialogueDef) => void): string {
  try {
    contentWith((files: Record<string, Json>) => {
      edit((id) => files[`${FOLDER}/${id}.json`] as unknown as DialogueDef);
    });
    return '';
  } catch (error) {
    return (error as Error).message;
  }
}

describe('contrôle des dialogues au chargement', () => {
  it('les données livrées passent, et chaque exception dit sa raison', () => {
    expect(problems(() => undefined)).toBe('');
    for (const [id, why] of Object.entries(DIALOGUE_EXCEPTIONS))
      expect(why, id).toMatch(/^(C\d\d, .*\(lot [A-Z]\)|voulu: |admis: |lieu d’essai)/);
  });

  it('une exception qui ne sert plus se retire de la liste', () => {
    const used = new Set<string>();
    for (const place of Object.values(contentWith(() => undefined).places))
      checkDialogues(place, [], used);
    expect([...used].sort()).toEqual(Object.keys(DIALOGUE_EXCEPTIONS).sort());
  });

  it('refuse un don qui se répète', () => {
    expect(
      problems((d) => {
        d('odette-graines').when.pop();
      }),
    ).toContain('odette-graines (don-repetable)');
  });

  it('refuse un nom de fait mal écrit, sous un `not`, dans une option ou sur un article', () => {
    expect(
      problems((d) => {
        d('firmin-radis-merci').when.push({
          type: 'not',
          condition: { type: 'remembered', key: 'aubrune.acte2.legumes-donnees' },
        });
      }),
    ).toContain(
      "firmin-radis-merci: aucune donnée n'écrit le fait « aubrune.acte2.legumes-donnees »",
    );
    expect(
      problems((d) => {
        const node = d('odette-vente').nodes.choix;
        if (node?.kind === 'choice')
          node.options[0]?.when.push({ type: 'remembered', key: 'aubrune.acte1.vente-odete' });
      }),
    ).toContain('dialogue odette-vente: aucune donnée');
    const shop = (): unknown =>
      contentWith((files: Record<string, Json>) => {
        const forge = files['lieux/aubrune/commerces/forge-cazals.json'] as unknown as {
          sells: { item: string; unlock?: unknown }[];
        };
        for (const line of forge.sells)
          if (line.item === 'arrosoir')
            line.unlock = { type: 'remembered', key: 'aubrune.acte1.arosoirs' };
      });
    expect(shop).toThrow(/article arrosoir: aucune donnée/);
  });

  it('refuse un don fait aux deux qu’une conversation par joueur peut répéter', () => {
    expect(
      problems((d) => {
        const node = d('armand-secret-redactions').nodes.etui;
        if (node?.kind === 'branch')
          node.cases[0]?.when.splice(0, 1, { type: 'money_at_least', amount: 1 });
      }),
    ).toContain('armand-secret-redactions (don-repetable)');
  });

  it('refuse une étape qui attend un dialogue que sa propre décision rend injouable (CR01)', () => {
    const load = (): unknown =>
      contentWith((files: Record<string, Json>) => {
        const line = files['lieux/aubrune/quetes/la-nuit-des-lumignons.json'] as unknown as {
          chapters: { steps: { decision?: unknown; done: unknown[] }[] }[];
        };
        for (const step of line.chapters.flatMap((c) => c.steps))
          if (step.decision !== undefined)
            step.done.push({ type: 'talked', dialogue: 'marthe-pour-qui', node: 'fin' });
      });
    expect(load).toThrow(/attend « marthe-pour-qui » par `talked`, que l'accord/);
  });

  it('refuse un fait dont le premier mot est mal écrit (BU04)', () => {
    expect(
      problems((d) => {
        d('firmin-radis-merci').when.push({ type: 'remembered', key: 'aubrnue.acte2.essai' });
      }),
    ).toContain('famille de fait inconnue « aubrnue »');
    // Et la suite du fait, dans les familles que le moteur écrit.
    for (const [key, said] of [
      ['dialogues.aubrune.firmin-commende', 'dialogue inconnu « firmin-commende »'],
      ['scenes.aubrnue.la-trappe', 'lieu inconnu « aubrnue »'],
      ['scenes.aubrune.la-trape', 'scène inconnue « la-trape »'],
      ['amitie.firmain.jour', 'habitant inconnu « firmain »'],
      ['habitants.aubrune.firmain', 'habitant inconnu « firmain »'],
    ] as const)
      expect(
        problems((d) => {
          d('firmin-radis-merci').when.push({ type: 'remembered', key });
        }),
        key,
      ).toContain(said);
  });

  it('aucune donnée livrée ne lit un fait d’essai, réservé aux tests (BU04)', () => {
    const read = JSON.stringify(gameDataFiles()).match(/"key":"essai\.[^"]*"/g);
    expect(read).toBeNull();
  });

  it('refuse une ligne `objectives` mal écrite, sur sa propre étape ou cachée (BU06)', () => {
    const load = (when: unknown[]) => (): unknown =>
      contentWith((files: Record<string, Json>) => {
        const line = files['lieux/aubrune/quetes/la-minute-d-ecart.json'] as unknown as {
          chapters: { steps: { id: string; objectives?: unknown[] }[] }[];
        };
        for (const step of line.chapters.flatMap((c) => c.steps))
          if (step.id === 'commande-jardin') step.objectives?.push({ when, text: 'Essai.' });
      });
    const given = { type: 'remembered', key: 'aubrune.acte2.legumes-donnes' };
    expect(load([{ ...given, type: 'remembred' }])).toThrow(/when\.0\.type.*"remembred"/s);
    expect(
      load([{ type: 'quest_step', quest: 'la-minute-d-ecart', step: 'commande-jardin' }]),
    ).toThrow(/« commande-jardin » qui vient après/);
    expect(load([given, { type: 'season_is', seasons: ['spring'] }])).toThrow(/jamais montré/);
  });

  it('réclame `doneText` quand l’objectif change en chemin ou cite une somme', () => {
    const without = (quest: string, id: string) => (): unknown =>
      contentWith((files: Record<string, Json>) => {
        const line = files[`lieux/aubrune/quetes/${quest}.json`] as unknown as {
          chapters: { steps: { id: string; doneText?: string }[] }[];
        };
        for (const step of line.chapters.flatMap((c) => c.steps))
          if (step.id === id) delete step.doneText;
      });
    expect(without('la-minute-d-ecart', 'commande-jardin')).toThrow(/`doneText` manque/);
    expect(without('la-salle-d-eau', 'epargne')).toThrow(/`doneText` manque/);
  });

  it('réclame un `doneText` court à toute étape qui donne un avis, pas aux étapes vécues à deux', () => {
    const load = (id: string, text: string | null) => (): unknown =>
      contentWith((files: Record<string, Json>) => {
        const line = files['lieux/aubrune/quetes/faire-connaissance.json'] as unknown as {
          chapters: { steps: { id: string; doneText?: string; together: boolean }[] }[];
        };
        for (const step of line.chapters.flatMap((c) => c.steps)) {
          if (step.id !== id) continue;
          delete step.doneText;
          if (text === null) step.together = true;
          else if (text !== '') step.doneText = text;
        }
      });
    expect(load('bruit-mado', '')).toThrow(/étape bruit-mado: `doneText` manque: l'avis/);
    expect(load('bruit-mado', 'a'.repeat(61))).toThrow(/`doneText` fait 61 signes, 60 au plus/);
    expect(load('bruit-mado', 'a'.repeat(60))).not.toThrow();
    expect(load('soufflet', null)).not.toThrow();
  });

  it('un plat attendu en remise, au nom trop long pour sa clé `plat-…`: refusé (AA06)', () => {
    const load = (length: number) => (): unknown =>
      contentWith((files: Record<string, Json>) => {
        const id = 'p'.repeat(length);
        files[`commun/objets/${id}.json`] = { ...files['commun/objets/pomme-cuite.json'], id };
        const recipe = files['commun/recettes/pomme-cuite.json'];
        files[`commun/recettes/${id}.json`] = { ...recipe, id, output: { item: id, count: 1 } };
        const line = files['lieux/aubrune/quetes/la-veillee-d-hiver.json'] as unknown as {
          chapters: { steps: { id: string; done: { type: string; item?: string }[] }[] }[];
        };
        for (const step of line.chapters.flatMap((c) => c.steps))
          if (step.id === 'pommes')
            for (const c of step.done) if (c.type === 'deliver') c.item = id;
      });
    expect(load(36)).toThrow(/étape pommes.*au nom trop long pour une remise/);
    expect(load(35)).not.toThrow(/au nom trop long/);
  });

  it('un `doneText` à deux-points: 51 signes passent, 52 sont refusés (BY07)', () => {
    const colon = (n: number): string => `Fait\u00a0:${'a'.repeat(n - 6)}`;
    expect(colon(51)).toHaveLength(51);
    const load = (text: string) => (): unknown =>
      contentWith((files: Record<string, Json>) => {
        const line = files['lieux/aubrune/quetes/faire-connaissance.json'] as unknown as {
          chapters: { steps: { id: string; doneText?: string }[] }[];
        };
        for (const step of line.chapters.flatMap((c) => c.steps))
          if (step.id === 'bruit-mado') step.doneText = text;
      });
    expect(load(colon(51))).not.toThrow();
    expect(load(colon(52))).toThrow(/`doneText` fait 52 signes, 51 au plus avec un deux-points/);
  });

  it('toute étape d’Aubrune qui peut donner un avis a son texte d’étape finie (CQ01)', () => {
    const steps = Object.values(gameContent().places.aubrune?.quests ?? {}).flatMap((q) =>
      q.chapters.flatMap((c) => c.steps.map((s) => ({ id: `${q.id}/${s.id}`, s }))),
    );
    const told = steps.filter(({ s }) => givesNotice(s));
    expect(told.length).toBeGreaterThanOrEqual(165);
    expect(told.filter(({ s }) => (s.doneText ?? '') === '').map(({ id }) => id)).toEqual([]);
    // Lu dans une ligne d'interface: sa typographie, l'espace insécable avant « : ; ! ? ».
    const loose = told.filter(({ s }) =>
      /[^\u00a0][:;!?»](?!\d)|«[^\u00a0]/.test(s.doneText ?? ''),
    );
    expect(loose.map(({ s }) => s.doneText)).toEqual([]);
    // « 5 h 12 », « 42 grammes »: un nombre ne se sépare pas de ce qu'il compte.
    const split = told.filter(({ s }) => /\d \p{L}|\bh \d/u.test(s.doneText ?? ''));
    expect(split.map(({ s }) => s.doneText)).toEqual([]);
  });

  it('refuse un réveil au choix sans scène d’avant l’aube', () => {
    const load = (): unknown =>
      contentWith((files: Record<string, Json>) => {
        const line = files['lieux/aubrune/quetes/ceux-qui-partent.json'] as unknown as {
          chapters: { steps: { id: string; alarm?: string }[] }[];
        };
        const first = line.chapters[0]?.steps[0];
        if (first !== undefined) first.alarm = 'asked';
      });
    expect(load).toThrow(/`alarm` sans scène d'avant l'aube/);
  });

  it('accepte une paie qui revient à intervalle: son fait daté la referme', () => {
    expect(
      problems((d) => {
        const seeds = d('odette-graines');
        seeds.when.pop();
        seeds.when.push({ type: 'days_since', key: 'aubrune.acte1.graines-recues', atLeast: 7 });
      }),
    ).toBe('');
  });

  it('refuse un don dans une conversation que l’étape franchit d’elle-même', () => {
    expect(
      problems((d) => {
        const eggs = d('colette-oeufs-merci');
        eggs.when.push({ type: 'not', condition: { type: 'remembered', key: 'aubrune.essai' } });
        eggs.nodes.a1 = {
          kind: 'effects',
          effects: [
            { type: 'give_item', item: 'pomme', count: 1 },
            { type: 'remember', key: 'aubrune.essai', value: true, by: 'duo' },
          ],
          next: 'a3',
        };
      }),
    ).toContain('colette-oeufs-merci (don-perdu)');
  });

  it('refuse une réplique d’attente qui cache une étape d’une autre suite', () => {
    const said = problems((d) => {
      d('colette-repas-attente').priority = 60;
    });
    expect(said).toContain('colette-repas-attente (reponse-masquee)');
    expect(said).toContain('colette-baronne');
  });

  it('refuse une étape qui attend la fin d’une conversation que son propre choix ferme', () => {
    const content = contentWith(() => undefined);
    const place = content.places.aubrune;
    if (place === undefined) throw new Error('aubrune');
    const at = place.dialogues.findIndex((d) => d.id === 'achille-decision');
    const decision = place.dialogues[at];
    if (decision === undefined) throw new Error('achille-decision');
    const quest = place.quests['la-baronne'];
    const choice = quest?.chapters.flatMap((c) => c.steps).find((s) => s.decision !== undefined)
      ?.decision?.id;
    if (quest === undefined || choice === undefined) throw new Error('la-baronne');
    const dialogues = [...place.dialogues];
    dialogues[at] = {
      ...decision,
      when: [
        ...decision.when,
        {
          type: 'not',
          condition: { type: 'decision_is', decision: choice, state: 'agreed' },
        },
      ],
    };
    const chapters = quest.chapters.map((c) => ({
      ...c,
      steps: c.steps.map((s) =>
        s.decision === undefined
          ? s
          : {
              ...s,
              done: [
                ...s.done,
                { type: 'talked' as const, dialogue: 'achille-decision', node: lastLine(decision) },
              ],
            },
      ),
    }));
    const found: string[] = [];
    checkDialogues(
      { ...place, dialogues, quests: { ...place.quests, 'la-baronne': { ...quest, chapters } } },
      found,
    );
    expect(found.join('\n')).toContain('achille-decision (fin-injouable)');
  });

  it('refuse une prise pour le duo que rien ne garde (BG01)', () => {
    const found = problems((dialogue) => {
      const leon = dialogue('leon-mures-merci');
      leon.when = leon.when.filter((c) => c.type !== 'not');
    });
    expect(found).toMatch(/leon-mures-merci \(prise-repetable\)/);
  });

  it('contrôle le deuxième mot des remises, des souvenirs, des objets et des lieux (BU04)', () => {
    const withKey = (key: string): string =>
      problems((dialogue) => {
        dialogue('leon-mures-merci').when.push({ type: 'remembered', key });
      });
    expect(withKey('remises.la-minute-d-ecart.hache-forgee')).toBe('');
    expect(withKey('souvenirs.nuit-blanche.j0')).toBe('');
    expect(withKey('remises.la-minutte.hache')).toMatch(/suite inconnue « la-minutte »/);
    expect(withKey('remises.la-minute-d-ecart.hache')).toMatch(/étape inconnue « hache »/);
    expect(withKey('souvenirs.nuit-blanch')).toMatch(/souvenir inconnu/);
    expect(withKey('objets.obtenu.brochett')).toMatch(/objet inconnu/);
    expect(withKey('commande.aubrnue.x')).toMatch(/lieu inconnu « aubrnue »/);
    expect(withKey('relu.aubrune.leon-mure')).toMatch(/dialogue inconnu/);
  });

  it('refuse une prise que rien ne retient, et une part donnée deux fois (BJ01)', () => {
    const bare = problems((dialogue) => {
      for (const node of Object.values(dialogue('leon-mures-merci').nodes))
        if (node.kind === 'effects')
          node.effects = node.effects.filter((e) => e.type === 'take_item');
    });
    expect(bare).toMatch(/leon-mures-merci \(prise-repetable\)/);
    const part = problems((dialogue) => {
      const debut = dialogue('honorine-debut');
      debut.when = debut.when.filter((c) => c.type !== 'not');
      const { n1 } = debut.nodes;
      if (n1?.kind === 'line') n1.next = 'dit';
      delete debut.nodes.tri;
    });
    expect(part).toMatch(/honorine-debut \(part-repetable\)/);
  });

  /** « Léon et les mûres » sans sa garde, et ce que son bloc fait en plus de prendre. */
  const openTaking = (extra: readonly Effect[], keep: readonly Effect['type'][]): string =>
    problems((dialogue) => {
      const leon = dialogue('leon-mures-merci');
      leon.when = leon.when.filter((c) => c.type !== 'not');
      for (const node of Object.values(leon.nodes))
        if (node.kind === 'effects')
          node.effects = [...node.effects.filter((e) => keep.includes(e.type)), ...extra];
    });
  const bond: Effect = { type: 'change_bond', villager: 'leon', points: 5 };

  it.each([
    ['une amitié, le fait du duo écrit', [bond], ['take_item', 'remember']],
    ['une amitié, sans aucun fait', [bond], ['take_item']],
    [
      'de l’argent rendu, le fait du duo écrit',
      [{ type: 'give_money', amount: 100 }],
      ['take_item', 'remember'],
    ],
  ] as const)(
    'refuse une prise ouverte à deux, quoi que le bloc fasse d’autre: %s (BM02)',
    (_, extra, keep) => {
      expect(openTaking(extra, keep)).toMatch(/leon-mures-merci \(prise-repetable\)/);
    },
  );

  it('laisse chacun faire son propre échange: une pièce rendue, un repas payé une fois (BM02)', () => {
    const automatic = (id: string): readonly Effect['type'][][] =>
      Object.values(
        contentWith(() => undefined).places.aubrune?.dialogues.find((d) => d.id === id)?.nodes ??
          {},
      ).flatMap((n) => (n.kind === 'effects' ? [n.effects.map((e) => e.type)] : []));
    // Un objet rendu contre l'objet pris, sans fait du duo: la deuxième hache, la confiture.
    for (const id of ['mado-hache-moitie', 'rosalie-confiture'])
      expect(automatic(id).some((t) => t.includes('give_item') && !t.includes('remember'))).toBe(
        true,
      );
    // Un service payé une fois par joueur, admis pour cela seul.
    expect(automatic('achille-boutique')).toContainEqual(['take_money', 'change_need']);
    expect(problems(() => undefined)).toBe('');
    expect(
      problems((dialogue) => {
        dialogue('achille-boutique').once = null;
      }),
    ).toMatch(/achille-boutique \(prise-repetable\)/);
    expect(
      problems((dialogue) => {
        for (const node of Object.values(dialogue('mado-hache-moitie').nodes))
          if (node.kind === 'effects')
            node.effects = [
              ...node.effects,
              { type: 'remember', key: 'aubrune.essai', value: true, by: 'duo' },
            ];
      }),
    ).toMatch(/mado-hache-moitie \(prise-repetable\)/);
  });

  it('refuse une vente choisie que rien ne ferme au second (BI02)', () => {
    for (const id of ['odette-vente', 'achille-vente'])
      expect(
        problems((dialogue) => {
          const sale = dialogue(id);
          sale.when = sale.when.filter((c) => c.type !== 'not');
        }),
      ).toMatch(new RegExp(`${id} \\(prise-repetable\\)`));
  });

  it('une part gardée par le seul fait du joueur est refusée: l’autre recevrait la même (BJ01)', () => {
    const part = problems((dialogue) => {
      const debut = dialogue('honorine-debut');
      debut.when = [
        ...debut.when.filter((c) => c.type !== 'not'),
        {
          type: 'not',
          condition: {
            type: 'remembered',
            key: 'aubrune.voisins.honorine-moitie',
            of: 'actor',
          },
        },
      ];
      const { n1 } = debut.nodes;
      if (n1?.kind === 'line') n1.next = 'dit';
      delete debut.nodes.tri;
    });
    expect(part).toMatch(/honorine-debut \(part-repetable\)/);
  });

  it('refuse une étape qui attend un nœud qu’un embranchement contourne (BM01)', () => {
    const place = contentWith(() => undefined).places.aubrune;
    const quest = place?.quests['la-guerre-de-la-soupe'];
    if (place === undefined || quest === undefined) throw new Error('la-guerre-de-la-soupe');
    const chapters = quest.chapters.map((c) => ({
      ...c,
      steps: c.steps.map((s) =>
        s.id === 'legumes'
          ? { ...s, done: [{ type: 'talked' as const, dialogue: 'margot-legumes', node: 'fin' }] }
          : s,
      ),
    }));
    const found: string[] = [];
    checkDialogues(
      { ...place, quests: { ...place.quests, [quest.id]: { ...quest, chapters } } },
      found,
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/margot-legumes \(fin-injouable\).*legumes/);
  });

  it('`readHint` ne vaut que sur une étape qu’une conversation franchit, et seulement à faux (BO04)', () => {
    const hinted =
      (id: string, value: unknown): (() => unknown) =>
      () =>
        contentWith((files: Record<string, Json>) => {
          const quest = files['lieux/aubrune/quetes/faire-connaissance.json'] as unknown as {
            chapters: { steps: Json[] }[];
          };
          const step = quest.chapters.flatMap((c) => c.steps).find((s) => s.id === id);
          if (step === undefined) throw new Error(id);
          step.readHint = value;
        });
    expect(hinted('jeanne', false)).not.toThrow();
    expect(hinted('bruit-demain', false)).toThrow(/bruit-demain.*`readHint` sans conversation/);
    expect(hinted('honorine', true)).toThrow(/readHint/);
  });

  it('refuse un habitant ou un point inconnu visé par une ligne d’objectif (BI04)', () => {
    const aimed =
      (target: Json): (() => unknown) =>
      () =>
        contentWith((files: Record<string, Json>) => {
          const quest = files['lieux/aubrune/quetes/faire-connaissance.json'] as unknown as {
            chapters: { steps: { objectives?: Json[] }[] }[];
          };
          const line = quest.chapters
            .flatMap((c) => c.steps)
            .find((s) => s.objectives !== undefined)?.objectives?.[0];
          if (line === undefined) throw new Error('objectives');
          line.target = target;
        });
    expect(aimed({ villager: 'firmin' })).not.toThrow();
    expect(aimed({ villager: 'firmain' })).toThrow(/firmain/);
    expect(aimed({ point: 'quai-nulle-part' })).toThrow(/quai-nulle-part/);
  });
});

/** Une réplique qui vient après une autre réplique: on peut fermer avant de l'atteindre. */
function lastLine(dialogue: DialogueDef): string {
  for (const node of Object.values(dialogue.nodes)) {
    if (node.kind !== 'line' || node.next === null) continue;
    if (dialogue.nodes[node.next]?.kind === 'line') return node.next;
  }
  throw new Error('aucune suite de répliques');
}
