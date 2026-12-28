/**
 * Contrôles croisés des dossiers d'archives, appelés par `donnees/valider.ts`: une fiche fausse
 * arrête le chargement avec son nom. Surtout, aucun dossier ne peut se bloquer: à tout moment, il
 * reste un rapprochement faisable, et ses deux papiers peuvent être à deux pupitres différents. Ses
 * conditions (`when`) se contrôlent avec celles des quêtes (`quetes/valider.ts`): un fait que rien
 * n'écrit fermerait le dossier à jamais.
 */
import type { Content } from '../../donnees/charger';
import type {
  ArchiveCaseDef,
  ArchiveContent,
  ArchiveField,
  ArchivePieceDef,
  ArchiveRef,
} from '../../donnees/schemas/rapprochements';
import type { Effect } from '../../donnees/schemas/regles';
import { interiorAt } from '../lieux/portes';

export interface ArchiveCheckers {
  effect(content: Content, e: Effect, at: string, problems: string[]): void;
}

function pieceProblems(piece: ArchivePieceDef, at: string): string[] {
  const problems: string[] = [];
  const marks = piece.lines.flatMap((l) => [...l.matchAll(/\{([^}]*)\}/g)].map((m) => m[1] ?? ''));
  const ids = piece.fields.map((f) => f.id);
  for (const id of new Set([...marks, ...ids])) {
    if (!ids.includes(id)) problems.push(`${at}: champ « ${id} » inconnu dans les lignes`);
    else if (marks.filter((m) => m === id).length !== 1)
      problems.push(`${at}: le champ « ${id} » doit paraître une fois dans les lignes`);
    if (ids.filter((i) => i === id).length > 1) problems.push(`${at}: champ « ${id} » en double`);
  }
  return problems;
}

function linkProblems(archives: ArchiveContent, def: ArchiveCaseDef, at: string): string[] {
  const problems: string[] = [];
  const entry = new Map(def.pieces.map((p) => [p.piece, p]));
  const fieldOf = (ref: ArchiveRef): ArchiveField | undefined =>
    archives.pieces[ref.piece]?.fields.find((f) => f.id === ref.field);
  const check = (ref: ArchiveRef, where: string): void => {
    if (!entry.has(ref.piece)) problems.push(`${where}: pièce « ${ref.piece} » hors du dossier`);
    else if (ref.field !== null && fieldOf(ref) === undefined)
      problems.push(`${where}: champ « ${ref.field} » inconnu dans « ${ref.piece} »`);
  };
  const ids = def.links.map((l) => l.id);
  for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i)))
    problems.push(`${at}: rapprochement « ${id} » en double`);
  for (const link of def.links) {
    const where = `${at}, rapprochement « ${link.id} »`;
    for (const { a, b } of link.ways) {
      check(a, where);
      check(b, where);
      const [f, g] = [fieldOf(a), fieldOf(b)];
      if (a.piece === b.piece) problems.push(`${where}: relie « ${a.piece} » à elle-même`);
      const stuck =
        archives.pieces[a.piece]?.onSite === true &&
        archives.pieces[b.piece]?.onSite === true &&
        entry.get(a.piece)?.desk === entry.get(b.piece)?.desk;
      if (stuck) problems.push(`${where}: deux papiers « sur place » au même pupitre`);
      if (link.relation === 'lack') {
        if ((a.field === null) === (b.field === null))
          problems.push(`${where}: « manque » oppose un champ à un papier entier`);
      } else if (f === undefined || g === undefined)
        problems.push(`${where}: « ${link.relation} » relie deux champs`);
      else if ((link.relation === 'agree') !== (f.value === g.value))
        problems.push(`${where}: les valeurs ne disent pas « ${link.relation} »`);
    }
  }
  for (const s of def.asides) for (const ref of [...s.a, ...s.b]) check(ref, `${at}, asides`);
  // À `k` rapprochements établis, plus de `k` doivent être faisables: il en reste donc un. Et sa
  // première paire doit être là: c'est elle que montrent les indices.
  for (let k = 0; k < def.links.length; k++) {
    const here = (ref: ArchiveRef): boolean => (entry.get(ref.piece)?.arrives ?? Infinity) <= k;
    const ready = def.links.filter((l) => l.ways.some((w) => here(w.a) && here(w.b)));
    if (ready.length <= k)
      problems.push(`${at}: impasse possible après ${String(k)} rapprochement(s)`);
    for (const { id, ways } of ready)
      if (ways[0] !== undefined && !(here(ways[0].a) && here(ways[0].b)))
        problems.push(`${at}, rapprochement « ${id} »: la première façon arrive après une autre`);
  }
  for (const { piece } of def.pieces) {
    if (archives.pieces[piece]?.misleading !== true) continue;
    const unmasked = def.links.some(
      (l) =>
        l.relation === 'contradict' &&
        l.ways.some((w) => w.a.piece === piece || w.b.piece === piece),
    );
    if (!unmasked) problems.push(`${at}: rien ne démasque le papier trompeur « ${piece} »`);
  }
  return problems;
}

export function validateArchives(content: Content, checks: ArchiveCheckers): string[] {
  const problems: string[] = [];
  const owner = new Map<string, string>();
  for (const [placeId, archives] of Object.entries(content.book.archives)) {
    const place = content.places[placeId];
    if (place === undefined) continue;
    const base = `lieux/${placeId}/archives`;
    for (const piece of Object.values(archives.pieces))
      problems.push(...pieceProblems(piece, `${base}/${piece.id}.json`));
    for (const def of Object.values(archives.cases)) {
      const at = `${base}/${def.id}.json`;
      const first = owner.get(def.id);
      if (first !== undefined) problems.push(`${at}: identifiant de dossier déjà pris à ${first}`);
      owner.set(def.id, placeId);
      if (!place.villagers.some((v) => v.id === def.keeper))
        problems.push(`${at}: habitant inconnu « ${def.keeper} »`);
      const rooms = def.desks.map(({ object }) => {
        const found = place.map.objects.find((o) => o.id === object);
        if (found?.when !== undefined)
          problems.push(`${at}: le pupitre « ${object} » est un meuble conditionné`);
        if (found === undefined) problems.push(`${at}: meuble « ${object} » absent de la carte`);
        return found === undefined ? null : interiorAt(place, found.x, found.y);
      });
      if (rooms[0] !== rooms[1])
        problems.push(`${at}: les deux pupitres ne sont pas dans le même intérieur`);
      const ids = def.pieces.map((p) => p.piece);
      for (const id of new Set(ids)) {
        if (archives.pieces[id] === undefined) problems.push(`${at}: pièce inconnue « ${id} »`);
        if (ids.indexOf(id) !== ids.lastIndexOf(id))
          problems.push(`${at}: pièce « ${id} » donnée deux fois`);
      }
      for (const desk of [0, 1] as const)
        if (!def.pieces.some((p) => p.desk === desk && p.arrives === 0))
          problems.push(`${at}: le pupitre ${String(desk)} n'a aucun papier à l'ouverture`);
      problems.push(...linkProblems(archives, def, at));
      for (const e of def.effects) checks.effect(content, e, at, problems);
    }
  }
  return problems;
}
