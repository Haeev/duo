// Potager au changement de jour (C57): il lit la météo du matin, pas celle de la nuit passée.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadContent, type Content } from '../src/donnees/charger';
import type { Plot } from '../src/donnees/schemas/recolte-briques';
import { wateredOn, weatherAt } from '../src/simulation/monde/meteo';
import { skipToMorning } from '../src/simulation/noyau/horloge';
import type { Sim } from '../src/simulation/noyau/pas';
import { dataFiles, newSim } from './aides';
import { contextOf, wait } from './aides-l3';

/** La gare d'essai avec le climat réel d'Aubrune (pluie, brume, changements dans la journée). */
function aubruneClimate(): Content {
  const files = dataFiles();
  files['lieux/essai-gare/climat.json'] = JSON.parse(
    readFileSync(
      fileURLToPath(new URL('../donnees/lieux/aubrune/climat.json', import.meta.url)),
      'utf8',
    ),
  ) as unknown;
  return loadContent(files);
}

const content = aubruneClimate();
const { dayStart } = content.settings.clock;
const NIGHT = 1300;

function weather(seed: number, day: number, minutes: number): string {
  return weatherAt(content, seed, 'essai-gare', day, minutes);
}

const rains = (w: string): boolean => content.time.file.wateringWeathers.includes(w as never);

/** Une parcelle de radis, semée et à jour le soir du jour `day`. */
function sown(seed: number, day: number): { sim: Sim; plot: () => Plot } {
  const sim = newSim(content, seed);
  sim.world.common.day = day;
  sim.world.minutes = NIGHT;
  const plot: Plot = { crop: 'radis', growth: 0, watered: false, days: 0, wet: 0, day };
  const state = sim.world.places['essai-gare'];
  if (state === undefined) throw new Error('lieu');
  state.objects.potager = { field: { cells: [plot], work: null } };
  wait(sim, 0.2);
  return {
    sim,
    plot: () => {
      const cell = sim.world.places['essai-gare']?.objects.potager?.field?.cells[0];
      if (cell === null || cell === undefined) throw new Error('parcelle');
      return cell;
    },
  };
}

function sleep(sim: Sim): void {
  skipToMorning(contextOf(sim));
  wait(sim, 0.2);
}

/** Premier couple graine et jour qui remplit la condition. */
function find(fits: (seed: number, day: number) => boolean): [number, number] {
  for (let seed = 1; seed <= 50; seed++)
    for (let day = 2; day <= 13; day++) if (fits(seed, day)) return [seed, day];
  throw new Error('aucun jour ne convient');
}

describe('potager et météo du matin', () => {
  it('nuit de pluie, matin sec: la plante n’est pas arrosée (graine 1, jour 13)', () => {
    expect(rains(weather(1, 12, NIGHT))).toBe(true);
    expect(weather(1, 13, dayStart)).toBe('overcast');
    const { sim, plot } = sown(1, 12);
    expect(plot().watered).toBe(true);
    sleep(sim);
    expect(sim.world.common.day).toBe(13);
    expect(plot().watered).toBe(false);
  });

  it('sur 20 graines et 13 aubes: arrosé au lever si et seulement s’il pleut le matin', () => {
    const wrong: string[] = [];
    let dry = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { sim, plot } = sown(seed, 1);
      for (let day = 2; day <= 14; day++) {
        sim.world.minutes = NIGHT;
        wait(sim, 0.2);
        sleep(sim);
        const rain = rains(weather(seed, day, dayStart));
        if (!rain) dry++;
        if (plot().watered !== rain) wrong.push(`${String(seed)}/${String(day)}`);
      }
    }
    expect(dry).toBeGreaterThan(100);
    expect(wrong).toEqual([]);
  });

  it('une pluie venue dans la journée arrose', () => {
    const [seed, day] = find(
      (s, d) => !rains(weather(s, d, dayStart)) && rains(weather(s, d, 800)),
    );
    const { sim, plot } = sown(seed, day - 1);
    sleep(sim);
    expect(plot().watered).toBe(false);
    sim.world.minutes = 800;
    wait(sim, 0.2);
    expect(plot().watered).toBe(true);
  });

  it('l’arrosage à la main tient et compte double le lendemain', () => {
    const [seed, day] = find(
      (s, d) => !rains(weather(s, d, dayStart)) && !rains(weather(s, d + 1, dayStart)),
    );
    const { sim, plot } = sown(seed, day - 1);
    sleep(sim);
    const before = plot().growth;
    plot().watered = true;
    wait(sim, 0.2);
    expect(plot().watered).toBe(true);
    sleep(sim);
    expect(plot()).toMatchObject({ watered: false, growth: before + 2 });
  });

  it('couchés tôt: la pluie de la soirée sautée compte double, comme si on l’avait vue', () => {
    const [seed, day] = find(
      (s, d) =>
        ![dayStart, 900, 1000].some((m) => rains(weather(s, d, m))) &&
        wateredOn(content, s, 'essai-gare', d),
    );
    const { sim, plot } = sown(seed, day - 1);
    sleep(sim);
    sim.world.minutes = 1000;
    wait(sim, 0.2);
    const before = { ...plot() };
    expect(before.watered).toBe(false);
    sleep(sim);
    expect(plot()).toMatchObject({ growth: before.growth + 2, wet: before.wet + 1 });
  });

  it('en voyage: chaque jour de pluie de l’absence compte double, chaque jour sec une fois', () => {
    const [seed, first] = find((s, d) => {
      const rainy = [0, 1, 2].filter((i) => wateredOn(content, s, 'essai-gare', d + i)).length;
      return rainy === 1 && !wateredOn(content, s, 'essai-gare', d);
    });
    const { sim, plot } = sown(seed, first);
    plot().watered = false;
    sim.world.common.day = first + 3;
    sim.world.minutes = dayStart;
    wait(sim, 0.2);
    expect(plot()).toMatchObject({ days: 3, wet: 1, growth: 4 });
  });

  it('au retour d’un voyage, les jours manqués comptent secs et le matin sec n’arrose pas', () => {
    const [seed, day] = find((s, d) => d > 4 && !rains(weather(s, d, dayStart)));
    const { sim, plot } = sown(seed, day - 4);
    plot().watered = false;
    sim.world.common.day = day;
    sim.world.minutes = dayStart;
    wait(sim, 0.2);
    expect(plot()).toMatchObject({ day, watered: false, days: 4 });
  });
});
