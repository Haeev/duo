/**
 * `node outils/alleger-dialogues.ts [lieu...]`: retire des dialogues les champs écrits à leur valeur
 * par défaut (`"emote": null`, absent valant `null`), pour alléger les fiches embarquées. Sans
 * argument: Aubrune. Relançable sans effet; le reste du fichier garde sa mise en forme.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LIEUX = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'donnees', 'lieux');

/** Le texte sans ses `"emote": null`, premier, dernier ou au milieu de l'objet. */
function alleger(texte: string): string {
  return texte.replace(/\n[ \t]*"emote": null,/g, '').replace(/,\s*"emote": null(?=\s*\})/g, '');
}

/** Le même contenu, une fois les `emote` nuls ôtés: garde-fou avant d'écrire. */
function sansEmoteNul(texte: string): string {
  return JSON.stringify(JSON.parse(texte), (cle, valeur: unknown) =>
    cle === 'emote' && valeur === null ? undefined : valeur,
  );
}

const lieux = process.argv.slice(2);
let fichiers = 0;
let octets = 0;
for (const lieu of lieux.length > 0 ? lieux : ['aubrune']) {
  const dossier = path.join(LIEUX, lieu, 'dialogues');
  if (!existsSync(dossier)) throw new Error(`aucun dialogue: ${dossier}`);
  for (const nom of readdirSync(dossier).filter((n) => n.endsWith('.json'))) {
    const fichier = path.join(dossier, nom);
    const avant = readFileSync(fichier, 'utf8');
    const apres = alleger(avant);
    if (apres === avant) continue;
    if (JSON.stringify(JSON.parse(apres)) !== sansEmoteNul(avant))
      throw new Error(`${nom}: le contenu changerait, fichier laissé tel quel`);
    writeFileSync(fichier, apres);
    fichiers += 1;
    octets += Buffer.byteLength(avant) - Buffer.byteLength(apres);
  }
}
process.stdout.write(
  `${String(fichiers)} dialogue(s) allégé(s), ${String(octets)} octets gagnés\n`,
);
