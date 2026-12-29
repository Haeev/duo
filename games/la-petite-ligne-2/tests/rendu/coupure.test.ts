// Coupure au noir du trajet et de l'ouverture d'une partie (relecture JR05, JS02): les compilations
// tombent pendant le noir, et la lumière remonte sans saut.
import { describe, expect, it } from 'vitest';
import { Cut } from '../../src/rendu/voyage/coupure';
import { TRIP_SETTINGS } from '../../src/rendu/voyage/reglages';

const SETTINGS = TRIP_SETTINGS;

describe('coupure au noir', () => {
  it('n’assombrit rien tant qu’elle n’a pas commencé', () => {
    expect(new Cut(SETTINGS).step(0.016, false)).toBe(1);
  });

  it('reste au noir tant qu’un programme attend, puis remonte sans saut', () => {
    const cut = new Cut(SETTINGS);
    cut.start();
    for (let i = 0; i < 12; i++) expect(cut.step(0.17, false)).toBe(0);
    // La première image d'après a payé la dernière compilation: sa durée n'avale pas le fondu.
    const light = [cut.step(0.2, true)];
    while ((light.at(-1) ?? 1) < 1) light.push(cut.step(0.016, true));
    expect(light[0]).toBeLessThan(0.3);
    for (let i = 1; i < light.length; i++)
      expect((light[i] ?? 0) - (light[i - 1] ?? 0)).toBeGreaterThan(0);
    expect(cut.step(0.016, false)).toBe(1);
  });

  it('ne compte ni l’image du chargement, ni un gel, dans le délai du noir', () => {
    const cut = new Cut(SETTINGS);
    cut.start();
    expect(cut.dark).toBe(true);
    // Le lieu a mis 9 s à se charger: rien n'est encore compilé.
    expect(cut.step(9, false)).toBe(0);
    // Fenêtre réduite une minute: une image ne vide pas le délai.
    expect(cut.step(60, false)).toBe(0);
    for (let i = 0; i < 10; i++) expect(cut.step(0.17, false)).toBe(0);
    expect(cut.dark).toBe(true);
    expect(cut.step(0.016, true)).toBeGreaterThan(0);
    expect(cut.dark).toBe(false);
  });

  it('ne compte pas l’image du chargement: tout le délai reste après elle', () => {
    const cut = new Cut(SETTINGS);
    cut.start();
    cut.step(2.9, false);
    for (let t = 1; t < SETTINGS.holdSeconds; t++) expect(cut.step(1, false)).toBe(0);
    expect(cut.dark).toBe(true);
  });

  it('borne le noir en temps réel: le délai et une image, jusqu’à cinq secondes par image', () => {
    for (const image of [0.1, 0.25, 1, 2, 3.5, 5]) {
      const cut = new Cut(SETTINGS);
      cut.start();
      cut.step(4, false);
      let black = 0;
      while (cut.step(image, false) === 0) black += image;
      expect(black, `images de ${String(image)} s`).toBeLessThanOrEqual(
        SETTINGS.holdSeconds + image,
      );
    }
  });

  it('ne retient pas l’image plus longtemps que prévu', () => {
    const cut = new Cut(SETTINGS);
    cut.start();
    let black = 0;
    while (cut.step(0.1, false) === 0) black += 0.1;
    expect(black).toBeLessThan(SETTINGS.holdSeconds + 0.2);
  });
});
