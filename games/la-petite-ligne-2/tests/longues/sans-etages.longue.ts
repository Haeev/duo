// Aubrune et Hautefonte n'ont pas d'étage: d'une version du code à l'autre, à données égales, leur
// marche et tous leurs maillages restent égaux au dernier bit près (ADR 0028). Se lance par
// `outils/comparer-sans-etages.sh`, qui donne le dossier des relevés (`LPL2_RELEVES`).
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { HAUTEFONTE, openHautefonte } from '../aides-hautefonte';
import { playersSheet, villagersSheet } from '../aides-marche';
import { confront } from '../aides-reference';
import { buildEverything, meshCount, sceneFingerprint } from '../rendu/aides-empreinte';

const folder = process.env.LPL2_RELEVES;

describe('toutes les tuiles des vrais lieux', () => {
  it.each(['aubrune', HAUTEFONTE])('%s: elles se construisent toutes', async (id) => {
    const content = await openHautefonte();
    expect(meshCount((await buildEverything(content, id)).root)).toBeGreaterThan(100);
  });
});

describe.skipIf(folder === undefined)('vrais lieux sans étage', () => {
  it.each(['aubrune', HAUTEFONTE])('%s: marche, habitants et maillages', async (id) => {
    const content = await openHautefonte();
    const map = JSON.stringify(content.places[id]?.map);
    confront(`${id}-carte`, createHash('sha256').update(map).digest('hex'), folder);
    confront(`${id}-joueurs`, playersSheet(content, id), folder);
    confront(`${id}-habitants`, villagersSheet(content, id, 200), folder);
    confront(
      `${id}-maillages`,
      sceneFingerprint((await buildEverything(content, id)).root),
      folder,
    );
  });
});
