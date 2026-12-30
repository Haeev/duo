// Petites demandes d'habitants (plan de fin d'Aubrune, 3.5): sur 14 jours simulés, jamais deux
// demandes le même jour ni le même habitant deux jours de suite; une demande factice ajoutée par
// les données seules sort sans autre changement; une demande honorée donne sa récompense; une
// scène d'histoire qui mobilise l'habitant écarte ou suspend sa demande; les gabarits sont à jour.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ContentError, loadContent, type Content } from '../src/donnees/charger';
import { bondOf } from '../src/simulation/dialogues/amitie';
import { pickDialogue, startTalk, talkView } from '../src/simulation/dialogues/conversation';
import { basePrice, offerFor } from '../src/simulation/commerces/prix';
import { SHOP_TUNING } from '../src/simulation/commerces/reglages';
import { REQUESTS, requestKey } from '../src/simulation/demandes/reglages';
import { openRequest, sceneCast, todaysRequest } from '../src/simulation/demandes/lecture';
import { allowedSeasons } from '../src/simulation/demandes/valider';
import { idleInput } from '../src/simulation/noyau/entrees';
import { step as advance, type Sim } from '../src/simulation/noyau/pas';
import { recall, remember } from '../src/simulation/regles/memoire';
import { addItem, countItem } from '../src/simulation/sac/inventaire';
import { plan } from '../outils/nouveau';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { dataFiles, newSim } from './aides';

type Json = Record<string, unknown>;

const AUBRUNE = 'aubrune';
const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));

function aubrune(files: Record<string, Json>): void {
  const settings = files['commun/reglages.json'] as { start: Json };
  settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
}

const content = contentWith(aubrune);

/** Une partie à Aubrune sans scène en cours, au jour et à l'heure dits (puis un contrôle d'une seconde). */
function simAt(c: Content, seed: number, day: number): Sim {
  const sim = newSim(c, seed);
  wait(sim, 0.2);
  clearStory(sim);
  goTo(sim, day);
  return sim;
}

function clearStory(sim: Sim): void {
  const story = sim.world.common.story;
  if (story === undefined) return;
  story.scene = null;
  story.queue = [];
}

function goTo(sim: Sim, day: number): void {
  sim.world.common.day = day;
  sim.world.minutes = 600;
  wait(sim, 1.1);
}

/** Demande du jour (identifiant, habitant) ou `null`. */
function today(sim: Sim): { id: string; villager: string } | null {
  const found = todaysRequest(sim.content, sim.world);
  if (found === null || found.state === 'none') return null;
  return { id: found.request.id, villager: found.request.villager };
}

/** Un habitant que l'une des scènes d'Aubrune met en jeu, et cette scène. */
function castMember(c: Content): { villager: string; scene: string } {
  for (const scene of Object.values(c.places[AUBRUNE]?.scenes ?? {}))
    for (const villager of sceneCast(scene))
      if (c.places[AUBRUNE]?.villagers.some((v) => v.id === villager) === true)
        return { villager, scene: scene.id };
  throw new Error('aucune scène avec un habitant');
}

/** L'habitant de la demande est au bourg dès le début: un absent ne demande rien. */
function present(files: Record<string, Json>, villager: string): void {
  const def = files[`lieux/aubrune/habitants/${villager}.json`] as { life: Json };
  def.life = { ...def.life, arrives: null };
}

/** Contenu où une seule demande factice existe, chance 1, dès le jour 1, pour cet habitant. */
function onlyFake(villager: string, extra: Partial<Json> = {}): Content {
  return contentWith((files) => {
    aubrune(files);
    for (const path of Object.keys(files))
      if (path.startsWith('lieux/aubrune/demandes/')) Reflect.deleteProperty(files, path);
    const rules = files['lieux/aubrune/demandes.json'] as Json;
    files['lieux/aubrune/demandes.json'] = { ...rules, chance: 1, firstDay: 1 };
    present(files, villager);
    files['lieux/aubrune/demandes/factice.json'] = {
      schema: 1,
      id: 'factice',
      villager,
      title: 'Une pomme factice',
      item: 'pomme',
      count: 1,
      when: [],
      ask: ['Une pomme, vite.'],
      emote: null,
      thanks: 'Merci.',
      reward: { money: 100, items: [{ item: 'oeuf', count: 1 }], bond: 4 },
      pourquoi: 'Demande de test.',
      ...extra,
    };
  });
}

describe('tirage sur quatorze jours', () => {
  it('jamais deux demandes le même jour, jamais le même habitant deux jours de suite', () => {
    let total = 0;
    for (const seed of [1, 7, 42, 99]) {
      const sim = simAt(content, seed, 3);
      let previous: { day: number; villager: string } | null = null;
      for (let day = 3; day < 17; day++) {
        goTo(sim, day);
        const asked = today(sim);
        if (asked === null) continue;
        total++;
        if (previous !== null && day - previous.day === 1)
          expect(asked.villager, `graine ${String(seed)}, jour ${String(day)}`).not.toBe(
            previous.villager,
          );
        previous = { day, villager: asked.villager };
      }
    }
    // Six jours sur dix: sur quatre parties de quatorze jours, il y en a.
    expect(total).toBeGreaterThan(10);
  });

  it('une demande est la même toute la journée et ne change pas au contrôle suivant', () => {
    const sim = simAt(content, 7, 5);
    const first = today(sim);
    wait(sim, 3);
    expect(today(sim)).toEqual(first);
  });

  it('respecte les saisons de ses fiches (printemps: pas de mûres, pas de girolles)', () => {
    const list = content.places[AUBRUNE]?.requests?.list ?? [];
    const spring = list.filter((r) => allowedSeasons(r).includes('spring')).map((r) => r.id);
    expect(spring).not.toContain('martial-mures');
    expect(spring).not.toContain('honorine-girolles');
    expect(list.length).toBeGreaterThanOrEqual(8);
    expect(list.length).toBeLessThanOrEqual(12);
  });
});

describe('une demande factice', () => {
  it('sort par les données seules, avec son dialogue', () => {
    const c = onlyFake('colette');
    const sim = simAt(c, 7, 4);
    expect(today(sim)).toEqual({ id: 'factice', villager: 'colette' });
    expect(pickDialogue(sim, 0, 'colette')?.id).toBe('demande-factice');
    // Un habitant qui n'a pas de demande garde son quotidien.
    expect(pickDialogue(sim, 0, 'mado')?.id).not.toBe('demande-factice');
    expect(openRequest(sim.content, sim.world)?.villager ?? 'colette').toBe('colette');
  });

  it('une demande honorée donne argent, objet et lien, et ne se redemande pas ce jour', () => {
    const sim = simAt(onlyFake('colette'), 7, 4);
    const me = sim.world.players[0];
    expect(addItem(sim.content, me, 'pomme', 1)).toBe(0);
    const money = me.money;
    const bond = bondOf(sim, 'colette', 0);
    const eggs = countItem(me, 'oeuf');
    expect(startTalk(contextOf(sim), 0, 'colette')).toBe(true);
    for (let i = 0; i < 6 && talkView(sim.content, sim.world, 0)?.options.length === 0; i++)
      act(sim, 0, { type: 'talk_next' });
    const view = talkView(sim.content, sim.world, 0);
    expect(view?.options.map((o) => o.id)).toEqual(['donner', 'plus-tard']);
    act(sim, 0, { type: 'talk_choose', option: 'donner' });
    expect(countItem(me, 'pomme')).toBe(0);
    expect(countItem(me, 'oeuf')).toBe(eggs + 1);
    expect(me.money).toBe(money + 100);
    expect(bondOf(sim, 'colette', 0)).toBeGreaterThanOrEqual(bond + 4);
    expect(recall(sim.world, requestKey(AUBRUNE, 'etat'))?.v).toBe('done');
    expect(recall(sim.world, requestKey(AUBRUNE, 'faites'))?.v).toBe(1);
    for (let i = 0; i < 6 && sim.world.players[0].talk !== null; i++)
      act(sim, 0, { type: 'talk_next' });
    expect(pickDialogue(sim, 0, 'colette')?.id).not.toBe('demande-factice');
    wait(sim, 3);
    expect(recall(sim.world, requestKey(AUBRUNE, 'etat'))?.v).toBe('done');
  });

  it('les deux la remettent au même pas: une seule remise, une seule récompense (BM02)', () => {
    const sim = simAt(onlyFake('colette'), 7, 4);
    const pair = [0, 1] as const;
    for (const p of pair) {
      expect(addItem(sim.content, sim.world.players[p], 'pomme', 1)).toBe(0);
      expect(startTalk(contextOf(sim), p, 'colette')).toBe(true);
      for (let i = 0; i < 6 && talkView(sim.content, sim.world, p)?.options.length === 0; i++)
        act(sim, p, { type: 'talk_next' });
    }
    const money = sim.world.players.map((p) => p.money);
    const give = (player: 0 | 1) =>
      ({ player, intent: { type: 'talk_choose', option: 'donner' } }) as const;
    advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], [give(0), give(1)]);
    expect(sim.world.players.map((p) => countItem(p, 'pomme'))).toEqual([0, 1]);
    expect(sim.world.players.map((p, i) => p.money - (money[i] ?? 0))).toEqual([100, 0]);
    expect(recall(sim.world, requestKey(AUBRUNE, 'faites'))?.v).toBe(1);
    // Le second a sa réponse, puis la conversation se ferme d'elle-même.
    expect(talkView(sim.content, sim.world, 1)?.text).toMatch(/^Ta moitié vient de m'apporter/);
    act(sim, 1, { type: 'talk_next' });
    expect(sim.world.players[1].talk).toBeNull();
  });

  it('une scène met la demande en pause pendant la conversation: le don reste bon (BP06)', () => {
    const sim = simAt(onlyFake('colette'), 7, 4);
    expect(addItem(sim.content, sim.world.players[0], 'pomme', 1)).toBe(0);
    expect(startTalk(contextOf(sim), 0, 'colette')).toBe(true);
    for (let i = 0; i < 6 && talkView(sim.content, sim.world, 0)?.options.length === 0; i++)
      act(sim, 0, { type: 'talk_next' });
    remember(contextOf(sim), requestKey(AUBRUNE, 'etat'), REQUESTS.states.paused, 'duo');
    act(sim, 0, { type: 'talk_choose', option: 'donner' });
    expect(countItem(sim.world.players[0], 'pomme')).toBe(0);
    expect(recall(sim.world, requestKey(AUBRUNE, 'etat'))?.v).toBe('done');
    // Personne n'avait rien remis: la réplique du second ne se dit pas (BX01).
    expect(talkView(sim.content, sim.world, 0)?.text).not.toMatch(/Ta moitié vient de/);
  });

  it('l’autre vient de la remettre: qui n’a pas l’objet ne s’en occupe plus (BX06)', () => {
    const sim = simAt(onlyFake('colette'), 7, 4);
    expect(addItem(sim.content, sim.world.players[0], 'pomme', 1)).toBe(0);
    for (const p of [0, 1] as const) {
      expect(startTalk(contextOf(sim), p, 'colette')).toBe(true);
      for (let i = 0; i < 6 && talkView(sim.content, sim.world, p)?.options.length === 0; i++)
        act(sim, p, { type: 'talk_next' });
    }
    act(sim, 0, { type: 'talk_choose', option: 'donner' });
    act(sim, 1, { type: 'talk_choose', option: 'plus-tard' });
    expect(talkView(sim.content, sim.world, 1)?.text).toMatch(/^Ta moitié vient de m'apporter/);
    act(sim, 1, { type: 'talk_next' });
    expect(sim.world.players[1].talk).toBeNull();
  });

  it.each([
    ['colette-pommes', /la compote cuit déjà/],
    ['martial-mures', /cueilli.*le presbytère n'a qu'une marmite/],
    ['barnabe-pain', /sauvé du geai/],
  ] as const)('%s: la réponse au second parle de cette demande-là (BY06)', (id, words) => {
    const place = content.places[AUBRUNE];
    const said = (request: string): string => {
      const node = place?.dialogues.find((d) => d.id === `demande-${request}`)?.nodes.deja;
      return node?.kind === 'line' ? node.text : '';
    };
    expect(said(id)).toMatch(words);
    // Aucune autre demande ne la reprend: elle ne vaudrait pas pour un autre objet.
    const others = (place?.requests?.list ?? []).filter((r) => r.id !== id);
    expect(others.length).toBeGreaterThan(5);
    for (const other of others) expect(said(other.id), other.id).not.toMatch(words);
  });

  it.each([
    ['sans pomme', 0, "Ta moitié vient de m'apporter ce qu'il me fallait."],
    [
      'une pomme en poche',
      1,
      "Ta moitié vient de m'apporter ce qu'il me fallait. Ce que tu as en poche reste à toi.",
    ],
  ] as const)('le second, %s: « garde-le » ne se dit qu’à qui l’a (CG01)', (_, count, text) => {
    const sim = simAt(onlyFake('colette'), 7, 4);
    for (const p of [0, 1] as const) {
      const apples = p === 0 ? 1 : count;
      if (apples > 0) expect(addItem(sim.content, sim.world.players[p], 'pomme', 1)).toBe(0);
      expect(startTalk(contextOf(sim), p, 'colette')).toBe(true);
      for (let i = 0; i < 6 && talkView(sim.content, sim.world, p)?.options.length === 0; i++)
        act(sim, p, { type: 'talk_next' });
    }
    act(sim, 0, { type: 'talk_choose', option: 'donner' });
    act(sim, 1, { type: 'talk_choose', option: count === 0 ? 'plus-tard' : 'donner' });
    expect(talkView(sim.content, sim.world, 1)?.text).toBe(text);
  });

  it('aucune récompense sous ce que le meilleur commerce paie pour l’objet demandé (AB05)', () => {
    const shops = Object.values(content.places[AUBRUNE]?.shops ?? {});
    // Le prix d'un jour ordinaire: un besoin du jour unique se paie tous les jours (AD02).
    const ordinary = (shop: (typeof shops)[number], item: string): number => {
      const always = shop.dailyNeeds?.length === 1 && shop.dailyNeeds[0] === item;
      return (basePrice(content, shop, item) ?? 0) * (always ? SHOP_TUNING.dailyNeedFactor : 1);
    };
    const best = (item: string): number =>
      Math.max(0, ...shops.map((shop) => ordinary(shop, item)));
    expect(best('buche')).toBeGreaterThan(100);
    // Le vrai rachat de Basile, sept jours de suite, et non un calcul refait ici.
    const sim = simAt(content, 7, 4);
    const basile = shops.find((s) => s.id === 'menuiserie-cornu');
    if (basile === undefined) throw new Error('menuiserie-cornu');
    for (let day = 4; day < 11; day++) {
      sim.world.common.day = day;
      expect(offerFor(sim, basile, 'buche', 0)?.unit, `jour ${String(day)}`).toBe(best('buche'));
    }
    for (const { id, item, count, reward } of content.places[AUBRUNE]?.requests?.list ?? []) {
      const paid = reward.items.reduce((n, g) => n + g.count * best(g.item), reward.money);
      expect(paid, id).toBeGreaterThanOrEqual(count * best(item));
    }
  });

  it('aucune demande n’accorde le joueur au masculin: ni « mon ami » ni « comblé, mon » (AB07)', () => {
    for (const r of content.places[AUBRUNE]?.requests?.list ?? [])
      expect([...r.ask, r.thanks, r.given ?? '', r.keep ?? ''].join(' '), r.id).not.toMatch(
        /mon ami\b|mon grand|mon garçon/i,
      );
  });

  it('aucune réponse au second ne parle de ses poches à qui n’a rien (CG01)', () => {
    const requests = content.places[AUBRUNE]?.requests;
    const given = [requests?.settings.givenText, ...(requests?.list ?? []).map((r) => r.given)];
    expect(given.filter((t) => t !== undefined).length).toBeGreaterThan(3);
    for (const line of given) expect(line ?? '').not.toMatch(/ce que tu as|en poche|garde-le/i);
  });

  it('une réponse propre à l’habitant remplace celle des réglages (BY06)', () => {
    const given = 'Ta moitié a été plus rapide que toi.';
    const place = onlyFake('colette', { given }).places[AUBRUNE];
    const line = place?.dialogues.find((d) => d.id === 'demande-factice')?.nodes.deja;
    expect(line).toMatchObject({ kind: 'line', text: given });
  });

  it('une demande d’hier restée à l’écran ne s’honore plus après l’aube (BZ01)', () => {
    const sim = simAt(onlyFake('colette'), 7, 4);
    expect(addItem(sim.content, sim.world.players[0], 'pomme', 1)).toBe(0);
    expect(startTalk(contextOf(sim), 0, 'colette')).toBe(true);
    for (let i = 0; i < 6 && talkView(sim.content, sim.world, 0)?.options.length === 0; i++)
      act(sim, 0, { type: 'talk_next' });
    // La nuit finit d'elle-même: l'horloge passe l'aube, le moteur tire le jour nouveau.
    const key = (field: string): string => requestKey(AUBRUNE, field);
    const page = sim.world.players[0].talk?.node;
    const { day } = sim.world.common;
    sim.world.minutes = sim.content.settings.clock.dayStart + 1440 - 1;
    for (let i = 0; i < 20 && sim.world.common.day === day; i++) wait(sim, 0.5);
    expect(sim.world.common.day).toBe(day + 1);
    wait(sim, 1.1);
    expect(recall(sim.world, key(REQUESTS.facts.day))?.v).toBe(day + 1);
    expect(sim.world.players[0].talk?.node).toBe(page);
    const money = sim.world.players[0].money;
    act(sim, 0, { type: 'talk_choose', option: 'donner' });
    expect(countItem(sim.world.players[0], 'pomme')).toBe(1);
    expect(sim.world.players[0].money).toBe(money);
    expect(recall(sim.world, key('faites'))).toBeNull();
    expect(sim.world.players[0].talk).toBeNull();
  });

  it("sans l'objet en main, on ne peut que remettre à plus tard, et la demande reste ouverte", () => {
    const sim = simAt(onlyFake('colette'), 7, 4);
    expect(countItem(sim.world.players[0], 'pomme')).toBe(0);
    expect(startTalk(contextOf(sim), 0, 'colette')).toBe(true);
    for (let i = 0; i < 6 && talkView(sim.content, sim.world, 0)?.options.length === 0; i++)
      act(sim, 0, { type: 'talk_next' });
    expect(talkView(sim.content, sim.world, 0)?.options.map((o) => o.id)).toEqual(['plus-tard']);
    act(sim, 0, { type: 'talk_choose', option: 'plus-tard' });
    expect(recall(sim.world, requestKey(AUBRUNE, 'etat'))?.v).toBe('open');
  });

  it("n'a pas d'argent à donner ni de lien à perdre: récompense vide refusée par le validateur", () => {
    const files = dataFiles() as Record<string, Json>;
    aubrune(files);
    const fake = {
      schema: 1,
      id: 'vide',
      villager: 'colette',
      title: 'Vide',
      item: 'pomme',
      count: 1,
      when: [],
      ask: ['Une pomme.'],
      emote: null,
      thanks: 'Merci.',
      reward: { money: 0, items: [], bond: 3 },
      pourquoi: 'Test.',
    };
    files['lieux/aubrune/demandes/vide.json'] = fake;
    expect(() => loadContent(files)).toThrow(ContentError);
    files['lieux/aubrune/demandes/vide.json'] = {
      ...fake,
      item: 'graines-radis',
      reward: { money: 100, items: [], bond: 3 },
      when: [{ type: 'season_is', seasons: ['spring'] }],
    };
    expect(() => loadContent(files)).not.toThrow();
    files['lieux/aubrune/demandes/vide.json'] = {
      ...fake,
      item: 'armoire',
      reward: { money: 100, items: [], bond: 3 },
    };
    expect(() => loadContent(files)).toThrow(/ne s'obtient pas/);
  });
});

describe("l'histoire passe avant les demandes", () => {
  it("jamais l'habitant d'une scène en file, ni en cours", () => {
    const { villager, scene } = castMember(content);
    for (const seed of [1, 7, 42, 99]) {
      const sim = newSim(content, seed);
      wait(sim, 0.2);
      for (let day = 3; day < 17; day++) {
        clearStory(sim);
        const story = sim.world.common.story;
        if (story === undefined) throw new Error('pas d’histoire');
        story.queue = [scene];
        sim.world.common.day = day;
        sim.world.minutes = 600;
        // Un seul pas de contrôle suffit au tirage; la scène en file n'a pas encore démarré.
        wait(sim, 1.05);
        expect(today(sim)?.villager, `graine ${String(seed)}, jour ${String(day)}`).not.toBe(
          villager,
        );
      }
    }
  });

  it("une scène qui prend l'habitant suspend sa demande, la fin de scène la rouvre", () => {
    const { villager, scene } = castMember(content);
    const sim = simAt(onlyFake(villager), 7, 4);
    expect(recall(sim.world, requestKey(AUBRUNE, 'etat'))?.v).toBe('open');
    const story = sim.world.common.story;
    if (story === undefined) throw new Error('pas d’histoire');
    story.queue = [scene];
    wait(sim, 1.1);
    expect(recall(sim.world, requestKey(AUBRUNE, 'etat'))?.v).toBe('paused');
    expect(pickDialogue(sim, 0, villager)?.id).not.toBe('demande-factice');
    clearStory(sim);
    wait(sim, 1.1);
    expect(recall(sim.world, requestKey(AUBRUNE, 'etat'))?.v).toBe('open');
  });
});

describe("une scène jouée une fois n'escamote pas la demande", () => {
  /** Colette a une demande ouverte et une scène `once` par joueur, plus prioritaire. */
  function withArrival(): Content {
    return contentWith((files) => {
      aubrune(files);
      for (const path of Object.keys(files))
        if (path.startsWith('lieux/aubrune/demandes/')) Reflect.deleteProperty(files, path);
      const rules = files['lieux/aubrune/demandes.json'] as Json;
      files['lieux/aubrune/demandes.json'] = { ...rules, chance: 1, firstDay: 1 };
      present(files, 'colette');
      files['lieux/aubrune/demandes/factice.json'] = {
        schema: 1,
        id: 'factice',
        villager: 'colette',
        title: 'Une pomme factice',
        item: 'pomme',
        count: 1,
        when: [],
        ask: ['Une pomme, vite.'],
        emote: null,
        thanks: 'Merci.',
        reward: { money: 100, items: [], bond: 4 },
        pourquoi: 'Demande de test.',
      };
      files['lieux/aubrune/dialogues/colette-arrivee-test.json'] = {
        schema: 1,
        id: 'colette-arrivee-test',
        villager: 'colette',
        priority: 90,
        when: [],
        once: 'player',
        start: 'n1',
        nodes: {
          n1: { kind: 'line', speaker: 'colette', text: 'Bonjour.', emote: null, next: null },
        },
      };
    });
  }

  it('la conversation enchaîne sur la demande, une seule fois, pour chaque joueur', () => {
    const sim = simAt(withArrival(), 7, 4);
    const lineOf = (): string | undefined => sim.world.players[0].talk?.dialogue;
    expect(startTalk(contextOf(sim), 0, 'colette')).toBe(true);
    expect(lineOf()).toBe('colette-arrivee-test');
    act(sim, 0, { type: 'talk_next' });
    // Pas de fermeture: la demande suit dans la même conversation.
    expect(lineOf()).toBe('demande-factice');
    act(sim, 0, { type: 'talk_next' });
    expect(talkView(sim.content, sim.world, 0)?.options.map((o) => o.id)).toEqual(['plus-tard']);
    act(sim, 0, { type: 'talk_choose', option: 'plus-tard' });
    expect(sim.world.players[0].talk).toBeNull();
    // La scène ne se rejoue pas: la prochaine conversation porte directement la demande.
    expect(pickDialogue(sim, 0, 'colette')?.id).toBe('demande-factice');
    // L'autre joueur a sa propre scène, puis la demande.
    expect(pickDialogue(sim, 1, 'colette')?.id).toBe('colette-arrivee-test');
  });

  it('sans demande ouverte, la scène se ferme comme avant', () => {
    const sim = simAt(withArrival(), 7, 4);
    remember(contextOf(sim), requestKey(AUBRUNE, 'etat'), 'done', 'duo');
    expect(startTalk(contextOf(sim), 0, 'colette')).toBe(true);
    act(sim, 0, { type: 'talk_next' });
    expect(sim.world.players[0].talk).toBeNull();
  });
});

describe('gabarits des demandes', () => {
  it('les gabarits ont leurs fichiers et se copient', () => {
    for (const [type, id] of [
      ['demande', 'exemple'],
      ['regles-de-demandes', 'demandes'],
    ] as const) {
      const files = plan(TEMPLATE_DIR, type, id, 'essai-gare');
      expect(files.length).toBe(1);
    }
  });
});
