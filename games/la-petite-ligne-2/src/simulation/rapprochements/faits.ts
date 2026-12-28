/**
 * Fait écrit par un dossier conclu (`archives.<id>` = « fait »): lu par les quêtes et les dialogues.
 * `archives.<id>.ficelles` ne sert qu'au Tableau (`threadMemo`).
 */
import type { ArchiveContent } from '../../donnees/schemas/rapprochements';
import type { FactValue } from '../../donnees/schemas/regles';
import { caseKey } from './lecture';
import { ARCHIVES } from './reglages';

export const ARCHIVE_FACT_HEAD: string = ARCHIVES.memory.head;

export function archiveFacts(archives: ArchiveContent): [string, ReadonlySet<FactValue>][] {
  return Object.keys(archives.cases).map((id) => [
    caseKey(id),
    new Set<FactValue>([ARCHIVES.memory.done]),
  ]);
}
