// Cahier 4.10 et CA-32: une étape franchie par l'un, l'autre en reçoit une ligne, une seule fois;
// celui qui l'a franchie n'a rien, et rien ne paraît au chargement d'une partie.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { stepLine, stepsLine, type StepDone } from '../src/interface/etape-franchie';
import { createStoryReader } from '../src/interface/carnet/recits';
import { createStepLines, createStoryLot } from '../src/interface/carnet/recits-a-la-demande';
import { azertyLabel, createInterface } from '../src/interface/index';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { heardKey, startTalk } from '../src/simulation/dialogues/conversation';
import { UI_TUNING } from '../src/interface/reglages';
import { noticeTime } from '../src/interface/temps-avis';
import { fill, TEXTS } from '../src/interface/textes';
import { deliveryKey } from '../src/simulation/quetes/faits';
import { giveItem } from '../src/simulation/sac/actions';
import { stepText } from '../src/simulation/quetes/lecture';
import {
  concludingStory,
  toldDay,
  toldStories,
  type ToldStory,
} from '../src/simulation/quetes/recits';
import { remember } from '../src/simulation/regles/memoire';
import { installDom, type FakeElement, type FakePage } from './aides-dom';
import { AUBRUNE, afterStory, aubruneContent, placeOf } from './aides-fetes';
import { aubruneAt, open, openStep, passed } from './aides-suites-aubrune';
import { visit } from './aides-visite';
import { act, contextOf, wait } from './aides-l3';

const content = aubruneContent();
const QUEST = 'la-minute-d-ecart';
const STEP = 'confidence';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** L'acte 2 à l'étape de la confidence d'Honorine. */
function atStep(): Sim {
  const sim = afterStory(content, []);
  const quest = sim.world.progress.quests[QUEST];
  if (quest?.passed === undefined) throw new Error(QUEST);
  quest.done = false;
  quest.passed = quest.passed.slice(0, quest.passed.indexOf(STEP));
  remember(contextOf(sim), 'aubrune.acte2.confidence', 'ouvert', 'duo');
  return sim;
}

/** Les espaces insécables ne changent pas ce qui se lit. */
const plain = (text: string): string => text.replaceAll('\u00a0', ' ');

/** L'écran d'un joueur: ce que montre son avis, et chaque avis nouveau. */
function screen(page: FakePage, sim: Sim, me: PlayerIndex, veiled = (): boolean => false) {
  const root = document.createElement('div') as unknown as FakeElement;
  page.body.append(root);
  const listeners = new Set<(event: GameEvent) => void>();
  const ui = createInterface({
    storage: null,
    root: root as unknown as HTMLElement,
    view: {
      content,
      world: () => sim.world,
      localIndex: () => me,
      aim: () => null,
      onEvent: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    send: () => undefined,
    cameraYaw: () => 0,
    veiled,
    editorAtStart: false,
  });
  return {
    ui,
    emit(events: readonly GameEvent[]): void {
      for (const event of events) for (const listener of listeners) listener(event);
    },
    /** L'avis montré après `seconds` de plus, `''`: aucun. */
    notice(seconds = 0.1): string {
      for (let t = 0; t < seconds; t += 0.1) ui.frame(0.1);
      const node = root.querySelector('.notice');
      return node === null || node.hidden ? '' : plain(node.textContent);
    },
  };
}

/** Le même contenu, où cette étape a un texte d'étape finie. */
function withDoneText(
  from: Content,
  quest: string,
  step: string,
  doneText: string | undefined,
): Content {
  const place = placeOf(from);
  const line = place.quests[quest];
  if (line === undefined) throw new Error(quest);
  const chapters = line.chapters.map((c) => ({
    ...c,
    steps: c.steps.map((s) => {
      if (s.id !== step) return s;
      const told = { ...s, doneText: doneText ?? '' };
      if (doneText === undefined) Reflect.deleteProperty(told, 'doneText');
      return told;
    }),
  }));
  const quests = { ...place.quests, [quest]: { ...line, chapters } };
  return { ...from, places: { ...from.places, [AUBRUNE]: { ...place, quests } } };
}

/** Le `doneText` livré de cette étape. */
function factOf(quest: string, step: string): string {
  const steps = placeOf(content).quests[quest]?.chapters.flatMap((c) => c.steps) ?? [];
  return steps.find((s) => s.id === step)?.doneText ?? '?';
}

/** Le même contenu, sans aucun texte d'étape finie à Aubrune. */
function withoutDoneText(from: Content): Content {
  const place = placeOf(from);
  const quests = Object.fromEntries(
    Object.entries(place.quests).map(([id, q]) => [
      id,
      {
        ...q,
        chapters: q.chapters.map((c) => ({
          ...c,
          steps: c.steps.map((s) => {
            const step = { ...s };
            Reflect.deleteProperty(step, 'doneText');
            return step;
          }),
        })),
      },
    ]),
  );
  return { ...from, places: { ...from.places, [AUBRUNE]: { ...place, quests } } };
}

/** La conversation que cette étape attend. */
function talkOf(quest: string, step: string): string {
  const steps = placeOf(content).quests[quest]?.chapters.flatMap((c) => c.steps) ?? [];
  const done = steps.find((s) => s.id === step)?.done ?? [];
  return done.flatMap((c) => (c.type === 'talked' ? [c.dialogue] : []))[0] ?? '?';
}

function doneBy(by: PlayerIndex, quest: string, step: string) {
  return { type: 'quest_step_done', quest, step, by } as const;
}

describe('ligne « Étape franchie »', () => {
  for (const speaker of [0, 1] as const)
    it(`le joueur ${String(speaker)} parle seul: la ligne paraît chez l’autre, une fois`, async () => {
      const page = installDom();
      const sim = atStep();
      const screens = [screen(page, sim, 0), screen(page, sim, 1)] as const;
      const other = screens[speaker === 0 ? 1 : 0];
      // Partie chargée en cours d'histoire: aucune ligne pour les étapes déjà franchies.
      for (const s of screens) s.notice();
      await vi.dynamicImportSettled();
      for (const s of screens) expect(s.notice(1)).not.toContain('Étape franchie');

      const dialogue = placeOf(content).dialogues.find((d) => d.id === 'honorine-confidence');
      const events: GameEvent[] = [];
      expect(startTalk(contextOf(sim), speaker, 'honorine', dialogue)).toBe(true);
      const passed = (): boolean =>
        sim.world.progress.quests[QUEST]?.passed?.includes(STEP) === true;
      for (let i = 0; i < 20 && !passed(); i++) {
        const choosing = sim.world.players[speaker].talk?.node === 'n5';
        events.push(
          ...act(
            sim,
            speaker,
            choosing ? { type: 'talk_choose', option: 'emile' } : { type: 'talk_next' },
          ),
          ...wait(sim, 0.3),
        );
      }
      const steps = events.filter((e) => e.type === 'quest_step_done');
      expect(steps).toEqual([doneBy(speaker, QUEST, STEP)]);
      for (const s of screens) s.emit(steps);

      // Une ligne pour les deux choses: l'étape, et la conversation à relire.
      expect(other.notice()).toBe(
        `Étape franchie par ${sim.world.players[speaker].name}. ${factOf(QUEST, STEP)} À lire au carnet (C).`,
      );
      const said = factOf(QUEST, STEP);
      expect(screens[speaker].notice()).not.toContain(said);
      expect(other.notice(12)).not.toContain(said);
    });

  it('branchée dans l’interface: la recette puis chaque étape se lisent, une par une (CJ02, CJ03)', async () => {
    const page = installDom();
    const sim = afterStory(content, []);
    const guest = screen(page, sim, 1);
    guest.notice();
    await vi.dynamicImportSettled();
    const steps = Object.values(placeOf(content).quests)
      .flatMap((q) => q.chapters.flatMap((c) => c.steps.map((s) => ({ quest: q.id, s }))))
      .filter(({ s }) => !s.together && s.done.every((c) => c.type === 'deliver'))
      .filter(({ quest }, i, all) => all.findIndex((x) => x.quest === quest) === i)
      .slice(0, 3);
    const [recipe] = Object.values(content.recipes);
    if (recipe === undefined || steps.length < 3) throw new Error('recette ou étapes');
    guest.emit([
      ...steps.map(({ quest, s }) => doneBy(0, quest, s.id)),
      { type: 'reward_given', kind: 'recipe', id: recipe.id, by: 0 },
    ]);
    const seen: string[] = [];
    for (let i = 0; i < 450; i++) {
      const text = guest.notice();
      if (text !== '' && text !== seen.at(-1)) seen.push(text);
    }
    expect(seen[0]).toContain(recipe.name);
    expect(seen.slice(1)).toHaveLength(3);
    steps.forEach(({ quest, s }, k) => {
      expect(seen[k + 1]).toContain(factOf(quest, s.id));
    });
  });

  it('aucun avis d’étape ne recopie une consigne ni ne dépasse le plafond (CP03)', () => {
    let lines = 0;
    let missed = 0;
    for (const place of Object.values(content.places)) {
      const sim = afterStory(content, []);
      // Le pire cas: l'autre a tout entendu, ce joueur rien.
      for (const d of place.dialogues) remember(contextOf(sim), heardKey(place.def.id, d, 0), 1, 0);
      for (const quest of Object.values(place.quests)) {
        const steps = quest.chapters.flatMap((c) => c.steps);
        sim.world.progress.quests[quest.id] = {
          chapter: quest.chapters[0]?.id ?? '',
          step: steps[0]?.id ?? '',
          done: true,
          passed: steps.map((s) => s.id),
        };
        for (const s of steps) {
          const fact = `La chose est faite, ${'et bien faite, '.repeat(8)}merci.`;
          const variants =
            place.def.id === AUBRUNE
              ? [
                  content,
                  ...[fact, 'C’est fait.'].map((f) => withDoneText(content, quest.id, s.id, f)),
                ]
              : [content];
          for (const from of variants) {
            const line = stepLine(sim.world, from, 1, doneBy(0, quest.id, s.id));
            if (line === null) continue;
            lines += 1;
            if (line.stories.length > 0) missed += 1;
            const where = `${quest.id}/${s.id}`;
            expect(line.text.length, where).toBeLessThanOrEqual(UI_TUNING.stepLine.maxChars);
            expect(line.text, where).not.toContain(s.objective);
            // Le temps de lire n'est jamais coupé.
            const wanted =
              UI_TUNING.stepLine.baseMs + line.text.length * UI_TUNING.stepLine.perCharMs;
            expect(UI_TUNING.noticeMs + line.extraMs, where).toBeGreaterThanOrEqual(wanted);
          }
        }
      }
    }
    expect(lines).toBeGreaterThan(200);
    expect(missed).toBeGreaterThan(50);
  });

  it('recette et trophée: lus après le carnet, et rien ne les efface (CK02, CK03)', () => {
    const page = installDom();
    const sim = afterStory(content, []);
    const guest = screen(page, sim, 1);
    guest.notice();
    const [recipe] = Object.values(content.recipes);
    const [prop] = Object.values(content.props);
    if (recipe === undefined || prop === undefined) throw new Error('recette ou meuble');
    page.key('keydown', 'KeyC');
    guest.emit([
      { type: 'reward_given', kind: 'recipe', id: recipe.id, by: 0 },
      { type: 'trophy_granted', prop: prop.id },
    ] as unknown as GameEvent[]);
    expect(guest.notice(15)).toBe('');
    page.key('keydown', 'KeyC');
    expect(guest.notice(1)).toContain(recipe.name);
    guest.emit([{ type: 'pockets_full', player: 1 }] as unknown as GameEvent[]);
    const seen: string[] = [];
    for (let i = 0; i < 200; i++) {
      const text = guest.notice();
      if (text !== '' && text !== seen.at(-1)) seen.push(text);
    }
    expect(seen).toHaveLength(3);
    expect(seen[0]).not.toContain(recipe.name);
    expect(seen[1]).toContain(recipe.name);
    expect(seen[2]).toContain(prop.name);
  });

  it('la commande livrée à Firmin: l’avis et le récit parlent d’une étape finie (CM02, CN02)', () => {
    const at = placeOf(content)
      .quests[QUEST]?.chapters.flatMap((c) => c.steps)
      .find((s) => s.objectives !== undefined);
    if (at === undefined) throw new Error('étape en deux fois');
    // En une visite, ou les légumes puis les œufs.
    for (const visits of [
      [
        ['radis', 4],
        ['oeuf', 4],
      ],
      [['radis', 4]],
    ] as const) {
      const sim = afterStory(content, []);
      const quest = sim.world.progress.quests[QUEST];
      if (quest?.passed === undefined) throw new Error(QUEST);
      quest.done = false;
      quest.passed = quest.passed.filter((s) => s !== at.id);
      Reflect.deleteProperty(sim.world.progress.memory, 'aubrune.acte2.legumes-donnes');
      remember(contextOf(sim), 'aubrune.acte2.commande-jardin', 'ouvert', 'duo');
      for (const [item, count] of visits)
        expect(giveItem(contextOf(sim), 0, item, count)).toBe(count);
      const events: GameEvent[] = [];
      /** Le temps de lire: le moteur des quêtes voit la conversation ouverte. */
      const speak = (): void => {
        visit(sim, 0, 'firmin');
        expect(startTalk(contextOf(sim), 0, 'firmin')).toBe(true);
        events.push(...wait(sim, 0.4));
        act(sim, 0, { type: 'talk_close' });
        events.push(...wait(sim, 0.4));
      };
      speak();
      if (visits.length === 1) {
        expect(quest.passed).not.toContain(at.id);
        expect(giveItem(contextOf(sim), 0, 'oeuf', 4)).toBe(4);
      }
      if (!quest.passed.includes(at.id)) speak();
      const done = events.find((e) => e.type === 'quest_step_done' && e.step === at.id);
      if (done?.type !== 'quest_step_done') throw new Error('commande non livrée');
      const text = plain(stepLine(sim.world, content, 1, done)?.text ?? '');
      expect(text).toBe(
        `Étape franchie par ${sim.world.players[0].name}. La commande du jardin est livrée à Firmin. À lire au carnet (C).`,
      );
      for (const { text: partial } of at.objectives ?? []) expect(text).not.toContain(partial);
      const told = withDoneText(content, QUEST, at.id, 'La commande est livrée.');
      expect(stepLine(sim.world, told, 1, done)?.text).toContain('La commande est livrée.');
      expect(text).not.toContain(at.objective);
      expect(stepText(sim.world, told, 1, QUEST, at.id)).toBe('La commande est livrée.');
    }
  });

  it('remis ensemble, ou un geste à deux: le même avis chez les deux, rien à relire (BW02, BU05)', () => {
    const sim = afterStory(content, []);
    const lines = (quest: string, step: string): string[] =>
      ([0, 1] as const).map((me) => {
        const event = { type: 'quest_step_done', quest, step, by: null } as const;
        const line = stepLine(sim.world, content, me, event);
        expect(line?.stories).toEqual([]);
        return plain(line?.text ?? '');
      });
    for (const p of [0, 1] as const)
      remember(contextOf(sim), `entendu.aubrune.mado-forge.j${String(p)}`, 1, p);
    remember(contextOf(sim), deliveryKey(QUEST, 'hache-forgee'), true, 'duo');
    const [one, two] = lines(QUEST, 'hache-forgee');
    expect(one).toBe(`Étape franchie à deux. ${plain(factOf(QUEST, 'hache-forgee'))}`);
    expect(two).toBe(one);
    // Un geste à deux, avec ou sans texte d'étape finie; jamais l'ordre qu'on vient d'exécuter (AZ04).
    for (const text of lines('faire-connaissance', 'bruit-temoins'))
      expect(text).toBe('Étape franchie à deux. Le képi de Firmin a ses deux témoins.');
    for (const step of ['pose', 'soufflet', 'banc'])
      for (const text of lines('faire-connaissance', step))
        expect(text, step).toBe(`Étape franchie à deux. ${factOf('faire-connaissance', step)}`);
    // Personne en particulier (une nuit passée): l'avis ordinaire.
    for (const text of lines('le-train-de-5h12', 'nuit-pension'))
      expect(text).toBe(`Étape franchie. ${factOf('le-train-de-5h12', 'nuit-pension')}`);
  });

  it('un fait trop long pour la ligne: elle dit seulement la suite, une étape ou à deux', () => {
    const sim = afterStory(content, []);
    const title = placeOf(content).quests[QUEST]?.title ?? '?';
    const long = withDoneText(content, QUEST, 'hache-forgee', 'Mado a tapé. '.repeat(9));
    const alone = doneBy(0, QUEST, 'hache-forgee');
    expect(stepLine(sim.world, long, 1, alone)?.text).toBe(
      fill(TEXTS.notices.step.done, { suite: title }),
    );
    remember(contextOf(sim), deliveryKey(QUEST, 'hache-forgee'), true, 'duo');
    const shared = { ...alone, by: null };
    for (const me of [0, 1] as const)
      expect(stepLine(sim.world, long, me, shared)?.text).toBe(
        fill(TEXTS.notices.step.together, { suite: title }),
      );
  });

  it('deux étapes en une ligne: sous le plafond pour toute paire, même les deux faits les plus longs', () => {
    const sim = afterStory(content, []);
    const lines = Object.values(placeOf(content).quests)
      .flatMap((q) => q.chapters.flatMap((c) => c.steps.map((s) => doneBy(0, q.id, s.id))))
      .flatMap((e) => stepLine(sim.world, content, 1, e) ?? [])
      .sort((a, b) => (b.fact?.length ?? 0) - (a.fact?.length ?? 0));
    expect(lines.length).toBeGreaterThan(150);
    for (const [i, one] of lines.entries())
      for (const two of lines.slice(i + 1)) {
        const text = stepsLine([one, two], 'C')?.text ?? '';
        expect(text.length, text).toBeLessThanOrEqual(UI_TUNING.stepLine.maxChars);
      }
  });

  it('la hache remise ensemble à Mado: un avis commun, un récit entendu par les deux (CN04, BW02)', async () => {
    const page = installDom();
    const steps = placeOf(content).quests[QUEST]?.chapters.flatMap((c) => c.steps) ?? [];
    const at = steps.findIndex((s) => s.id === 'hache-forgee');
    const sim = aubruneAt(content, { [QUEST]: steps.slice(0, at).map((s) => s.id) });
    openStep(sim, 'aubrune.acte2.hache-forgee');
    const screens = [screen(page, sim, 0), screen(page, sim, 1)] as const;
    for (const s of screens) s.notice();
    await vi.dynamicImportSettled();
    // L'un a les pierres, l'autre les bûches: ils parlent ensemble à Mado.
    for (const p of [0, 1] as const) expect(open(sim, p, 'mado')).toBe('mado-forge');
    giveItem(contextOf(sim), 0, 'pierre', 3);
    giveItem(contextOf(sim), 1, 'buche', 2);
    const events = wait(sim, 0.5);
    expect(passed(sim, QUEST)).toContain('hache-forgee');
    for (const p of [0, 1] as const) events.push(...act(sim, p, { type: 'talk_close' }));
    wait(sim, 0.5);
    for (const s of screens) s.emit(events.filter((e) => e.type === 'quest_step_done'));
    for (const s of screens) {
      expect(s.notice(0.5)).toBe(`Étape franchie à deux. ${plain(factOf(QUEST, 'hache-forgee'))}`);
      expect(s.notice(15)).toBe('');
    }
    const story = toldStories(sim.world, content, QUEST).find((s) => s.id === 'mado-forge');
    expect(story?.heard).toEqual([true, true]);
  });

  it('les textes d’étape finie se lisent en intitulé des récits, jamais la consigne', () => {
    const sim = afterStory(content, []);
    for (const [quest, step, text] of [
      [QUEST, 'commande-jardin', 'La commande du jardin est livrée à Firmin.'],
      ['la-salle-d-eau', 'epargne', 'La douche est montée dans la troisième pièce.'],
      ['la-cuisine-d-emile', 'epargne', "La cuisinière d'Émile est remontée."],
    ] as const) {
      expect(stepText(sim.world, content, 1, quest, step), quest).toBe(text);
      expect(
        plain(stepLine(sim.world, content, 1, doneBy(0, quest, step))?.text ?? ''),
        quest,
      ).toBe(`Étape franchie par ${sim.world.players[0].name}. ${text}`);
    }
  });

  it('« à toi de dire le tien » s’efface dès la réponse (CR04)', () => {
    const page = installDom();
    const sim = afterStory(content, []);
    const guest = screen(page, sim, 1);
    guest.notice();
    const event = { type: 'decision_changed', decision: 'premier-passage', option: 'enfants' };
    guest.emit([{ ...event, player: 0, state: 'waiting' }] as unknown as GameEvent[]);
    expect(guest.notice(1)).toContain('à toi de dire le tien');
    // Il répond dans sa conversation, une seconde après: l'avis ne lui redemande rien.
    sim.world.players[1].talk = {
      villager: 'honorine',
      dialogue: 'honorine-quotidien',
      node: 'n1',
    };
    guest.emit([{ ...event, player: 1, state: 'agreed' }] as unknown as GameEvent[]);
    expect(guest.notice()).toBe('');
    sim.world.players[1].talk = null;
    expect(guest.notice(1)).toBe('« La fête des barrières fleuries » : c’est décidé, à deux');
    // Un désaccord qui tient se lit, avec le nom de la décision (CP01).
    guest.emit([
      { ...event, decision: 'baronne', player: 0, state: 'split' },
    ] as unknown as GameEvent[]);
    expect(guest.notice(5)).toContain('« La Baronne » : deux avis différents');
  });

  it('les lignes portent de vraies espaces insécables, contre les signes seuls en début de ligne', () => {
    const sim = afterStory(content, []);
    const event = doneBy(0, QUEST, 'commande-jardin');
    const told = doneBy(0, QUEST, STEP);
    remember(contextOf(sim), 'entendu.aubrune.honorine-confidence.j0', 1, 0);
    // Texte brut, sans l'aide `plain`: autour du nom de la suite, c'est l'espace elle-même qui est exigée.
    expect(stepLine(sim.world, content, 1, event)?.text).toContain('par Ada. La commande');
    const short = withDoneText(content, QUEST, STEP, 'C’est fait.');
    expect(stepLine(sim.world, short, 1, told)?.text).toContain(
      "«\u00a0La minute d'écart\u00a0». ",
    );
    const { step, decision, givenItem } = TEXTS.notices;
    for (const text of [...Object.values(step), ...Object.values(decision).slice(1), givenItem])
      expect(text).not.toMatch(/« | »| :|×[^\u00a0]|[^\u00a0]×/);
  });

  it('une conversation sans texte d’étape finie dit qui a parlé à qui, avec le bon article', () => {
    const sim = afterStory(content, []);
    remember(contextOf(sim), 'entendu.aubrune.honorine-confidence.j0', 1, 0);
    const read = (name: string): string => {
      // L'étape livrée a son texte: on le retire, comme dans un lieu qui n'en a pas.
      const place = placeOf(withDoneText(content, QUEST, STEP, undefined));
      const villagers = place.villagers.map((v) => (v.id === 'honorine' ? { ...v, name } : v));
      const named = {
        ...content,
        places: { ...content.places, [AUBRUNE]: { ...place, villagers } },
      };
      return stepLine(sim.world, named, 1, doneBy(0, QUEST, STEP))?.text ?? '';
    };
    const who = sim.world.players[0].name;
    expect(read('Honorine Valade')).toContain(`${who} a parlé à Honorine Valade.`);
    expect(read('Le Contrôleur')).toContain(`${who} a parlé au Contrôleur.`);
    expect(read('La cheffe de gare')).toContain(`${who} a parlé à la cheffe de gare.`);
  });

  it('étape franchie autrement qu’en parlant: l’avis ne dit pas « a parlé à » (CT01)', () => {
    const sim = afterStory(content, []);
    // Ada a écouté Berthe, puis ouvert la vanne du moulin au bout de l'Île.
    remember(contextOf(sim), 'entendu.aubrune.berthe-vanne.j0', 1, 0);
    const read = (quest: string, step: string): string =>
      plain(stepLine(sim.world, bare, 1, doneBy(0, quest, step))?.text ?? '');
    // Sans `doneText`, qu'une donnée peut recevoir un jour: c'est le repli qu'on éprouve.
    const bare = withoutDoneText(content);
    const title = placeOf(content).quests['ceux-qui-partent']?.title ?? '?';
    expect(read('ceux-qui-partent', 'moulin')).toBe(
      `Étape franchie dans « ${title} ». À lire au carnet (C).`,
    );
    // Aucune étape d'Aubrune conclue par un lieu, une remise ou un geste ne dit « a parlé ».
    for (const d of placeOf(content).dialogues)
      remember(contextOf(sim), heardKey(AUBRUNE, d, 0), 1, 0);
    let others = 0;
    for (const quest of Object.values(placeOf(content).quests))
      for (const s of quest.chapters.flatMap((c) => c.steps)) {
        if (!s.done.some((c) => ['reach', 'deliver', 'sown', 'harvested'].includes(c.type)))
          continue;
        others += 1;
        expect(read(quest.id, s.id), `${quest.id}/${s.id}`).not.toContain('a parlé');
      }
    expect(others).toBeGreaterThan(25);
  });

  it('sans texte d’étape finie ni rien à relire: la suite, puis qui a parlé à qui (CT06)', () => {
    const sim = afterStory(content, []);
    const quest = placeOf(content).quests['le-train-de-5h12'];
    const step = quest?.chapters
      .flatMap((c) => c.steps)
      .find((s) => s.done.some((c) => c.type === 'talked' && c.dialogue.startsWith('firmin')));
    if (quest === undefined || step === undefined) throw new Error('étape');
    const event = doneBy(0, quest.id, step.id);
    expect(plain(stepLine(sim.world, withoutDoneText(content), 1, event)?.text ?? '')).toBe(
      `Étape franchie dans « ${quest.title} ». ${sim.world.players[0].name} a parlé à Firmin Lacombe.`,
    );
    // Avec son texte, c'est le fait qui se lit.
    expect(plain(stepLine(sim.world, content, 1, event)?.text ?? '')).toBe(
      `Étape franchie par ${sim.world.players[0].name}. ${step.doneText ?? '?'}`,
    );
  });

  it('plusieurs conversations: l’avis et D prennent celle qui a conclu l’étape (CT02)', () => {
    const sim = afterStory(content, []);
    // Une truite de secours chez Achille, remise ensuite à Colette.
    for (const id of ['achille-truite-secours', 'colette-truite-merci'])
      remember(contextOf(sim), `entendu.aubrune.${id}.j0`, 1, 0);
    const line = stepLine(sim.world, content, 1, doneBy(0, 'la-guerre-de-la-soupe', 'truite'));
    expect(line?.stories.map((s) => s.id)).toEqual(['colette-truite-merci']);
  });

  it('à rang égal le même jour, la page ouverte est celle qui a conclu (CT02)', () => {
    for (const [first, last] of [
      ['firmin-oeufs-merci', 'firmin-radis-merci'],
      ['firmin-radis-merci', 'firmin-oeufs-merci'],
    ] as const) {
      const sim = afterStory(content, []);
      for (const id of [first, last]) remember(contextOf(sim), `entendu.aubrune.${id}.j0`, 1, 0);
      const line = stepLine(sim.world, content, 1, doneBy(0, QUEST, 'commande-jardin'));
      expect(line?.stories.map((s) => s.id)).toEqual([last]);
    }
  });

  it('la conversation concluante passe avant une plus récente; sinon l’habitant qui reçoit (CT02)', () => {
    const sim = afterStory(content, []);
    const step = (quest: string, id: string) => {
      const found = placeOf(content)
        .quests[quest]?.chapters.flatMap((c) => c.steps)
        .find((s) => s.id === id);
      if (found === undefined) throw new Error(id);
      return found;
    };
    const story = (id: string): ToldStory => ({
      kind: 'talk',
      id,
      place: AUBRUNE,
      quest: QUEST,
      step: STEP,
      title: '',
      heard: [true, false],
    });
    const pick = (at: ReturnType<typeof step>, ids: readonly string[]): string | undefined =>
      concludingStory(sim.world, content, at, ids.map(story))?.id;
    // Colette, sans la truite en poche: elle ne parle pas de la remise, mais c'est à elle qu'on donne.
    const colette = placeOf(content).dialogues.find(
      (d) => d.villager === 'colette' && d.once === null && d.when.length === 0,
    );
    if (colette === undefined) throw new Error('colette');
    for (const id of [
      'colette-truite-merci',
      colette.id,
      'honorine-confidence',
      'achille-truite-secours',
    ]) {
      sim.world.common.day += 1;
      remember(contextOf(sim), `entendu.aubrune.${id}.j0`, 1, 0);
    }
    const truite = step('la-guerre-de-la-soupe', 'truite');
    // Rang 3: la conversation que l'étape attend, plus ancienne que l'autre.
    for (const ids of [
      ['honorine-confidence', 'achille-truite-secours'],
      ['achille-truite-secours', 'honorine-confidence'],
    ])
      expect(pick(step(QUEST, STEP), ids)).toBe('honorine-confidence');
    // Rang 1: l'habitant qui reçoit, plus ancien que l'autre; rang 2: la remise, avant lui.
    for (const ids of [
      [colette.id, 'achille-truite-secours'],
      ['achille-truite-secours', colette.id],
    ])
      expect(pick(truite, ids)).toBe(colette.id);
    expect(pick(truite, [colette.id, 'colette-truite-merci'])).toBe('colette-truite-merci');
  });

  it('un récit de remise entre au carnet le jour de la remise (CT05)', () => {
    const sim = afterStory(content, []);
    const told: ToldStory = {
      kind: 'talk',
      id: 'colette-truite-merci',
      place: AUBRUNE,
      quest: 'la-guerre-de-la-soupe',
      step: 'truite',
      title: '',
      heard: [true, false],
    };
    Reflect.deleteProperty(sim.world.progress.memory, 'aubrune.soupe.truite');
    remember(contextOf(sim), 'entendu.aubrune.colette-truite-merci.j0', 1, 0);
    const heard = sim.world.common.day;
    expect(toldDay(sim.world, content, told)).toBe(heard);
    sim.world.common.day += 4;
    remember(contextOf(sim), deliveryKey(told.quest, told.step), true, 0);
    expect(toldDay(sim.world, content, told)).toBe(heard + 4);
  });

  it('en pause, le jeu donne une image de durée nulle: l’avis et le délai de C attendent (CS02)', async () => {
    // Le branchement: `main.ts` ne s'importe pas ici (canevas, plateforme), on lit sa seule ligne.
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    expect(main.match(/\bui\?*\.frame\([^;]*;/g)).toEqual([
      'ui?.frame(session.paused() ? 0 : frame.dt);',
    ]);
    // Ce qu'il donne: des images de durée nulle.
    const sim = afterStory(content, []);
    const other = screen(installDom(), sim, 1);
    other.notice();
    await vi.dynamicImportSettled();
    other.emit([doneBy(0, QUEST, 'commande-jardin')]);
    const shown = other.notice();
    expect(shown).not.toBe('');
    const before = noticeTime.ms;
    for (let i = 0; i < 2000; i++) other.ui.frame(0);
    expect(noticeTime.ms).toBe(before);
    expect(other.notice()).toBe(shown);
    expect(other.notice(12)).toBe('');
    expect(noticeTime.ms).toBeGreaterThan(before);
  });

  it('l’avis dit qui a franchi l’étape, sauf à deux ou sans personne (BH08)', () => {
    const sim = afterStory(content, []);
    const read = (quest: string, step: string, by: PlayerIndex | null): string =>
      plain(
        stepLine(sim.world, content, 1, { type: 'quest_step_done', quest, step, by })?.text ?? '',
      );
    const name = sim.world.players[0].name;
    const fact = plain(factOf('le-train-de-5h12', 'nuit-pension'));
    expect(read('le-train-de-5h12', 'nuit-pension', 0)).toBe(`Étape franchie par ${name}. ${fact}`);
    expect(read('le-train-de-5h12', 'nuit-pension', null)).toBe(`Étape franchie. ${fact}`);
    // Une conversation manquée: le prénom, le fait, et où relire.
    remember(contextOf(sim), 'entendu.aubrune.honorine-confidence.j0', 1, 0);
    expect(read(QUEST, STEP, 0)).toMatch(new RegExp(`^Étape franchie par ${name}`));
    expect(read(QUEST, STEP, 0)).toContain(plain(factOf(QUEST, STEP)));
    expect(read(QUEST, STEP, 0)).toMatch(/ À lire au carnet \(C\)\.$/);
    // Le plus long prénom: jamais le fait n'est perdu, et le plafond tient.
    sim.world.players[0].name = 'W'.repeat(16);
    for (const d of placeOf(content).dialogues)
      remember(contextOf(sim), heardKey(AUBRUNE, d, 0), 1, 0);
    for (const quest of Object.values(placeOf(content).quests))
      for (const s of quest.chapters.flatMap((c) => c.steps)) {
        const text = read(quest.id, s.id, 0);
        if (text === '') continue;
        expect(text.length, text).toBeLessThanOrEqual(UI_TUNING.stepLine.maxChars);
        expect(text).toContain(plain(factOf(quest.id, s.id)));
      }
  });

  it('récit manqué, mot pour mot: la suite cède, puis le prénom, « Étape franchie » en dernier', () => {
    const sim = afterStory(content, []);
    remember(contextOf(sim), 'entendu.aubrune.honorine-confidence.j0', 1, 0);
    const read = (fact: string, by: PlayerIndex | null): string =>
      plain(
        stepLine(sim.world, withDoneText(content, QUEST, STEP, fact), 1, {
          type: 'quest_step_done',
          quest: QUEST,
          step: STEP,
          by,
        })?.text ?? '',
      );
    const fact = (length: number): string => `${'M'.repeat(length - 1)}.`;
    sim.world.players[0].name = 'Alexandre-Marius';
    const suite = "dans « La minute d'écart »";
    const read1 = 'À lire au carnet (C).';
    expect(read(fact(5), 0)).toBe(
      `Étape franchie par Alexandre-Marius ${suite}. ${fact(5)} ${read1}`,
    );
    expect(read(fact(41), 0)).toBe(`Étape franchie par Alexandre-Marius. ${fact(41)} ${read1}`);
    expect(read(fact(42), 0)).toBe(`Étape franchie. ${fact(42)} ${read1}`);
    expect(read(fact(60), 0)).toBe(`Étape franchie. ${fact(60)} ${read1}`);
    expect(read(fact(70), 0)).toBe(`${fact(70)} ${read1}`);
    // Une suite au titre court tiendrait là où le prénom ne tient plus: elle ne revient pas.
    const [baronne, appat] = ['la-baronne', 'appat'];
    remember(contextOf(sim), `entendu.aubrune.${talkOf(baronne, appat)}.j0`, 1, 0);
    const short = withDoneText(content, baronne, appat, fact(42));
    const readShort = (by: PlayerIndex | null): string => {
      const event = { type: 'quest_step_done', quest: baronne, step: appat, by } as const;
      return plain(stepLine(sim.world, short, 1, event)?.text ?? '');
    };
    expect(readShort(null)).toBe(`Étape franchie dans « La Baronne ». ${fact(42)} ${read1}`);
    expect(readShort(0)).toBe(`Étape franchie. ${fact(42)} ${read1}`);
    // Sans auteur connu, la suite se nomme.
    expect(read(fact(30), null)).toBe(`Étape franchie ${suite}. ${fact(30)} ${read1}`);
    expect(read(fact(60), null)).toBe(`Étape franchie. ${fact(60)} ${read1}`);
  });

  it('tous les faits d’Aubrune, au plus long pseudo: la ligne commence par « Étape franchie »', () => {
    const sim = afterStory(content, []);
    sim.world.players[0].name = 'W'.repeat(16);
    for (const heard of [false, true]) {
      if (heard)
        for (const d of placeOf(content).dialogues)
          remember(contextOf(sim), heardKey(AUBRUNE, d, 0), 1, 0);
      let n = 0;
      for (const quest of Object.values(placeOf(content).quests))
        for (const s of quest.chapters.flatMap((c) => c.steps)) {
          const text = plain(
            stepLine(sim.world, content, 1, doneBy(0, quest.id, s.id))?.text ?? '',
          );
          if (text === '') continue;
          n += 1;
          expect(text).toMatch(/^Étape franchie(\.| par W{16}\.| par W{16} dans « .* »\.) /);
          expect(text.length, text).toBeLessThanOrEqual(UI_TUNING.stepLine.maxChars);
        }
      expect(n).toBeGreaterThan(150);
    }
  });

  it('les gestes viennent des deux joueurs: « à deux », sans nommer personne', () => {
    const sim = afterStory(content, []);
    const quest = 'le-train-de-5h12';
    const fact = plain(factOf(quest, 'nuit-pension'));
    const event: StepDone = { ...doneBy(0, quest, 'nuit-pension'), shared: true };
    // Les deux la lisent, le dernier à agir (`by`) aussi.
    for (const me of [0, 1] as const)
      expect(plain(stepLine(sim.world, content, me, event)?.text ?? '')).toBe(
        `Étape franchie à deux. ${fact}`,
      );
    // Groupée avec une autre faite à deux, la ligne le dit encore (CZ07).
    const pair = ['nuit-pension', 'abattre'].flatMap(
      (id) => stepLine(sim.world, content, 1, { ...doneBy(0, quest, id), shared: true }) ?? [],
    );
    expect(plain(stepsLine(pair, 'C')?.text ?? '')).toMatch(/^2 étapes franchies à deux\. /);
    // Sans texte écrit non plus, l'avis ne nomme pas le dernier qui a parlé.
    const bare = stepLine(sim.world, withoutDoneText(content), 1, {
      ...doneBy(0, QUEST, STEP),
      shared: true,
    });
    expect(plain(bare?.text ?? '')).toBe("Étape franchie à deux dans « La minute d'écart ».");
    // Chacun a entendu sa moitié: celle de l'autre reste à lire.
    remember(contextOf(sim), 'entendu.aubrune.honorine-confidence.j0', 1, 0);
    const half = stepLine(sim.world, content, 1, { ...doneBy(0, QUEST, STEP), shared: true });
    expect(plain(half?.text ?? '')).toBe(
      `Étape franchie à deux. ${plain(factOf(QUEST, STEP))} À lire au carnet (C).`,
    );
    expect(half?.stories.map((s) => s.id)).toEqual(['honorine-confidence']);
    const mine = stepLine(sim.world, content, 0, { ...doneBy(0, QUEST, STEP), shared: true });
    expect(mine?.stories).toEqual([]);
  });

  it('une moitié chacun chez Honorine, en vrai: les deux lisent « à deux », sans invitation à lire la moitié de l’autre (CY01, BO04)', async () => {
    for (const last of [0, 1] as const) {
      const first = last === 0 ? 1 : 0;
      const visits = 'faire-connaissance';
      const ids = placeOf(content).quests[visits]?.chapters.flatMap((c) =>
        c.steps.map((s) => s.id),
      );
      const sim = aubruneAt(content, {
        'le-train-de-5h12': true,
        [visits]: ids?.slice(0, ids.indexOf('honorine')) ?? [],
      });
      sim.world.minutes = 600;
      for (const key of ['honorine-suite', 'honorine-debut'])
        Reflect.deleteProperty(sim.world.progress.memory, `aubrune.voisins.${key}`);
      remember(contextOf(sim), 'aubrune.voisins.honorine', 'ouvert', 'duo');
      const page = installDom();
      const screens = [screen(page, sim, 0), screen(page, sim, 1)] as const;
      for (const s of screens) s.notice();
      await vi.dynamicImportSettled();

      const events: GameEvent[] = [];
      for (const [player, id] of [
        [first, 'honorine-debut'],
        [last, 'honorine-suite'],
      ] as const) {
        const dialogue = placeOf(content).dialogues.find((d) => d.id === id);
        if (dialogue === undefined) throw new Error(id);
        visit(sim, player, 'honorine');
        expect(startTalk(contextOf(sim), player, 'honorine', dialogue)).toBe(true);
        for (let i = 0; i < 8 && sim.world.players[player].talk !== null; i++) {
          act(sim, player, { type: 'talk_next' });
          events.push(...sim.events, ...wait(sim, 0.3));
        }
      }
      // L'événement du moteur, tel quel.
      const done = events.filter((e) => e.type === 'quest_step_done' && e.step === 'honorine');
      expect(done).toEqual([
        { type: 'quest_step_done', quest: visits, step: 'honorine', by: last, shared: true },
      ]);
      for (const s of screens) s.emit(done);
      const line = `Étape franchie à deux. ${plain(factOf(visits, 'honorine'))}`;
      const reader = createStoryReader(
        { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
        content,
        () => undefined,
      );
      // Elle se raconte au banc (`readHint: false`); le carnet la garde pour qui l'ouvre de lui-même.
      for (const [me, id, said] of [
        [last, 'honorine-debut', 'Un soir, un homme descend du train avec une valise vide'],
        [first, 'honorine-suite', "on y a mis deux tasses, et elle n'est jamais repartie"],
      ] as const) {
        expect(screens[me].notice()).toBe(line);
        reader.open(sim.world, me, visits);
        const right = reader.render(sim.world, me, '').right?.[0];
        expect(right?.dataset.page).toBe(`talk:${id}`);
        expect(right?.textContent).toContain(said);
      }
    }
  });

  it('`readHint: false` tait l’invitation dans la ligne groupée aussi', () => {
    const sim = afterStory(content, []);
    for (const id of ['honorine-debut', 'honorine-suite'])
      remember(contextOf(sim), `entendu.aubrune.${id}.j0`, 1, 0);
    const lines = ['honorine', 'achille'].flatMap(
      (id) => stepLine(sim.world, content, 1, doneBy(0, 'faire-connaissance', id)) ?? [],
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]?.stories).toEqual([]);
    expect(stepsLine(lines, 'C')?.stories).toEqual([]);
    expect(stepsLine(lines, 'C')?.text).not.toContain('carnet');
  });

  it('image au noir: ni l’avis ni le délai de C ne s’écoulent (CV05)', async () => {
    const sim = afterStory(content, []);
    let dark = false;
    const other = screen(installDom(), sim, 1, () => dark);
    other.notice();
    await vi.dynamicImportSettled();
    other.emit([doneBy(0, QUEST, 'commande-jardin')]);
    const shown = other.notice();
    expect(shown).not.toBe('');
    dark = true;
    const before = noticeTime.ms;
    for (let i = 0; i < 600; i++) other.ui.frame(0.1);
    expect(noticeTime.ms).toBe(before);
    dark = false;
    expect(other.notice()).toBe(shown);
    expect(other.notice(12)).toBe('');
    expect(noticeTime.ms).toBeGreaterThan(before);
  });

  it('un texte d’étape finie trop long perd le nom de la suite, jamais le fait (CQ08)', () => {
    const sim = afterStory(content, []);
    remember(contextOf(sim), 'entendu.aubrune.honorine-confidence.j0', 1, 0);
    const read = (fact: string): string =>
      plain(
        stepLine(sim.world, withDoneText(content, QUEST, STEP, fact), 1, doneBy(0, QUEST, STEP))
          ?.text ?? '',
      );
    const fact = 'La cuisine est refaite, et le pot-au-feu est chez Colette.';
    expect(read('C’est fait.')).toBe(
      "Étape franchie par Ada dans « La minute d'écart ». C’est fait. À lire au carnet (C).",
    );
    expect(read(fact)).toBe(`Étape franchie. ${fact} À lire au carnet (C).`);
  });

  it('don, pièce finie et décision: lus après le carnet; une simple avancée, non (CM03)', () => {
    const page = installDom();
    const sim = afterStory(content, []);
    const guest = screen(page, sim, 1);
    guest.notice();
    page.key('keydown', 'KeyC');
    const gift = { type: 'item_given', from: 0, to: 1, item: 'oeuf', count: 2 };
    const choice = { type: 'decision_changed', decision: 'baronne', player: 0, option: 'a' };
    const room = { type: 'room_progress', housing: 'maison-du-garde', room: 'cuisine' };
    guest.emit([
      gift,
      gift,
      { ...room, done: false },
      { ...room, done: true },
      { ...choice, state: 'split' },
      { ...choice, state: 'agreed' },
    ] as unknown as GameEvent[]);
    expect(guest.notice(15)).toBe('');
    page.key('keydown', 'KeyC');
    // On compte les apparitions: un avis rejoué au même texte en ferait deux.
    const seen: string[] = [];
    let before = '';
    for (let i = 0; i < 300; i++) {
      const text = guest.notice();
      if (text !== '' && text !== before) seen.push(text);
      before = text;
    }
    expect(seen).toHaveLength(3);
    // Les deux dons en une ligne, avec leur compte (CP06); le désaccord dépassé n'est pas dit (CP01).
    expect(seen[0]).toContain(`${content.items.oeuf?.name ?? '?'} × 4`);
    expect(seen[2]).toBe('« La Baronne » : c’est décidé, à deux');
  });

  it('chez l’invité, l’événement précède la progression: la ligne attend l’état et dit tout', async () => {
    const page = installDom();
    const sim = atStep();
    const guest = screen(page, sim, 1);
    guest.notice();
    await vi.dynamicImportSettled();
    guest.emit([doneBy(0, QUEST, STEP)]);
    expect(guest.notice(0.5)).not.toContain('Étape franchie');
    remember(contextOf(sim), 'entendu.aubrune.honorine-confidence.j0', 1, 0);
    sim.world.progress.quests[QUEST]?.passed?.push(STEP);
    expect(guest.notice()).toContain('À lire au carnet (C)');
  });

  it('lot pas encore là, ou en échec: la ligne attend, on réessaie, elle paraît une fois', async () => {
    const sim = afterStory(content, []);
    let clock = 0;
    let tries = 0;
    const lot = createStoryLot(
      () => {
        tries += 1;
        return tries === 1
          ? Promise.reject(new Error('lot absent'))
          : import('../src/interface/carnet/recits-lot');
      },
      () => clock,
    );
    const lines = createStepLines(content, { lot, now: () => clock, notebookKey: () => 'C' });
    lines.onEvent(doneBy(0, QUEST, STEP));
    const frame = async (): Promise<string | null> => {
      const line = lines.frame(sim.world, 1);
      await vi.dynamicImportSettled();
      return line?.text() ?? null;
    };
    expect(await frame()).toBeNull();
    // Échec: pas de nouvel essai à chaque image, un seul plus tard.
    for (let i = 0; i < 5; i++) expect(await frame()).toBeNull();
    expect(tries).toBe(1);
    clock = 6000;
    expect(await frame()).toBeNull();
    expect(tries).toBe(2);
    expect(await frame()).toMatch(/^Étape franchie/);
    expect(await frame()).toBeNull();
  });

  it('sans conversation manquée, la ligne ne dit que l’étape; rien si les deux y étaient', () => {
    const sim = afterStory(content, []);
    const steps = Object.values(placeOf(content).quests).flatMap((q) =>
      q.chapters.flatMap((c) => c.steps.map((s) => ({ quest: q.id, s }))),
    );
    const plain = steps.find(({ s }) => !s.together && s.done.every((c) => c.type === 'deliver'));
    const scene = steps.find(({ s }) => s.done.some((c) => c.type === 'scene_seen'));
    const vote = steps.find(({ s }) => s.decision !== undefined);
    if (plain === undefined || scene === undefined || vote === undefined) throw new Error('étapes');
    const line = (x: typeof plain, me: PlayerIndex) =>
      stepLine(sim.world, content, me, doneBy(0, x.quest, x.s.id));
    expect(line(plain, 1)?.text).toMatch(/^Étape franchie/);
    expect(line(plain, 1)?.text).not.toContain('carnet');
    expect(line(plain, 0)).toBeNull();
    expect(line(scene, 1)).toBeNull();
    expect(line(vote, 1)).toBeNull();
  });
});
