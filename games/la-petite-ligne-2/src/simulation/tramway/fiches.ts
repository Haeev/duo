/** Les fiches `tramway/` d'un lieu, rangées par sorte. */
import type { TramNetwork } from '../../donnees/charger-temps';
import type {
  RendezvousDef,
  TramLineDef,
  TramSheet,
  TramStopDef,
} from '../../donnees/schemas/tramway';

export { TramSheetSchema } from '../../donnees/schemas/tramway';

/** `null` sans aucune fiche: le lieu n'a pas de réseau. */
export function networkOfSheets(sheets: readonly TramSheet[]): TramNetwork | null {
  if (sheets.length === 0) return null;
  const lines: Record<string, TramLineDef> = {};
  const stops: Record<string, TramStopDef> = {};
  const meetings: Record<string, RendezvousDef> = {};
  for (const sheet of sheets) {
    if (sheet.kind === 'ligne-de-tram') lines[sheet.id] = sheet;
    else if (sheet.kind === 'arret') stops[sheet.id] = sheet;
    else meetings[sheet.id] = sheet;
  }
  return { lines, stops, meetings };
}
