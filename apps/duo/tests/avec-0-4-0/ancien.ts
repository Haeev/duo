// Les classes de Duo 0.4.0. Leurs types sont lus comme ceux d'aujourd'hui, dont elles n'attendent
// qu'une partie; ce qu'elles n'ont pas encore ne s'appelle pas ici.
import type * as History from '../../src/main/data/local-history';
import type * as Saves from '../../src/main/data/local-saves';
import type * as Store from '../../src/main/data/store';
import type * as Network from '../../src/main/liaison/network-liaison';
import type * as Main from '../../src/main/platform';

export const { MachineStore } = (await import('duo-0-4-0/main/data/store')) as typeof Store;
export const { LocalSaves } = (await import('duo-0-4-0/main/data/local-saves')) as typeof Saves;
export const { LocalHistory } =
  (await import('duo-0-4-0/main/data/local-history')) as typeof History;
export const { NetworkLiaison } =
  (await import('duo-0-4-0/main/liaison/network-liaison')) as typeof Network;
export const { Platform } = (await import('duo-0-4-0/main/platform')) as typeof Main;

export const OLD_VERSION = '0.4.0';
