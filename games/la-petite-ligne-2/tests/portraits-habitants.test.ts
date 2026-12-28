// Portraits des personnages qui parlent: chaque habitant de chaque lieu a son portrait dessiné
// (aucun substitut « provisoire »), avec les cinq calques d'expression, et chaque expression que
// demandent les répliques (dialogues et scènes) existe dans le portrait de celui qui la dit.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { readLots } from '../outils/lots-lieux';
import { moodOfEmote, PORTRAIT_MOODS } from '../src/interface/portrait';
import type * as PortraitModule from '../src/interface/portrait';
import { gameDataFiles } from './aides';

const PKG = path.join(import.meta.dirname, '..');
const files = gameDataFiles();

/** Identifiant de portrait de celui qui parle: les joueurs partagent le portrait `joueur`. */
const portraitOf = (speaker: string): string | null => {
  if (speaker === 'narrator') return null;
  if (speaker === 'player' || speaker === 'a' || speaker === 'b') return 'joueur';
  return speaker;
};

/** Chaque réplique des données: qui parle et avec quelle émotion, où qu'elle soit rangée. */
function lines(): { file: string; speaker: string; emote: string | null }[] {
  const out: { file: string; speaker: string; emote: string | null }[] = [];
  const walk = (file: string, node: unknown): void => {
    if (Array.isArray(node)) {
      for (const n of node) walk(file, n);
      return;
    }
    if (typeof node !== 'object' || node === null) return;
    const o = node as Record<string, unknown>;
    const emote = typeof o.emote === 'string' ? o.emote : null;
    if (o.kind === 'line' && typeof o.speaker === 'string')
      out.push({ file, speaker: o.speaker, emote });
    if (o.do === 'say' && typeof o.who === 'string') out.push({ file, speaker: o.who, emote });
    for (const v of Object.values(o)) walk(file, v);
  };
  for (const [file, data] of Object.entries(files))
    if (/\/(dialogues|scenes)\//.test(file)) walk(file, data);
  return out;
}

const placeOf = (file: string): string => file.split('/')[1] ?? '';
const villagerFiles = Object.keys(files).filter((f) =>
  /^lieux\/[^/]+\/habitants\/[^/]+\.json$/.test(f),
);
const idOf = (file: string): string => (files[file] as { id: string }).id;
const villagers = villagerFiles.map(idOf);

type Portraits = typeof PortraitModule;
const lots = readLots(PKG);

/**
 * Les portraits que le jeu a vraiment chargés quand on est dans ce lieu: ceux du démarrage, et ceux
 * du lot du lieu s'il en a un. Un module neuf à chaque fois: rien ne reste d'un autre lieu.
 */
async function portraitsIn(place: string): Promise<Portraits> {
  vi.resetModules();
  const loaded = await import('../src/interface/portrait');
  await loaded.loadStartPortraits();
  if (lots.some((lot) => lot.place === place)) await loaded.loadPlacePortraits(place);
  return loaded;
}

/** Tout ce que les données disent d'un lieu, monté ou en attente dans `donnees-src/`. */
function peopleOf(place: string): { villagers: Set<string>; speakers: Set<string> } {
  const own = { villagers: new Set<string>(), speakers: new Set<string>() };
  for (const root of ['donnees', 'donnees-src']) {
    const dir = path.join(PKG, root, 'lieux', place);
    for (const kind of ['habitants', 'dialogues', 'scenes', 'demandes', 'jeux', 'lettres']) {
      if (!existsSync(path.join(dir, kind))) continue;
      for (const name of readdirSync(path.join(dir, kind), { recursive: true, encoding: 'utf8' })) {
        if (!name.endsWith('.json')) continue;
        const text = readFileSync(path.join(dir, kind, name), 'utf8');
        if (kind === 'habitants') own.villagers.add(path.basename(name, '.json'));
        for (const match of text.matchAll(/"(?:speaker|who|villager|from)":\s*"([^"]+)"/g))
          own.speakers.add(match[1] ?? '');
      }
    }
  }
  return own;
}

describe('portraits des habitants', () => {
  it('chaque habitant de chaque lieu a son portrait dessiné, en cinq expressions', async () => {
    expect(villagers).toContain('controleur');
    expect(villagers).toContain('martial');
    for (const place of new Set(villagerFiles.map(placeOf))) {
      const { hasDrawnPortrait, portraitMarkup } = await portraitsIn(place);
      for (const id of villagerFiles.filter((f) => placeOf(f) === place).map(idOf)) {
        expect(hasDrawnPortrait(id), `${id}: portrait provisoire`).toBe(true);
        const svg = portraitMarkup(id);
        for (const mood of PORTRAIT_MOODS)
          expect(svg, `${id}: expression ${mood}`).toContain(`class="expr expr--${mood}"`);
        expect(svg.match(/class="bouche"/g)?.length, `${id}: une bouche par calque`).toBe(
          PORTRAIT_MOODS.length,
        );
      }
    }
  });

  it('chaque réplique trouve le portrait de celui qui parle, dans l’expression demandée', async () => {
    const all = lines();
    expect(all.length).toBeGreaterThan(1000);
    const missing = new Set<string>();
    for (const place of new Set(all.map((line) => placeOf(line.file)))) {
      const { hasDrawnPortrait, portraitMarkup } = await portraitsIn(place);
      for (const line of all.filter((l) => placeOf(l.file) === place)) {
        const id = portraitOf(line.speaker);
        if (id === null) continue;
        const mood = moodOfEmote(line.emote);
        if (!hasDrawnPortrait(id)) missing.add(`${line.file}: ${id} sans portrait`);
        else if (!portraitMarkup(id).includes(`class="expr expr--${mood}"`))
          missing.add(`${line.file}: ${id} sans l'expression ${mood}`);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('chaque portrait d’un lot est dessiné, habite ce lieu et ne se montre dans aucun autre', () => {
    const places = new Set(
      ['donnees', 'donnees-src'].flatMap((root) => readdirSync(path.join(PKG, root, 'lieux'))),
    );
    expect(lots.length).toBeGreaterThan(0);
    for (const { place, portraits } of lots) {
      const here = peopleOf(place);
      for (const id of portraits) {
        const drawn = path.join(PKG, 'assets', 'commun', 'interface', 'portraits', `${id}.svg`);
        expect(existsSync(drawn), `${place}, ${id}: dessin`).toBe(true);
        expect(here.villagers.has(id), `${place}, ${id}: habitant`).toBe(true);
      }
      for (const other of places) {
        if (other === place) continue;
        const there = peopleOf(other);
        for (const id of portraits) {
          expect(there.villagers.has(id), `${id} (lot de ${place}) habite ${other}`).toBe(false);
          expect(there.speakers.has(id), `${id} (lot de ${place}) parle à ${other}`).toBe(false);
        }
      }
    }
  });

  it('chaque fiche de portrait composé a sa source générée et son portrait encré', () => {
    const fiches = JSON.parse(
      readFileSync(
        path.join(PKG, 'assets-src', 'interface-encre', 'portraits', 'fiches.json'),
        'utf8',
      ),
    ) as Record<string, unknown>;
    for (const id of Object.keys(fiches).filter((k) => !k.startsWith('_'))) {
      const src = path.join(PKG, 'assets-src', 'interface-encre', 'portraits', `${id}.svg`);
      expect(readFileSync(src, 'utf8'), id).toContain('Généré par generer-portraits.mjs');
      expect(
        existsSync(path.join(PKG, 'assets', 'commun', 'interface', 'portraits', `${id}.svg`)),
        id,
      ).toBe(true);
    }
  });

  it('traduit l’émotion d’une réplique en expression', () => {
    expect(moodOfEmote('joy')).toBe('content');
    expect(moodOfEmote('surprise')).toBe('surpris');
    expect(moodOfEmote('anger')).toBe('fache');
    expect(moodOfEmote('sad')).toBe('soucieux');
    expect(moodOfEmote('question')).toBe('neutre');
    expect(moodOfEmote(null)).toBe('neutre');
  });
});
