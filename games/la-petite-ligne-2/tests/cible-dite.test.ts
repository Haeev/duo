// Ce que vise la touche d'action, nommé pour un lecteur d'écran (DG04): un habitant, un meuble, un
// objet au sol, un véhicule et sa remise, la portière d'un tram.
import { expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { promptModel } from '../src/interface/modeles';
import { groundAimId } from '../src/simulation/briques/ramasser';
import type { Aim } from '../src/simulation/briques/types';
import { rameAimId } from '../src/simulation/tramway/cible';
import { vehicleAimId } from '../src/simulation/vehicules/cible';
import { afterStory, aubruneContent } from './aides-fetes';

it('chaque sorte de cible a son nom, celle qui n’en a pas se tait', () => {
  const base = aubruneContent();
  const lines = { ceinture: { id: 'ceinture', name: 'La Ceinture' } };
  const content = {
    ...base,
    time: { ...base.time, trams: { aubrune: { lines } } },
  } as unknown as Content;
  const { world } = afterStory(base, []);
  const place = world.places.aubrune;
  if (place === undefined) throw new Error('lieu');
  place.ground.push({ id: 901, stack: { item: 'pain', count: 1 }, x: 0, y: 0 });
  const targetOf = (id: string): string | undefined => {
    const aim = { id, verb: 'Agir', action: 'pickup', refusal: null, x: 0, y: 0 } as unknown as Aim;
    const model = promptModel(content, world, 0, aim, { act: 'Espace', board: 'Espace' });
    return model?.kind === 'act' ? model.target : undefined;
  };
  const rail = content.places.aubrune?.vehicles.draisine?.name;
  expect(rail).toBeDefined();
  expect(targetOf('firmin')).toMatch(/^Firmin/u);
  expect(targetOf('enclume-forge')).toBe(content.props.enclume?.name);
  expect(targetOf(groundAimId(901))).toBe(content.items.pain?.name);
  expect(targetOf(vehicleAimId('board', 'draisine'))).toBe(rail);
  expect(targetOf(vehicleAimId('garage', 'draisine'))).toBe(rail);
  expect(targetOf(rameAimId('ceinture', 'gare'))).toBe('La Ceinture');
  expect(targetOf('inconnu')).toBeUndefined();
});
