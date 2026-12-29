// Six places de lumière (TV06, décision du 2026-12-29): la rue d'abord, les rames ensuite, et
// jamais une flaque qui saute.
import { describe, expect, it } from 'vitest';
import type { Lamp } from '../../src/rendu/encre/matiere';
import { LampSlots } from '../../src/rendu/encre/places-de-lampes';

const lamp = (x: number, more: Partial<Lamp> = {}): Lamp => ({
  x,
  y: 3,
  z: 0,
  radius: 5,
  shadow: true,
  ...more,
});
const SETTINGS = { fadeSeconds: 0.4, reach: 26 };
const always = (): boolean => true;

describe('places de lumière', () => {
  it('six au plus, les plus proches, la rue avant les rames même plus près', () => {
    const slots = new LampSlots(6, SETTINGS);
    const street = [2, 4, 6, 8, 20].map((x) => lamp(x));
    const trams = [1, 3, 5].map((x) => lamp(x, { vehicle: true, shadow: false }));
    slots.update([...trams, ...street, lamp(40)], 0, 0, 0, true, always);
    expect(slots.lamps).toHaveLength(6);
    for (const l of street) expect(slots.lamps).toContain(l);
    expect(slots.lamps).toContain(trams[0]);
    expect(slots.weights).toEqual([1, 1, 1, 1, 1, 1]);
    expect(slots.lamps[slots.caster()]).toBe(street[0]);
  });

  it('en marchant le long de vingt lampes, aucune part ne saute et la place n’est jamais prise', () => {
    const slots = new LampSlots(6, SETTINGS);
    const all = Array.from({ length: 20 }, (_, i) => lamp(i * 4));
    slots.update(all, 0, 0, 0, true, always);
    let swaps = 0;
    const share = new Map<Lamp, number>();
    slots.lamps.forEach((l, i) => share.set(l, slots.weights[i] ?? 0));
    for (let x = 0; x < 76; x += 4 / 60) {
      slots.update(all, x, 0, 1 / 60, false, always);
      expect(slots.lamps.length).toBeLessThanOrEqual(6);
      for (const l of all) {
        const at = slots.lamps.indexOf(l);
        const now = at < 0 ? 0 : (slots.weights[at] ?? 0);
        const before = share.get(l) ?? 0;
        expect(Math.abs(now - before)).toBeLessThan(0.05);
        if (before > 0 && now <= 0) swaps += 1;
        share.set(l, now);
      }
    }
    expect(swaps).toBeGreaterThan(8);
  });

  it('des lampes refaites au même endroit gardent leur part', () => {
    const slots = new LampSlots(6, SETTINGS);
    slots.update([lamp(1), lamp(2)], 0, 0, 0, true, always);
    const again = [lamp(1), lamp(2)];
    slots.update(again, 0, 0, 1 / 60, false, always);
    expect(slots.weights).toEqual([1, 1]);
    expect(slots.lamps[0]).toBe(again[0]);
  });

  it('une lampe éteinte ou hors de portée rend sa place', () => {
    const slots = new LampSlots(6, SETTINGS);
    const [a, b] = [lamp(1), lamp(2)];
    slots.update([a, b], 0, 0, 0, true, always);
    slots.update([a, b], 0, 0, 0, true, (l) => l === b);
    expect(slots.lamps).toEqual([b]);
    slots.update([a, b], 60, 0, 0, true, always);
    expect(slots.lamps).toEqual([]);
    expect(slots.caster()).toBe(-1);
  });
});
