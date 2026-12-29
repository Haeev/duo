import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as v from 'valibot';
import { MAP_MAX_SIDE, MapSchema } from '../src/donnees/schemas/lieu';
import { stripComments } from '../outils/nouveau';
import { fabriquer } from '../outils/lieu/chaine';
import { ErreurPlan, type PlanSource } from '../outils/lieu/schema';
import {
  chargerContexte,
  dossierGabarit,
  dossierPlan,
  ecrirePlan,
  lirePlan,
  PAQUET,
  type Contexte,
} from '../outils/lieu/source';

// La ville d'un seul tenant (ADR 0022, amendement du 2026-12-28): 512 x 512 m de dehors, 48 m d'annexe,
// et des quartiers que seul le tram relie. Un quartier factice, sans chemin à pied, est posé loin du
// quai du gabarit de plan: la liaison l'ouvre, son absence ou son verrou le ferme.

const VILLE = { largeur: 512, hauteur: 512 };
const PORT = 'port';

type Liaison = NonNullable<PlanSource['chemins']['liaisons']>[number];
const liaison = (edit: Partial<Liaison> = {}): Liaison => ({
  id: 'tram-port',
  a: 'quai',
  b: 'arret-port',
  ligne: 'la Ceinture (A)',
  verrou: null,
  pourquoi: 'aucun chemin à pied ne mène au port',
  ...edit,
});

/** Le verrou du tram: une barrière au bord du quai, posée là où `x`, `y` le disent. */
const VERROU: PlanSource['chemins']['verrous'][string] = {
  acte: 1,
  x: 40,
  y: 20,
  obstacle: 'la ligne attend son poseur de rails',
  leve: 'la ligne est rouverte',
  objet: 'barriere',
  modele: 'barriere-du-test',
  emprise: { largeur: 2, profondeur: 1 },
  pied: 'plan',
  pas_encore: 'Le tram ne passe pas encore.',
};

describe('liaisons entre quartiers', () => {
  let base: PlanSource;
  let ctx: Contexte;

  /** Le gabarit aux dimensions de la ville, avec le quartier du port à l'autre bout. */
  function ville(liaisons?: Liaison[]): PlanSource {
    const plan = structuredClone(base);
    plan.lieu.taille = VILLE;
    plan.lieu.annexe = 48;
    const [zone] = Object.values(plan.zones.zones);
    const [sol] = Object.values(plan.sols.par_zone);
    if (zone === undefined || sol === undefined) throw new Error('gabarit sans zone');
    plan.zones.zones[PORT] = {
      ...zone,
      poly: [
        [440, 440],
        [500, 440],
        [500, 500],
        [440, 500],
      ],
    };
    plan.sols.par_zone[PORT] = sol;
    plan.chemins.noeuds['arret-port'] = { x: 470, y: 470, zone: PORT };
    plan.chemins.noeuds['quai-port'] = { x: 480, y: 470, zone: PORT };
    if (liaisons !== undefined) plan.chemins.liaisons = liaisons;
    return plan;
  }
  const erreurs = async (plan: PlanSource): Promise<readonly string[]> =>
    (await fabriquer(plan, ctx)).rapport.erreurs;

  beforeAll(() => {
    base = lirePlan(dossierGabarit());
    ctx = chargerContexte('gabarit');
  });

  it('un quartier relié par une liaison est accepté, sur une carte de 512 x 560 que le jeu sait lire', async () => {
    const { fichiers, rapport } = await fabriquer(ville([liaison()]), ctx);
    expect(rapport.erreurs).toEqual([]);
    const carte = JSON.parse(fichiers.get('carte.json') ?? '{}') as Record<string, unknown>;
    const lue = v.parse(MapSchema, carte);
    expect([lue.width, lue.height]).toEqual([512, 560]);
    expect(lue.height).toBeLessThanOrEqual(MAP_MAX_SIDE);
    // Aucun lecteur en jeu pour l'instant: ni table dans la carte, ni arête où l'on marcherait.
    expect(carte).not.toHaveProperty('liaisons');
    expect(JSON.stringify(lue.graph?.edges)).not.toContain('arret-port');
  });

  it('le sens de la liaison ne compte pas, et une ligne en chaîne mène jusqu’au bout', async () => {
    const plan = ville([
      liaison({ id: 'tram-2', a: 'quai-loin', b: 'arret-port' }),
      liaison({ id: 'tram-1', a: 'arret-port', b: 'quai' }),
    ]);
    plan.zones.zones.loin = {
      ...plan.zones.zones[PORT],
      nom: 'loin',
      acte: 1,
      couleur: '#cccccc',
      poly: [
        [440, 10],
        [500, 10],
        [500, 60],
        [440, 60],
      ],
    };
    plan.sols.par_zone.loin = plan.sols.par_zone[PORT] ?? '';
    plan.chemins.noeuds['quai-loin'] = { x: 470, y: 30, zone: 'loin' };
    expect(await erreurs(plan)).toEqual([]);
  });

  it('le même quartier sans liaison reste refusé', async () => {
    const coupes = [
      'nœud arret-port coupé du quai, verrous ouverts',
      'nœud quai-port coupé du quai, verrous ouverts',
    ];
    expect(await erreurs(ville())).toEqual(coupes);
    expect(await erreurs(ville([]))).toEqual(coupes);
    // Une liaison entre deux nœuds du quartier coupé ne le relie pas à la ville.
    expect(await erreurs(ville([liaison({ a: 'quai-port' })]))).toEqual(coupes);
  });

  it('une liaison verrouillée ne se franchit pas tant que son verrou est fermé', async () => {
    const plan = ville([liaison({ verrou: 'V1' })]);
    plan.chemins.verrous.V1 = VERROU;
    plan.chemins.modeles_attendus = { 'barriere-du-test': 'modèle factice du test' };
    // Atteint verrous ouverts, mais pas verrous fermés: un quartier du premier acte est donc coupé.
    expect((await erreurs(plan)).filter((e) => e.includes('port'))).toEqual([
      'nœud arret-port du premier acte coupé du quai, verrous fermés',
      'nœud quai-port du premier acte coupé du quai, verrous fermés',
    ]);
    // Au deuxième acte, être fermé est normal; sans verrou sur la liaison, c'est une fuite.
    const zone = plan.zones.zones[PORT];
    if (zone === undefined) throw new Error('zone absente');
    zone.acte = 2;
    expect((await erreurs(plan)).filter((e) => e.includes('port'))).toEqual([]);
    plan.chemins.liaisons = [liaison()];
    expect((await erreurs(plan)).some((e) => e.startsWith('fuite') && e.includes(PORT))).toBe(true);
  });

  it('un verrou au-delà d’une liaison est éprouvé: contourné par l’herbe, il est dit', async () => {
    const plan = ville([liaison()]);
    // Dans le port, atteint par le seul tram, l'arête est barrée mais l'herbe la longe.
    plan.chemins.verrous.V1 = { ...VERROU, x: 475, y: 470 };
    plan.chemins.modeles_attendus = { 'barriere-du-test': 'modèle factice du test' };
    const arete = { classe: 'chemin', nom: null };
    plan.chemins.aretes.push(
      { ...arete, a: 'quai', b: 'descente', verrou: null },
      { ...arete, a: 'arret-port', b: 'quai-port', verrou: 'V1' },
    );
    expect(await erreurs(plan)).toEqual([
      'verrou V1 fermé: le nœud quai-port (zone port) est atteint à pied par la grille, le verrou se contourne',
    ]);
  });

  it('le gabarit commenté se copie tel quel: relu par la chaîne, il relie le quartier', async () => {
    const commente = readFileSync(
      path.join(PAQUET, 'donnees-src', '_gabarits', 'plan', 'liaison.jsonc'),
      'utf8',
    );
    const gabarit = JSON.parse(stripComments(commente)) as Record<string, unknown>;
    const dossier = mkdtempSync(path.join(tmpdir(), 'liaison-'));
    try {
      ecrirePlan(dossier, ville());
      const fichier = path.join(dossier, 'dehors', 'chemins.json');
      const chemins = JSON.parse(readFileSync(fichier, 'utf8')) as Record<string, unknown>;
      chemins.liaisons = [{ ...gabarit, a: 'quai', b: 'arret-port' }];
      writeFileSync(fichier, JSON.stringify(chemins));
      expect(await erreurs(lirePlan(dossier))).toEqual([]);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('une liaison fautive est refusée en clair', async () => {
    const plan = ville([
      liaison({ b: 'nulle-part' }),
      liaison({ id: 'boucle', b: 'quai' }),
      liaison({ id: 'fermee', verrou: 'V9' }),
      liaison({ id: 'fermee' }),
    ]);
    // Un arrêt au bord sud exact n'a pas de case; un x au-delà du bord lirait celle d'une autre ligne.
    plan.chemins.noeuds['arret-bord'] = { x: 470, y: 512, zone: PORT };
    plan.chemins.noeuds['arret-loin'] = { x: 600, y: 470, zone: PORT };
    const refus = await fabriquer(plan, ctx).then(
      () => '',
      (error: unknown) => {
        if (error instanceof ErreurPlan) return error.fautes.join('\n');
        throw error;
      },
    );
    expect(refus).toContain('liaison « tram-port »: nœud inconnu « nulle-part »');
    expect(refus).toContain('liaison « boucle »: ses deux bouts sont le même nœud');
    expect(refus).toContain('liaison « fermee »: verrou inconnu « V9 »');
    expect(refus).toContain('identifiant en double « fermee »');
    expect(refus).toContain('nœud « arret-bord » hors de la carte (470; 512) pour 512 x 512 m');
    expect(refus).toContain('nœud « arret-loin » hors de la carte (600; 470) pour 512 x 512 m');
  });
});

describe('Hautefonte au repère du plan de la ville', () => {
  it('dehors de 512 x 512 m, annexe de 48 m, la Gare où le plan de la ville la dessine', () => {
    const { lieu, zones } = lirePlan(dossierPlan('hautefonte'));
    expect([lieu.taille, lieu.annexe]).toEqual([VILLE, 48]);
    const points = zones.zones.G?.poly ?? [];
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([6, 224]);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([314, 448]);
  });
});
