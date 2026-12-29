/**
 * L'Atelier, outil E2: la journée des habitants. Qui est où, à quelle heure, pour faire quoi,
 * lu du vrai système des plannings du jeu (`atelier/monde.ts` fait prendre à chacun son poste de
 * l'heure, comme au premier pas d'une partie), sans navigateur: une planche du dessus en SVG par
 * heure choisie, un tableau, un diagnostic. La planche est un plan schématique (emprises, bâtiments,
 * habitants), pas le rendu encré du jeu: pour celui-là, `pnpm atelier voir --calques habitants`.
 *
 * Sous Node, le code du jeu demande les crochets de `analyse/crochets.ts` (installés par le pilote).
 */
import type { Condition } from '../../src/donnees/schemas/regles.ts';
import type { Content, PlaceContent } from '../../src/donnees/charger.ts';
import { defaultPlayerLook } from '../../src/rendu/personnages/apparence.ts';
import {
  buildWorld,
  clockText,
  DEFAULT_MOMENT,
  mergeMoment,
  type Moment,
} from '../../src/atelier/monde.ts';
import { AtelierError } from '../../src/atelier/donnees.ts';
import { SEASON_NAMES, type MomentOptions } from '../../src/atelier/types.ts';
import { VILLAGERS } from '../../src/simulation/habitants/reglages.ts';
import { weekdayOf } from '../../src/simulation/habitants/planning.ts';
import { doorRefusal, sillsOf } from '../../src/simulation/lieux/portes.ts';
import { PLACES } from '../../src/simulation/lieux/reglages.ts';
import { areaAt } from '../../src/simulation/lieux/traversee.ts';
import { isBlockedCell } from '../../src/simulation/noyau/grille.ts';
import { placeBlockers } from '../../src/simulation/noyau/obstacles.ts';

/** Heures des planches quand `--heures` n'est pas donné. */
export const HEURES_DEFAUT: readonly number[] = [6, 9, 12, 15, 18, 21];
/** Pas du tableau, en minutes, quand `--pas` n'est pas donné. */
export const PAS_DEFAUT = 60;
/** Une plage de jour sans occupation plus longue que cela est signalée (minutes). */
const OISIVETE_MAX = 180;
/** Activités qui n'occupent personne: attendre, guetter, flâner (avec un geste nul). */
const OISIVES = /^(attendre|guetter|prendre|rever|hesiter|flaner|ecouter|mediter)/;
const COULEURS = ['#c0392b', '#2471a3', '#1e8449', '#b9770e', '#7d3c98', '#117a8b', '#a04000'];

export type Gravite = 'erreur' | 'alerte';
export type Regle =
  'meme-case' | 'dort-debout' | 'case-pleine' | 'hors-lieu' | 'porte-fermee' | 'sans-occupation';

export interface Position {
  readonly minutes: number;
  readonly ici: boolean;
  readonly x: number;
  readonly y: number;
  readonly interieur: string | null;
  /** Où, en clair: dans tel bâtiment, devant tel autre, près de tel point. */
  readonly ou: string;
  readonly activite: string | null;
  readonly geste: string | null;
  readonly pose: 'stand' | 'walk' | 'sit' | 'lie';
  readonly ligne: number;
}

export interface Constat {
  readonly gravite: Gravite;
  readonly regle: Regle;
  readonly habitant: string;
  /** Minutes de début et de fin de la plage concernée. */
  readonly de: number;
  readonly a: number;
  readonly quoi: string;
}

export interface Habitant {
  readonly id: string;
  readonly nom: string;
  readonly positions: readonly Position[];
}

export interface Journee {
  readonly lieu: string;
  readonly jour: number;
  readonly semaine: string;
  readonly saison: string;
  readonly acte: number;
  readonly meteo: string;
  readonly pas: number;
  readonly heures: readonly number[];
  readonly echantillons: readonly number[];
  readonly habitants: readonly Habitant[];
  readonly constats: readonly Constat[];
  readonly ms: number;
}

export interface OptionsJournee {
  readonly moment: MomentOptions;
  readonly pas: number;
  readonly heures: readonly number[];
}

const JOURS_FR: Readonly<Record<string, string>> = {
  mon: 'lundi',
  tue: 'mardi',
  wed: 'mercredi',
  thu: 'jeudi',
  fri: 'vendredi',
  sat: 'samedi',
  sun: 'dimanche',
};

/** L'acte où tout le village est là: celui qui suit la dernière suite principale du lieu. */
export function acteComplet(content: Content, lieu: string): number {
  const actes = Object.values(content.places[lieu]?.quests ?? {}).flatMap((l) =>
    l.kind === 'main' && l.saga !== undefined ? [l.saga.act] : [],
  );
  return Math.max(0, ...actes) + 1;
}

/** Les conditions, groupes (`all`, `any`) dépliés; ce qui est nié n'y est pas. */
function enClair(liste: readonly Condition[]): Condition[] {
  return liste.flatMap((c) =>
    c.type === 'all' || c.type === 'any' ? enClair(c.conditions) : c.type === 'not' ? [] : [c],
  );
}

/**
 * Les faits qui font arriver tous les habitants: ceux que demandent leurs conditions d'arrivée
 * (`arrives`). Ils sont écrits en jeu par des scènes, que le rejeu des actes de l'Atelier ne joue pas.
 */
export function faitsDArrivee(
  content: Content,
  lieu: string,
): Record<string, boolean | string | number> {
  const faits: Record<string, boolean | string | number> = {};
  for (const def of content.places[lieu]?.villagers ?? [])
    for (const c of enClair(def.life?.arrives ?? []))
      if (c.type === 'remembered') faits[c.key] = c.equals ?? true;
  return faits;
}

export function heureLisible(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m === 0 ? `${String(h)} h` : `${String(h)} h ${String(m).padStart(2, '0')}`;
}

function arrondi(n: number): number {
  return Math.round(n * 10) / 10;
}

/** L'endroit en clair: le bâtiment où l'on est, celui devant lequel on se tient, le point le plus proche. */
function endroit(place: PlaceContent, x: number, y: number, interieur: string | null): string {
  const batiments = Object.entries(place.map.buildings ?? {});
  if (interieur !== null) {
    const b = batiments.find(([, def]) => def.interior === interieur);
    return `dans ${b?.[1].name ?? interieur}`;
  }
  let proche: { nom: string; d: number } | null = null;
  for (const [, def] of batiments) {
    const { rect } = def;
    const dx = Math.max(rect.x - x, 0, x - (rect.x + rect.w));
    const dy = Math.max(rect.y - y, 0, y - (rect.y + rect.h));
    const d = Math.hypot(dx, dy);
    if (d <= 3 && (proche === null || d < proche.d)) proche = { nom: def.name, d };
  }
  if (proche !== null) return `devant ${proche.nom}`;
  let point: { nom: string; d: number } | null = null;
  for (const [nom, p] of Object.entries(place.map.points)) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (point === null || d < point.d) point = { nom, d };
  }
  return point === null ? 'dehors' : `dehors, près du point ${point.nom}`;
}

function minutesEchantillons(pas: number, heures: readonly number[]): number[] {
  const out = new Set<number>();
  for (let m = 0; m < 1440; m += pas) out.add(m);
  for (const h of heures) out.add(h * 60);
  return [...out].sort((a, b) => a - b);
}

/** Les mêmes habitants, à une minute donnée: le monde est refait, les plannings relus. */
export function calculerJournee(content: Content, lieu: string, options: OptionsJournee): Journee {
  const debut = performance.now();
  const place = content.places[lieu];
  if (place === undefined)
    throw new AtelierError(`lieu inconnu « ${lieu} » (${Object.keys(content.places).join(', ')})`);
  if (!Number.isFinite(options.pas) || options.pas < 5 || options.pas > 360)
    throw new AtelierError(`--pas: de 5 à 360 minutes, reçu ${String(options.pas)}`);
  for (const h of options.heures)
    if (!Number.isFinite(h) || h < 0 || h >= 24)
      throw new AtelierError(`--heures: des heures de 0 à 23, reçu ${String(h)}`);
  const base: Moment = mergeMoment(content, DEFAULT_MOMENT, options.moment);
  const looks = ([0, 1] as const).map((i) =>
    defaultPlayerLook(i, null, content.settings.start.shapes, '#888888', content.catalogue),
  );
  const [look0, look1] = looks;
  if (look0 === undefined || look1 === undefined) throw new AtelierError('looks absents');
  const habitants = new Map<string, Position[]>();
  const constats: Constat[] = [];
  const echantillons = minutesEchantillons(options.pas, options.heures);
  const { dayStart, nightStart } = content.settings.clock;
  const idle = new Map<string, { de: number; a: number }>();
  const flush = (id: string): void => {
    const run = idle.get(id);
    idle.delete(id);
    if (run === undefined || run.a - run.de <= OISIVETE_MAX) return;
    constats.push({
      gravite: 'alerte',
      regle: 'sans-occupation',
      habitant: id,
      de: run.de,
      a: run.a,
      quoi: `sans occupation de ${heureLisible(run.de)} à ${heureLisible(run.a)} en pleine journée`,
    });
  };

  for (const minutes of echantillons) {
    const { world, state } = buildWorld(content, {
      place: lieu,
      moment: { ...base, minutes },
      witnesses: [{ pose: 'range' }, { pose: 'range' }],
      looks: [look0, look1],
      villagers: true,
    });
    const blockers = placeBlockers(content, place, state, world);
    const regard = { content, world };
    const cases = new Map<string, { id: string; x: number; y: number }[]>();
    for (const def of place.villagers) {
      const v = state.villagers[def.id];
      if (v === undefined) continue;
      const life = v.life;
      const ici = life === undefined || life.presence === 'here';
      const { x, y } = v.body;
      const zone = areaAt(place, x, y);
      const interieur = ici && zone !== '' ? zone : null;
      const ligne = life?.entry ?? -1;
      const entree = ligne >= 0 ? def.life?.schedule[ligne] : undefined;
      // Rentré chez lui (poste `indoors`): hors de la carte, porte close.
      const rentre =
        life?.presence === 'inside' && entree !== undefined && 'indoors' in entree.at
          ? entree.at.indoors
          : null;
      const position: Position = {
        minutes,
        ici,
        x: arrondi(x),
        y: arrondi(y),
        interieur,
        ou: ici
          ? endroit(place, x, y, interieur)
          : rentre
            ? `chez soi, porte close (${place.map.buildings?.[rentre]?.name ?? rentre})`
            : 'absent du lieu',
        activite: ici || rentre !== null ? (life?.activity ?? entree?.activity ?? null) : null,
        geste: ici ? (life?.gesture ?? null) : null,
        pose: life?.pose ?? 'stand',
        ligne,
      };
      habitants.set(def.id, [...(habitants.get(def.id) ?? []), position]);
      if (!ici) {
        flush(def.id);
        continue;
      }
      const dehors = x < 0 || y < 0 || x >= place.map.width || y >= place.map.height;
      if (dehors)
        constats.push({
          gravite: 'erreur',
          regle: 'hors-lieu',
          habitant: def.id,
          de: minutes,
          a: minutes + options.pas,
          quoi: `hors de la carte en ${String(arrondi(x))},${String(arrondi(y))} (${position.activite ?? 'sans activité'})`,
        });
      else if (position.pose === 'stand' || position.pose === 'walk') {
        const cx = Math.floor(x);
        const cy = Math.floor(y);
        if (isBlockedCell(blockers, cx, cy))
          constats.push({
            gravite: 'erreur',
            regle: 'case-pleine',
            habitant: def.id,
            de: minutes,
            a: minutes + options.pas,
            quoi: `sur une case pleine (${String(cx)},${String(cy)}, ${position.ou}) pour ${position.activite ?? 'rien'}`,
          });
        const cle = `${String(cx)},${String(cy)}`;
        cases.set(cle, [...(cases.get(cle) ?? []), { id: def.id, x, y }]);
      }
      if (interieur !== null) {
        const seuils = sillsOf(place);
        const cote = (id: string): string => {
          const s = seuils[id];
          if (s === undefined) return '?';
          const o = s.kind === 'floor' ? PLACES.floorArriveOffset : PLACES.arriveOffset;
          return areaAt(place, s.x + s.nx * o, s.y + s.ny * o);
        };
        const portes = Object.entries(place.map.doors ?? {}).filter(
          ([id, d]) => cote(d.to) === interieur && cote(id) !== interieur,
        );
        const refus = portes.map(([id, d]) => [id, doorRefusal(regard, 0, d)] as const);
        if (refus.length > 0 && refus.every(([, r]) => r !== null))
          constats.push({
            gravite: 'alerte',
            regle: 'porte-fermee',
            habitant: def.id,
            de: minutes,
            a: minutes + options.pas,
            quoi: `${position.ou} alors que ${refus.map(([id, r]) => `la porte ${id} est fermée (${r ?? ''})`).join(', ')}, pour ${position.activite ?? 'rien'}`,
          });
      }
      if (
        position.activite !== null &&
        position.activite.startsWith('dorm') &&
        position.pose !== 'lie'
      )
        constats.push({
          gravite: 'alerte',
          regle: 'dort-debout',
          habitant: def.id,
          de: minutes,
          a: minutes + options.pas,
          quoi: `${position.activite} debout, ${position.ou}, sans lit`,
        });
      const jour = minutes >= dayStart && minutes < nightStart;
      const oisif =
        jour &&
        (position.activite === null ||
          (position.geste === null && OISIVES.test(position.activite)));
      if (oisif) {
        const run = idle.get(def.id);
        idle.set(def.id, { de: run?.de ?? minutes, a: minutes + options.pas });
      } else flush(def.id);
    }
    for (const [cle, gens] of cases) {
      if (gens.length < 2) continue;
      const ids = gens.map((g) => g.id);
      let ecart = Infinity;
      for (const [i, p] of gens.entries())
        for (const q of gens.slice(i + 1))
          ecart = Math.min(ecart, Math.hypot(p.x - q.x, p.y - q.y));
      const confondus = ecart < 2 * VILLAGERS.radius;
      constats.push({
        gravite: confondus ? 'erreur' : 'alerte',
        regle: 'meme-case',
        habitant: ids.join(' + '),
        de: minutes,
        a: minutes + options.pas,
        quoi: `${ids.join(' et ')} sur la même case ${cle}, à ${String(arrondi(ecart))} m l'un de l'autre${confondus ? ' (corps confondus)' : ''}`,
      });
    }
  }
  for (const id of [...idle.keys()]) flush(id);

  return {
    lieu,
    jour: base.day,
    semaine: JOURS_FR[weekdayOf(base.day)] ?? '',
    saison: SEASON_NAMES[Math.floor((base.day - 1) / content.settings.clock.seasonDays) % 4] ?? '',
    acte: base.act,
    meteo: base.weather,
    pas: options.pas,
    heures: options.heures,
    echantillons,
    habitants: place.villagers.map((def) => ({
      id: def.id,
      nom: def.name,
      positions: habitants.get(def.id) ?? [],
    })),
    constats: fusionner(constats),
    ms: Math.round(performance.now() - debut),
  };
}

/** Des constats identiques sur des plages qui se suivent n'en font qu'un (sauf l'oisiveté, déjà une plage). */
function fusionner(constats: readonly Constat[]): Constat[] {
  const out: Constat[] = [];
  for (const c of constats) {
    const i = out.findLastIndex(
      (o) => o.regle === c.regle && o.habitant === c.habitant && o.a === c.de && o.quoi === c.quoi,
    );
    const suite = out[i];
    if (suite !== undefined && c.regle !== 'sans-occupation') out[i] = { ...suite, a: c.a };
    else out.push(c);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Texte

interface Plage {
  de: number;
  a: number;
  ou: string;
  activite: string | null;
  pose: string;
}

/** Les positions d'un habitant regroupées en plages (même endroit, même occupation). */
export function plages(h: Habitant, pas: number): Plage[] {
  const out: Plage[] = [];
  for (const p of h.positions) {
    const l = out[out.length - 1];
    if (l?.ou === p.ou && l.activite === p.activite && l.a >= p.minutes)
      l.a = p.minutes + pas;
    else
      out.push({
        de: p.minutes,
        a: p.minutes + pas,
        ou: p.ou,
        activite: p.activite,
        pose: p.pose,
      });
  }
  // Les échantillons ne sont pas à pas égal (les heures des planches s'y ajoutent): on recolle.
  for (let i = 0; i < out.length - 1; i += 1) {
    const cur = out[i];
    const next = out[i + 1];
    if (cur !== undefined && next !== undefined) cur.a = next.de;
  }
  const last = out[out.length - 1];
  if (last !== undefined) last.a = 1440;
  return out;
}

const POSES: Readonly<Record<string, string>> = { sit: ' (assis)', lie: ' (couché)' };

export function texteJournee(j: Journee): string {
  const lignes: string[] = [
    `journée des habitants de ${j.lieu}: jour ${String(j.jour)} (${j.semaine}, ${j.saison}), acte ${String(j.acte)}, météo ${j.meteo}, pas de ${String(j.pas)} min`,
    '',
  ];
  for (const h of j.habitants) {
    lignes.push(`${h.nom} (${h.id})`);
    for (const p of plages(h, j.pas))
      lignes.push(
        `  ${heureLisible(p.de).padStart(7)} à ${heureLisible(p.a).padEnd(6)} ${p.ou}: ${p.activite ?? '-'}${POSES[p.pose] ?? ''}`,
      );
  }
  lignes.push('', 'diagnostic:');
  if (j.constats.length === 0) lignes.push('  rien à signaler');
  for (const c of j.constats)
    lignes.push(
      `  ${c.gravite === 'erreur' ? 'ERREUR' : 'alerte'}  ${c.regle.padEnd(15)} ${c.habitant}: ${c.quoi} (${heureLisible(c.de)} à ${heureLisible(c.a)})`,
    );
  const e = j.constats.filter((c) => c.gravite === 'erreur').length;
  lignes.push(
    `${String(e)} erreur(s), ${String(j.constats.length - e)} alerte(s), ${String(j.habitants.length)} habitants, ${String(j.echantillons.length)} instants, en ${String(j.ms)} ms`,
  );
  return lignes.join('\n');
}

export function jsonJournee(j: Journee): string {
  return `${JSON.stringify(
    {
      lieu: j.lieu,
      jour: j.jour,
      semaine: j.semaine,
      saison: j.saison,
      acte: j.acte,
      meteo: j.meteo,
      pas: j.pas,
      constats: j.constats,
      habitants: j.habitants.map((h) => ({ id: h.id, nom: h.nom, plages: plages(h, j.pas) })),
      ms: j.ms,
    },
    null,
    1,
  )}\n`;
}

// ---------------------------------------------------------------------------------------------
// Planche en SVG

function echapper(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Le prénom, ou le nom sans article (« Le Contrôleur » devient « Contrôleur »). */
function prenomDe(nom: string): string {
  const mots = nom.split(' ');
  return (/^(le|la|les|l')$/i.test(mots[0] ?? '') ? mots[1] : mots[0]) ?? nom;
}

function couleur(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COULEURS[h % COULEURS.length] ?? '#333';
}

interface Boite {
  x: number;
  y: number;
  w: number;
  h: number;
}

function recoupe(a: Boite, b: Boite): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

const PX = 6;
const LARGEUR_PANNEAU = 700;

/** Les heures choisies, côte à côte: une vue du dessus par heure, chaque habitant nommé. */
export function svgJournee(content: Content, j: Journee): string {
  const place = content.places[j.lieu];
  if (place === undefined) throw new AtelierError(`lieu inconnu ${j.lieu}`);
  const batiments = Object.entries(place.map.buildings ?? {}).filter(([, b]) => b.rect.w > 0);
  // Cadre: tous les bâtiments et tous les habitants dehors, avec une marge.
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const etendre = (x: number, y: number): void => {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  };
  for (const h of j.habitants)
    for (const p of h.positions) {
      if (!p.ici) continue;
      if (p.interieur === null) etendre(p.x, p.y);
      else {
        const entree = batiments.find(([, bat]) => bat.interior === p.interieur);
        if (entree !== undefined) {
          etendre(entree[1].rect.x, entree[1].rect.y);
          etendre(entree[1].rect.x + entree[1].rect.w, entree[1].rect.y + entree[1].rect.h);
        }
      }
    }
  if (!Number.isFinite(x0)) etendre(0, 0);
  const marge = 12;
  x0 -= marge;
  y0 -= marge;
  x1 += marge;
  y1 += marge;
  const echelle = Math.min(PX, LARGEUR_PANNEAU / (x1 - x0));
  const w = (x1 - x0) * echelle;
  const h = (y1 - y0) * echelle;
  const colonnes = Math.min(2, j.heures.length);
  const lignes = Math.ceil(j.heures.length / colonnes);
  const entete = 56;
  const titre = 30;
  const pied = 24;
  const total = { w: colonnes * (w + 16) + 16, h: entete + lignes * (h + titre + 16) + pied };
  const sx = (x: number): number => (x - x0) * echelle;
  const sy = (y: number): number => (y - y0) * echelle;
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(Math.round(total.w))}" height="${String(Math.round(total.h))}" font-family="DejaVu Sans, sans-serif">`,
    `<rect width="100%" height="100%" fill="#efe7d3"/>`,
    `<text x="16" y="26" font-size="20" font-weight="bold" fill="#2b2118">${echapper(`Journée à ${j.lieu}: jour ${String(j.jour)}, ${j.semaine}, ${j.saison}, acte ${String(j.acte)}, météo ${j.meteo}`)}</text>`,
    `<text x="16" y="46" font-size="12" fill="#5b4a3a">Plan du dessus à l'échelle (${String(Math.round(echelle * 10) / 10)} px par mètre), nord en haut. Un point par habitant; dans un bâtiment, il est rangé dans la boîte du bâtiment.</text>`,
  ];
  j.heures.forEach((heure, i) => {
    const col = i % colonnes;
    const row = Math.floor(i / colonnes);
    const ox = 16 + col * (w + 16);
    const oy = entete + row * (h + titre + 16);
    const minutes = heure * 60;
    out.push(`<g transform="translate(${String(Math.round(ox))},${String(Math.round(oy))})">`);
    out.push(
      `<text x="0" y="20" font-size="18" font-weight="bold" fill="#2b2118">${echapper(heureLisible(minutes))}</text>`,
    );
    out.push(
      `<g transform="translate(0,${String(titre)})"><rect width="${String(Math.round(w))}" height="${String(Math.round(h))}" fill="#f7f1e1" stroke="#8a7a62"/>`,
    );
    for (const r of place.map.blocked) {
      if (r.x + r.w < x0 || r.x > x1 || r.y + r.h < y0 || r.y > y1) continue;
      const rx = Math.max(sx(r.x), 0);
      const ry = Math.max(sy(r.y), 0);
      const rw = Math.min(sx(r.x + r.w), w) - rx;
      const rh = Math.min(sy(r.y + r.h), h) - ry;
      if (rw > 0 && rh > 0)
        out.push(
          `<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" fill="#ddd3bb"/>`,
        );
    }
    const boites = new Map<string, Boite>();
    const pris: Boite[] = [];
    for (const [id, b] of batiments) {
      const r = b.rect;
      if (r.x + r.w < x0 || r.x > x1 || r.y + r.h < y0 || r.y > y1) continue;
      const bx = sx(r.x);
      const by = sy(r.y);
      boites.set(id, { x: bx, y: by, w: r.w * echelle, h: r.h * echelle });
      out.push(
        `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${(r.w * echelle).toFixed(1)}" height="${(r.h * echelle).toFixed(1)}" fill="#e8cfa5" stroke="#8a6a3c" stroke-width="1"/>`,
      );
      const nom: Boite = { x: bx, y: by - 9, w: b.name.length * 4.6, h: 8 };
      if (!pris.some((q) => recoupe(nom, q))) {
        pris.push(nom);
        out.push(
          `<text x="${(bx + 1).toFixed(1)}" y="${(by - 2).toFixed(1)}" font-size="8" fill="#7a6a54">${echapper(b.name)}</text>`,
        );
      }
      if (b.door !== null)
        out.push(
          `<circle cx="${sx(b.door.x + 0.5).toFixed(1)}" cy="${sy(b.door.y + 0.5).toFixed(1)}" r="2" fill="#48779e"/>`,
        );
    }
    const dedans = new Map<string, number>();
    const absents: string[] = [];
    for (const hab of j.habitants) {
      const p = hab.positions.find((q) => q.minutes === minutes);
      if (p === undefined) continue;
      if (!p.ici) {
        absents.push(prenomDe(hab.nom));
        continue;
      }
      const prenom = prenomDe(hab.nom);
      let cx = sx(p.x);
      let cy = sy(p.y);
      let dessin = 'full';
      if (p.interieur !== null) {
        const entree = batiments.find(([, b]) => b.interior === p.interieur);
        const boite = entree === undefined ? undefined : boites.get(entree[0]);
        const rang = dedans.get(p.interieur) ?? 0;
        dedans.set(p.interieur, rang + 1);
        if (boite !== undefined) {
          cx = boite.x + 6 + (rang % 3) * 14;
          cy = boite.y + 8 + Math.floor(rang / 3) * 10;
        }
        dessin = 'dedans';
      }
      const c = couleur(hab.id);
      out.push(
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.2" fill="${dessin === 'dedans' ? '#fff' : c}" stroke="${c}" stroke-width="1.4"/>`,
      );
      const largeur = prenom.length * 5.6 + 2;
      const essais: Boite[] = [
        { x: cx + 5, y: cy - 4, w: largeur, h: 9 },
        { x: cx - largeur - 5, y: cy - 4, w: largeur, h: 9 },
        { x: cx - largeur / 2, y: cy - 15, w: largeur, h: 9 },
        { x: cx - largeur / 2, y: cy + 6, w: largeur, h: 9 },
        { x: cx + 5, y: cy - 15, w: largeur, h: 9 },
        { x: cx + 5, y: cy + 6, w: largeur, h: 9 },
        { x: cx - largeur - 5, y: cy - 15, w: largeur, h: 9 },
        { x: cx - largeur - 5, y: cy + 6, w: largeur, h: 9 },
      ];
      const place1 = essais.find((b) => !pris.some((q) => recoupe(b, q))) ?? essais[0];
      if (place1 === undefined) continue;
      pris.push(place1);
      out.push(
        `<text x="${place1.x.toFixed(1)}" y="${(place1.y + 7.5).toFixed(1)}" font-size="9" font-weight="bold" fill="${c}" stroke="#f7f1e1" stroke-width="2.4" paint-order="stroke">${echapper(prenom)}</text>`,
      );
    }
    out.push('</g>');
    out.push(
      `<text x="0" y="${String(Math.round(titre + h + 12))}" font-size="10" fill="#5b4a3a">${echapper(`${String(j.habitants.length - absents.length)} au village; absents: ${absents.length === 0 ? 'personne' : absents.join(', ')}`)}</text>`,
    );
    out.push('</g>');
  });
  out.push('</svg>');
  return out.join('\n');
}

export { clockText };
