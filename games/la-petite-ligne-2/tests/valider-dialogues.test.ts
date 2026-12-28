// Contrôles croisés des dialogues et des étapes (audit du 28 décembre: C01, C03, C12, C46): chaque
// défaut remis dans les données est refusé, et le graphe d'Aubrune n'en a plus d'autre.
import { describe, expect, it } from 'vitest';
import type { DialogueDef } from '../src/donnees/schemas/dialogue';
import { checkDialogues, DIALOGUE_EXCEPTIONS } from '../src/simulation/quetes/valider-dialogues';
import { contentWith } from './aides-l3';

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
});

/** Une réplique qui vient après une autre réplique: on peut fermer avant de l'atteindre. */
function lastLine(dialogue: DialogueDef): string {
  for (const node of Object.values(dialogue.nodes)) {
    if (node.kind !== 'line' || node.next === null) continue;
    if (dialogue.nodes[node.next]?.kind === 'line') return node.next;
  }
  throw new Error('aucune suite de répliques');
}
