// Décision à deux au comptoir tenu (« La Baronne », fournil d'Achille): chacun la dit depuis le
// côté client, la réplique d'Achille ne rouvre pas la boutique derrière elle, et le rappel durable
// (bandeau du HUD, onglet Quêtes) nomme la décision, le choix de l'autre et comment répondre;
// en désaccord, les deux choix, et chacun peut changer d'avis. Test court.
import { describe, expect, it, vi } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createDecisionBanner, decisionReminderTexts } from '../src/interface/rappel-decision';
import { UI_TUNING } from '../src/interface/reglages';
import { noticeTime } from '../src/interface/temps-avis';
import { aimOf } from '../src/simulation/briques/visee';
import { talkView } from '../src/simulation/dialogues/conversation';
import type { Sim } from '../src/simulation/noyau/pas';
import { decisionKey } from '../src/simulation/quetes/decisions';
import { remember } from '../src/simulation/regles/memoire';
import { installDom, type FakeElement } from './aides-dom';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { put } from './aides-noyau';
import { newSim } from './aides';

type Json = Record<string, unknown>;
const Q = 'la-baronne';
const COUNTER = 'fournil-comptoir';
/** Côté client (rue) du comptoir du fournil (pièce en (68; 210), comptoir en (73; 212,5)), face au nord. */
const CLIENT: Readonly<Record<PlayerIndex, { x: number; y: number }>> = {
  0: { x: 72.6, y: 213.9 },
  1: { x: 73.6, y: 213.9 },
};
const NORTH = -Math.PI / 2;

/** Aubrune à 10 h, « La Baronne » à son étape de décision, les deux joueurs devant le comptoir. */
function atDecision(): Sim {
  const content = contentWith((files) => {
    const settings = files['commun/reglages.json'] as { start: Json };
    settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
  });
  const sim = newSim(content);
  wait(sim, 0.2);
  const story = sim.world.common.story;
  if (story !== undefined) story.scene = null;
  sim.world.progress.quests[Q] = {
    chapter: 'la-touche',
    step: 'decision',
    done: false,
    passed: ['legende', 'heure', 'appat', 'goujons', 'affut'],
  };
  remember(contextOf(sim), 'aubrune.baronne.legende', 'fait', 'duo');
  remember(contextOf(sim), 'aubrune.baronne.decision', 'ouvert', 'duo');
  for (const p of [0, 1] as const) sim.world.players[p].needs.hygiene = 100;
  sim.world.minutes = 600;
  wait(sim, 2);
  for (const p of [0, 1] as const) put(sim, p, CLIENT[p].x, CLIENT[p].y, NORTH);
  wait(sim, 0.1);
  return sim;
}

/** Touche d'action au comptoir, puis le dialogue jusqu'au bout avec cette option. */
function sayAtCounter(sim: Sim, player: PlayerIndex, option: string): string[] {
  put(sim, player, CLIENT[player].x, CLIENT[player].y, NORTH);
  expect(aimOf(sim, player)).toMatchObject({ id: COUNTER, verb: 'Parler', refusal: null });
  const events = act(sim, player, { type: 'act' });
  expect(events.some((e) => e.type === 'shop_opened')).toBe(false);
  const seen: string[] = [];
  for (let i = 0; i < 12; i++) {
    const talk = sim.world.players[player].talk;
    if (talk === null) break;
    seen.push(talk.node);
    const options = talkView(sim.content, sim.world, player)?.options ?? [];
    if (options.length === 0) act(sim, player, { type: 'talk_next' });
    else act(sim, player, { type: 'talk_choose', option });
  }
  return seen;
}

describe('décision à deux au comptoir tenu', () => {
  it('waiting, split, agreed: depuis le côté client, sans boutique derrière, avec un rappel durable', () => {
    const sim = atDecision();
    const [noa, sacha] = [sim.world.players[0].name, sim.world.players[1].name];
    expect(decisionReminderTexts(sim.world, sim.content, 0)).toEqual([]);

    // L'invité choisit seul: « Une voix », puis la conversation se clôt (pas d'offre de boutique).
    const first = sayAtCounter(sim, 1, 'friture');
    expect(first.at(-1)).toBe('une-voix');
    expect(sim.world.players[1].talk).toBeNull();
    const [waiting] = decisionReminderTexts(sim.world, sim.content, 0);
    expect(waiting?.head).toBe('Décision à deux : La Baronne');
    expect(waiting?.body).toBe(
      `${sacha} a choisi « On l'offre au café ». À toi : dis ton choix à Achille Pradel.`,
    );
    expect(decisionReminderTexts(sim.world, sim.content, 1)[0]?.body).toContain(
      `${noa} n’a pas encore dit le sien`,
    );
    // Celui qui a choisi, entendu ce jour: le comptoir lui ouvre la boutique.
    put(sim, 1, CLIENT[1].x, CLIENT[1].y, NORTH);
    expect(aimOf(sim, 1)).toMatchObject({ id: COUNTER, verb: 'Acheter' });

    // L'hôte dit l'autre choix: deux avis, les deux choix affichés chez chacun.
    expect(sayAtCounter(sim, 0, 'relacher').at(-1)).toBe('desaccord');
    const [split] = decisionReminderTexts(sim.world, sim.content, 0);
    expect(split?.split).toBe(true);
    expect(split?.body).toContain('Toi : « On la relâche »');
    expect(split?.body).toContain(`${sacha} : « On l'offre au café »`);
    expect(decisionReminderTexts(sim.world, sim.content, 1)[0]?.body).toContain(
      "Toi : « On l'offre au café »",
    );

    // Désaccord: chacun peut changer d'avis au comptoir, même après avoir entendu Achille.
    expect(sayAtCounter(sim, 1, 'relacher').at(-1)).toBe('fin');
    expect(decisionReminderTexts(sim.world, sim.content, 0)).toEqual([]);
    expect(decisionReminderTexts(sim.world, sim.content, 1)).toEqual([]);
  });

  it('le rappel se range à gauche en fenêtre étroite, et s’efface devant un titre de scène ou les quilles (DA05, DA08)', () => {
    const sim = atDecision();
    sayAtCounter(sim, 1, 'friture');
    const page = installDom();
    const root = document.createElement('div') as unknown as FakeElement;
    page.body.append(root);
    const banner = createDecisionBanner(root as unknown as HTMLElement, sim.content);
    const add = (className: string, under: FakeElement = root): FakeElement => {
      const node = document.createElement('div') as unknown as FakeElement;
      node.className = className;
      node.hidden = true;
      under.append(node);
      return node;
    };
    const [title, skittles] = [add('scene-title'), add('lpl-quilles')];
    const head = add('lpl-quilles-haut', skittles);
    let now = 0;
    const seen = (width: number): string => {
      root.clientWidth = width;
      now += UI_TUNING.reminderReadMs;
      banner.frame(sim.world, 0, false, now);
      const node = root.querySelector('.decision-rappel');
      if (node === null || node.hidden) return 'caché';
      return node.className.includes('decision-rappel--bord') ? 'à gauche' : 'au centre';
    };
    // 80rem: la largeur où il tient entre les besoins et l'avis.
    expect([1536, 1280, 1279, 960].map(seen)).toEqual([
      'au centre',
      'au centre',
      'à gauche',
      'à gauche',
    ]);
    title.hidden = false;
    expect(seen(1536)).toBe('caché');
    title.hidden = true;
    expect(seen(1536)).toBe('au centre');
    // Lancée mais pas commencée (invitation seule): il reste.
    skittles.hidden = false;
    expect(seen(1536)).toBe('au centre');
    head.hidden = false;
    expect(seen(1536)).toBe('caché');
    // La partie finie, tout l'écran des quilles se referme.
    skittles.hidden = true;
    expect(seen(1536)).toBe('au centre');
    skittles.hidden = false;
    // La décision attend toujours: il revient, au centre comme à gauche, autant de fois qu'il faut.
    for (const width of [1536, 960])
      for (const cover of [head, title]) {
        head.hidden = title.hidden = true;
        cover.hidden = false;
        expect(seen(width)).toBe('caché');
        cover.hidden = true;
        expect(seen(width)).toBe(width === 960 ? 'à gauche' : 'au centre');
      }
    // Pour un lecteur d'écran: une zone toujours là, dite une fois, pas redite à chaque retour.
    const zone = root.querySelector('.rappel-dit');
    expect(zone?.getAttribute('role')).toBe('status');
    expect(zone?.getAttribute('aria-live')).toBe('polite');
    expect(root.querySelector('.decision-rappel')?.getAttribute('role')).toBeNull();
    expect(root.querySelector('.decision-rappel')?.getAttribute('aria-hidden')).toBe('true');
    const said = zone?.textContent ?? '';
    expect(said).toContain('Décision à deux');
    expect(said).toContain('À toi : dis ton choix à Achille Pradel.');
    title.hidden = false;
    expect(seen(1536)).toBe('caché');
    expect(zone?.textContent).toBe(said);
    title.hidden = true;
    // Décidée: le rappel s'en va, et la zone se vide.
    sayAtCounter(sim, 0, 'friture');
    expect(seen(1536)).toBe('caché');
    expect(zone?.textContent).toBe('');
    vi.unstubAllGlobals();
  });

  it('l’avis d’abord; puis le rappel, entier le temps de se lire, replié ensuite, rouvert à chaque changement (DE05 à DE07, DF03)', () => {
    const sim = atDecision();
    const page = installDom();
    const root = document.createElement('div') as unknown as FakeElement;
    page.body.append(root);
    const banner = createDecisionBanner(root as unknown as HTMLElement, sim.content);
    const notice = document.createElement('div') as unknown as FakeElement;
    notice.className = 'notice';
    notice.hidden = true;
    root.append(notice);
    let now = 0;
    const heard: string[] = [];
    const run = (ms: number): string => {
      for (const end = now + ms; now < end;) {
        now += 50;
        banner.frame(sim.world, 0, false, now);
        const text = root.querySelector('.rappel-dit')?.textContent ?? '?';
        if (text !== heard.at(-1)) heard.push(text);
      }
      const node = root.querySelector('.decision-rappel');
      if (node === null || node.hidden) return 'caché';
      return node.className.includes('--repli') ? 'replié' : 'entier';
    };
    const long = 20_000;
    expect(run(500)).toBe('caché');
    // L'avis se lit: le rappel attend.
    notice.hidden = false;
    sayAtCounter(sim, 1, 'friture');
    expect(run(long)).toBe('caché');
    expect(heard).toEqual(['']);
    notice.hidden = true;
    expect(run(500)).toBe('entier');
    expect(heard).toHaveLength(2);
    // Une scène: il s'efface, son temps de lecture attend, et il ne se redit pas.
    root.classList.add('lpl-ui--scene');
    expect(run(long)).toBe('caché');
    root.classList.remove('lpl-ui--scene');
    expect(run(2000)).toBe('entier');
    expect(run(long)).toBe('replié');
    expect(heard).toHaveLength(2);
    // Le coup d'œil le déplie, le temps qu'il est ouvert (DJ01).
    noticeTime.glancing = true;
    expect(run(100)).toBe('entier');
    noticeTime.glancing = false;
    expect(run(100)).toBe('replié');
    // Des avis passent: déjà lu, il reste (DJ03).
    notice.hidden = false;
    expect(run(1000)).toBe('replié');
    notice.hidden = true;
    const line = (name: string): string =>
      (root.querySelector(`.decision-rappel__${name}`)?.textContent ?? '').replaceAll(
        '\u00a0',
        ' ',
      );
    const folded = (): string => ['suite', 'dit', 'tour'].map(line).join(' ').replace('  ', ' ');
    expect(folded()).toBe(
      `La Baronne : ${sim.world.players[1].name} dit « On l'offre au café ». À toi : vois Achille Pradel.`,
    );
    // Changé pendant que des avis passent: il reste replié, à jour, et se déplie quand ils ont fini.
    // Et tant qu'une conversation est ouverte, on écoute l'habitant: il ne se dit qu'ensuite (DK03).
    const talk = document.createElement('div') as unknown as FakeElement;
    talk.className = 'dialogue';
    root.append(talk);
    notice.hidden = false;
    sayAtCounter(sim, 0, 'relacher');
    expect(run(1000)).toBe('replié');
    expect(folded()).toContain('pas d’accord');
    notice.hidden = true;
    expect(run(long)).toBe('entier');
    expect(heard.at(-1)).toBe('');
    talk.hidden = true;
    expect(run(500)).toBe('entier');
    expect(heard.at(-1)).toContain('un seul de vous deux suffit');
    expect(run(long)).toBe('replié');
    // Changé pendant une scène: rien ne se dit tant qu'on ne le voit pas; entier quand il reparaît.
    root.classList.add('lpl-ui--scene');
    run(500);
    // Les deux avis s'échangent: toujours un désaccord, dit autrement.
    remember(contextOf(sim), decisionKey('baronne', 0), 'friture', 0);
    remember(contextOf(sim), decisionKey('baronne', 1), 'relachee', 1);
    run(1000);
    expect(heard.at(-1)).toBe('');
    root.classList.remove('lpl-ui--scene');
    expect(run(1000)).toBe('entier');
    expect(heard.at(-1)).toContain("Toi : « On l'offre au café »");
    expect(run(long)).toBe('replié');
    expect(folded()).toBe('La Baronne : pas d’accord. Parlez-en, puis vois Achille Pradel.');
    vi.unstubAllGlobals();
  });

  it('replié, celui qui a choisi lit qui doit encore répondre', () => {
    const sim = atDecision();
    sayAtCounter(sim, 1, 'friture');
    expect(decisionReminderTexts(sim.world, sim.content, 1)[0]?.short).toEqual({
      title: 'La Baronne\u00a0:',
      said: "tu dis «\u00a0On l'offre au café\u00a0».",
      turn: `À ${sim.world.players[0].name} de voir Achille Pradel.`,
    });
  });

  it('désaccord pendant que le jeu est derrière une autre fenêtre: il se dit au retour (DC02)', () => {
    const sim = atDecision();
    const page = installDom();
    const root = document.createElement('div') as unknown as FakeElement;
    page.body.append(root);
    const banner = createDecisionBanner(root as unknown as HTMLElement, sim.content);
    const said = (): string => root.querySelector('.rappel-dit')?.textContent ?? '?';
    let now = 0;
    const run = (ms: number): void => {
      for (const end = now + ms; now < end; now += 100) banner.frame(sim.world, 0, false, now);
    };
    Object.assign(document, { focused: false });
    sayAtCounter(sim, 0, 'relacher');
    sayAtCounter(sim, 1, 'friture');
    run(30_000);
    expect(said()).toBe('');
    Object.assign(document, { focused: true });
    run(500);
    expect(said()).toContain('un seul de vous deux suffit');
    expect(root.querySelector('.decision-rappel')?.className).not.toContain('--repli');
    vi.unstubAllGlobals();
  });
});
