/**
 * Fautes de fond d'un plan (la forme des fichiers est tenue par `schema.ts`): références vers un
 * nœud, une zone, un bâtiment ou une condition qui n'existent pas, type de meuble inconnu,
 * identifiant en double, meuble hors des murs. Toutes les fautes sont dites d'un coup, avec le
 * fichier et l'élément. Les règles de level design (accès, vues, fêtes) restent aux contrôles
 * lancés après la fabrication (`outils.controles` de `lieu.json`).
 */
import {
  cheminInterieur,
  ErreurPlan,
  FICHIER_ETAGES,
  FICHIERS,
  ID_MAX,
  idJeu,
  nomsDuPassage,
  type Interieur,
  type PlanSource,
} from './schema.ts';
import { assisesDe, calculerEtages, fautesGraphe, fautesMarches } from './etages.ts';
import { fautesImmeuble } from './immeubles.ts';
import { fautesReserves } from './reserves.ts';
import type { Contexte } from './source.ts';
import { fautesVoies } from './voies.ts';
import { fautesVoiesHautes } from './voies-hautes.ts';
import { restesDe } from './verrous.ts';

/** Tolérance des comparaisons de longueurs (m). */
const EPSILON = 1e-6;

function fr(n: number): string {
  return String(n).replace('.', ',');
}

function doublons(ids: readonly string[]): string[] {
  const vus = new Set<string>();
  const out = new Set<string>();
  for (const id of ids) {
    if (vus.has(id)) out.add(id);
    vus.add(id);
  }
  return [...out];
}

/** Distance la plus grande entre la case d'un passage et son nœud (m), comme pour une porte. */
const NOEUD_DU_PASSAGE = 10;

/** Ce qui est sous terre (`dans`) ne se rejoint que par les passages de sa pièce. */
function validerSousTerre(src: PlanSource, dire: (faute: string) => void): void {
  const chemins = FICHIERS.chemins.chemin;
  const dansDe = (id: string): string | undefined => src.chemins.noeuds[id]?.dans;
  const surface = (id: string, fichier: string, quoi: string): void => {
    if (dansDe(id) !== undefined)
      dire(`${fichier}: ${quoi}: le nœud « ${id} » est sous terre, il en faut un du dehors`);
  };
  for (const b of src.batiments.batiments)
    surface(b.noeud, FICHIERS.batiments.chemin, `bâtiment « ${b.id} »`);
  for (const l of src.chemins.liaisons ?? []) {
    surface(l.a, chemins, `liaison « ${l.id} »`);
    surface(l.b, chemins, `liaison « ${l.id} »`);
  }
  for (const it of Object.values(src.interieurs))
    for (const p of it.passages ?? [])
      surface(p.noeud, cheminInterieur(it.id), `passage « ${p.id} »`);
  for (const a of src.chemins.aretes) {
    const [da, db] = [dansDe(a.a), dansDe(a.b)];
    if (da === undefined && db === undefined) continue;
    const quoi = `${chemins}: arête ${a.a} - ${a.b}`;
    if (da !== undefined && db !== undefined) {
      const versB = src.interieurs[da]?.escaliers.some((e) => e.vers === db) === true;
      const versA = src.interieurs[db]?.escaliers.some((e) => e.vers === da) === true;
      if (da !== db && !(versA && versB))
        dire(
          `${quoi}: ses bouts sont dans deux pièces sans escalier aller et retour: ajoute ${[
            ...(versB ? [] : [`« vers »: « ${db} » dans ${cheminInterieur(da)}`]),
            ...(versA ? [] : [`« vers »: « ${da} » dans ${cheminInterieur(db)}`]),
          ].join(' et ')}`,
        );
      if (a.verrou !== null)
        dire(
          `${quoi}: un verrou sous terre ne ferme rien, mets « ${a.verrou} » sur un passage de la pièce`,
        );
      continue;
    }
    const dehors = da === undefined ? a.a : a.b;
    const piece = src.interieurs[da ?? db ?? ''];
    const passages = (piece?.passages ?? []).filter((p) => p.noeud === dehors);
    // La cave d'une maison: on y entre aussi du nœud qui dessert la porte de son bâtiment.
    const parLaPorte =
      (piece?.porte ?? null) !== null &&
      src.batiments.batiments.some((b) => b.id === piece?.batiment && b.noeud === dehors);
    if (parLaPorte && a.verrou === null) continue;
    if (passages.length === 0)
      dire(`${quoi}: aucun passage de la pièce « ${da ?? db ?? ''} » ne sort à « ${dehors} »`);
    else if (!passages.some((p) => (p.verrou ?? null) === a.verrou))
      dire(`${quoi}: l'arête et son passage portent le même verrou, ou aucun`);
    if (a.verrou !== null) {
      const v = a.verrou;
      if (!src.chemins.aretes.some((e) => e.verrou === v && !dansDe(e.a) && !dansDe(e.b)))
        dire(
          `${quoi}: le verrou « ${v} » ne ferme aucune arête du dehors: son obstacle n'aurait pas de place`,
        );
    }
  }
}

/**
 * Le jeu nomme ses portes et ses nœuds d'après le plan: deux noms qui se confondent une fois mis en
 * forme, et l'un des deux disparaît. Un nom de passage trop long serait coupé, donc refusé.
 */
function validerNomsFabriques(src: PlanSource, dire: (faute: string) => void): void {
  const origines = new Map<string, string[]>();
  const noter = (id: string, origine: string): void => {
    origines.set(id, [...(origines.get(id) ?? []), origine]);
  };
  for (const [id, n] of Object.entries(src.chemins.noeuds))
    if (n.dans === undefined) noter(idJeu(id), `${FICHIERS.chemins.chemin}, nœud « ${id} »`);
  for (const it of Object.values(src.interieurs)) {
    const iid = idJeu(it.id);
    const fichier = cheminInterieur(it.id);
    if (it.porte !== null) noter(`${iid}-porte`, `${fichier}, porte`);
    for (const e of it.escaliers)
      noter(
        `${iid}-esc-${idJeu(e.vers)}`.slice(0, ID_MAX),
        `${fichier}, escalier vers « ${e.vers} »`,
      );
    for (const p of it.points) noter(p.id, `${fichier}, point « ${p.id} »`);
    for (const p of it.passages ?? []) {
      const { ici, dehors } = nomsDuPassage(iid, p.id);
      for (const nom of [ici, dehors]) noter(nom, `${fichier}, passage « ${p.id} »`);
      if (dehors.length > ID_MAX)
        dire(
          `${fichier}: le passage « ${p.id} » donne « ${dehors} », plus de ${ID_MAX} caractères: raccourcis-le`,
        );
    }
  }
  for (const [id, liste] of origines)
    if (liste.length > 1)
      dire(`identifiant fabriqué en double « ${id} »: ${liste.join('; ')}: renomme l'un des deux`);
}

function fautesInterieur(
  it: Interieur,
  cle: string,
  src: PlanSource,
  ctx: Contexte,
  dire: (faute: string) => void,
): void {
  const fichier = cheminInterieur(cle);
  if (it.id !== cle) dire(`${fichier}: « id » vaut « ${it.id} », le fichier s'appelle « ${cle} »`);
  const batiment = src.batiments.batiments.find((b) => b.id === it.batiment);
  if (it.batiment === null) {
    if (it.porte !== null)
      dire(`${fichier}: une pièce sans bâtiment n'a pas de « porte », mais des « passages »`);
  } else if (batiment === undefined)
    dire(`${fichier}: bâtiment inconnu « ${it.batiment} » (dehors/batiments.json)`);
  else if (it.porte !== null && batiment.porte === null)
    dire(`${fichier}: porte vers le dehors, mais le bâtiment « ${it.batiment} » n'a pas de porte`);
  const dedans = (x: number, y: number): boolean =>
    x >= -EPSILON && x <= it.largeur + EPSILON && y >= -EPSILON && y <= it.hauteur + EPSILON;
  for (const [nom, [x, y, l, h]] of it.pieces)
    if (!dedans(x, y) || !dedans(x + l, y + h))
      dire(`${fichier}: la pièce « ${nom} » dépasse des murs (${it.largeur} x ${it.hauteur} m)`);
  for (const [x, y, l, h] of it.cloisons)
    if (!dedans(x, y) || !dedans(x + l, y + h))
      dire(`${fichier}: la cloison (${x}, ${y}, ${l}, ${h}) dépasse des murs`);
  for (const nom of Object.keys(it.fonctions ?? {}))
    if (!it.pieces.some(([piece]) => piece === nom))
      dire(`${fichier}: « fonctions » nomme la pièce « ${nom} », absente de « pieces »`);
  const parId = new Map(it.meubles.map((m) => [m.id, m]));
  for (const m of it.meubles) {
    const fiche = m.type === null ? undefined : ctx.meubles.get(m.type);
    if (m.type !== null && fiche === undefined && m.modele === undefined)
      dire(
        `${fichier}: « ${m.id} »: type inconnu « ${m.type} » (aucune fiche donnees/commun/meubles/${m.type}.json)`,
      );
    if (m.type === null && m.modele === undefined)
      dire(`${fichier}: « ${m.id} »: sans type, il lui faut le nom du modèle à créer (« modele »)`);
    if (m.on !== undefined) {
      const porteur = parId.get(m.on);
      if (porteur === undefined)
        dire(`${fichier}: « ${m.id} » est posé sur « ${m.on} », qui n'est pas dans cette pièce`);
      else if (porteur.on !== undefined)
        dire(`${fichier}: « ${m.id} » est posé sur « ${m.on} », lui-même posé sur un meuble`);
    }
    // Un objet posé sur un meuble tient dans la pièce par son centre; les autres par toute leur emprise.
    const tourne = m.rotation === 1 || m.rotation === 3;
    const w = fiche === undefined || m.on !== undefined ? 0 : tourne ? fiche.h : fiche.w;
    const h = fiche === undefined || m.on !== undefined ? 0 : tourne ? fiche.w : fiche.h;
    if (!dedans(m.x - w / 2, m.y - h / 2) || !dedans(m.x + w / 2, m.y + h / 2))
      dire(
        `${fichier}: « ${m.id} » est hors des murs: emprise de x ${fr(m.x - w / 2)} à ${fr(m.x + w / 2)} et de y ${fr(m.y - h / 2)} à ${fr(m.y + h / 2)}, pour une pièce de ${it.largeur} x ${it.hauteur} m`,
      );
  }
  for (const p of it.points)
    if (!dedans(p.x, p.y)) dire(`${fichier}: le point « ${p.id} » est hors des murs`);
  if (it.porte !== null && !dedans(it.porte.x, it.porte.y))
    dire(`${fichier}: la porte est hors des murs`);
  for (const e of it.escaliers) {
    if (!dedans(e.x, e.y)) dire(`${fichier}: l'escalier vers « ${e.vers} » est hors des murs`);
    const autre = src.interieurs[e.vers];
    if (autre === undefined) dire(`${fichier}: escalier vers un intérieur inconnu « ${e.vers} »`);
    else if (!autre.escaliers.some((back) => back.vers === it.id))
      dire(
        `${fichier}: l'escalier vers « ${e.vers} » n'a pas son retour dans ${cheminInterieur(e.vers)}`,
      );
  }
  for (const p of it.passages ?? []) {
    if (!dedans(p.x, p.y)) dire(`${fichier}: le passage « ${p.id} » est hors des murs`);
    // Le passage tient dans le mur qui le porte, de part et d'autre de sa case.
    const demi = (p.largeur ?? 0) / 2;
    const [long, mur] = p.regard % 2 === 0 ? [p.x, it.largeur] : [p.y, it.hauteur];
    if (long - demi < -EPSILON || long + demi > mur + EPSILON)
      dire(
        `${fichier}: le passage « ${p.id} », large de ${fr(p.largeur ?? 0)} m, dépasse du mur qui le porte (${fr(mur)} m, passage de ${fr(long - demi)} à ${fr(long + demi)})`,
      );
    const { x, y } = p.dehors;
    if (x < 0 || x >= src.lieu.taille.largeur || y < 0 || y >= src.lieu.taille.hauteur)
      dire(`${fichier}: le passage « ${p.id} » sort hors de la carte (${fr(x)}; ${fr(y)})`);
    if (!Object.hasOwn(src.chemins.noeuds, p.noeud))
      dire(`${fichier}: le passage « ${p.id} » mène à un nœud inconnu « ${p.noeud} »`);
    if (p.verrou !== undefined && !Object.hasOwn(src.chemins.verrous, p.verrou))
      dire(`${fichier}: le passage « ${p.id} » a un verrou inconnu « ${p.verrou} »`);
    if (p.refus !== undefined && p.verrou === undefined)
      dire(`${fichier}: le passage « ${p.id} » a un « refus », mais aucun verrou`);
    const noeud = src.chemins.noeuds[p.noeud];
    if (noeud !== undefined && noeud.dans === undefined) {
      const ecart = Math.hypot(noeud.x - x, noeud.y - y);
      if (ecart > NOEUD_DU_PASSAGE)
        dire(
          `${fichier}: le passage « ${p.id} » sort à ${fr(Math.round(ecart * 10) / 10)} m de son nœud « ${p.noeud} », il en faut ${NOEUD_DU_PASSAGE} au plus`,
        );
      const vers = src.chemins.aretes.filter(
        (a) =>
          (a.a === p.noeud && src.chemins.noeuds[a.b]?.dans === it.id) ||
          (a.b === p.noeud && src.chemins.noeuds[a.a]?.dans === it.id),
      );
      if (vers.length === 0)
        dire(
          `${fichier}: le passage « ${p.id} »: aucune arête de « ${p.noeud} » vers un nœud de cette pièce (dehors/chemins.json)`,
        );
    }
  }
  if (it.porte === null && it.escaliers.length === 0 && (it.passages ?? []).length === 0)
    dire(`${fichier}: ni porte, ni escalier, ni passage: on n'y entre pas`);
  const { largeur, hauteur } = src.lieu.taille;
  if (
    it.annexe.x < 0 ||
    it.annexe.x + it.largeur > largeur ||
    it.annexe.y <= hauteur ||
    it.annexe.y + it.hauteur > hauteur + src.lieu.annexe
  )
    dire(
      `${fichier}: « annexe » (${it.annexe.x}, ${it.annexe.y}) sort de l'annexe du lieu (x de 0 à ${largeur}, y de ${hauteur + 1} à ${hauteur + src.lieu.annexe})`,
    );
}

/** Modèle fermé d'un pied et ses restes (absent: `<modele>-open`; `null`: rien ne reste). */
function piedVerrou(
  modele: string,
  ouvert: string | null | undefined,
): { modele: string; ouvert: string | null } {
  return { modele, ouvert: ouvert === undefined ? restesDe(modele) : ouvert };
}

/**
 * Chaque verrou montre un obstacle du catalogue des décors: son modèle y est, ou il attend dans
 * `modeles_attendus` (il montre alors une barrière de repli). Un modèle livré qui attend encore,
 * ou une attente qu'aucun verrou ne cite, est une faute: la liste se vide à la livraison, elle ne
 * cache rien. Le modèle levé, facultatif, n'est pas contrôlé ici (absent: rien ne reste).
 */
function validerModelesVerrous(
  src: PlanSource,
  ctx: Contexte,
  dire: (faute: string) => void,
): void {
  const catalogue = ctx.decors;
  if (catalogue === undefined) return;
  const chemins = FICHIERS.chemins.chemin;
  const attendus = src.chemins.modeles_attendus ?? {};
  const cites = new Set<string>();
  for (const [id, verrou] of Object.entries(src.chemins.verrous)) {
    // Sans modèle, l'obstacle est le sol (`sous`): rien n'est dû au catalogue.
    const base = verrou.modele;
    if (base === null) continue;
    // Le modèle du verrou, puis celui de chaque pied qui le surcharge (le portillon de la berge).
    const pieds = [
      piedVerrou(base, verrou.modele_ouvert),
      ...(verrou.pieds ?? []).map((p) =>
        p.modele === undefined
          ? piedVerrou(base, p.modele_ouvert ?? verrou.modele_ouvert)
          : piedVerrou(p.modele, p.modele_ouvert),
      ),
    ];
    for (const { modele, ouvert } of pieds) {
      // Un obstacle posé sur un ouvrage (`sous`) remplace son tablier: ses restes le remettent,
      // ils sont donc dus comme le modèle fermé.
      const dus = verrou.sous === undefined || ouvert === null ? [modele] : [modele, ouvert];
      for (const m of dus) {
        cites.add(m);
        if (!catalogue.has(m) && !(m in attendus))
          dire(
            `${chemins}: verrou « ${id} »: le modèle « ${m} » n'est pas au catalogue des décors (assets/commun/decors/decors.json); commande-le et nomme-le dans « modeles_attendus » en attendant`,
          );
      }
      if (verrou.sous !== undefined && ouvert === null)
        dire(`${chemins}: verrou « ${id} »: avec « sous », il faut des restes (« modele_ouvert »)`);
    }
  }
  for (const modele of Object.keys(attendus)) {
    if (catalogue.has(modele))
      dire(
        `${chemins}: « modeles_attendus »: « ${modele} » est livré au catalogue des décors, retire-le de la liste d'attente`,
      );
    if (!cites.has(modele))
      dire(`${chemins}: « modeles_attendus »: « ${modele} » n'est le modèle d'aucun verrou`);
  }
}

/** Lève `ErreurPlan` avec toutes les fautes de fond du plan. */
/** Les étages (ADR 0028): pentes, marches et murs, bâtiments à plat, graphe d'accord, marches libres. */
function validerEtages(src: PlanSource, ctx: Contexte, dire: (faute: string) => void): void {
  const { etages, chemins } = src;
  const aretes = chemins.aretes.flatMap((e) => {
    const [a, b] = [chemins.noeuds[e.a], chemins.noeuds[e.b]];
    if (a === undefined || b === undefined || a.dans !== undefined || b.dans !== undefined)
      return [];
    const { classe, largeur } = e;
    return [
      { nom: `${e.a} - ${e.b}`, classe, largeur, a: [a.x, a.y] as const, b: [b.x, b.y] as const },
    ];
  });
  for (const faute of fautesGraphe(etages, aretes)) dire(`${FICHIERS.chemins.chemin}: ${faute}`);
  if (etages === undefined) return;
  const { largeur, hauteur } = src.lieu.taille;
  const batiments = src.batiments.batiments;
  const relief = calculerEtages(etages, largeur, hauteur, hauteur, assisesDe(batiments));
  for (const faute of relief.fautes) dire(`${FICHIER_ETAGES.chemin}: ${faute}`);
  // Le pinceau des façades compte ses étages depuis l'altitude 0: un immeuble plus haut serait mal peint.
  for (const b of batiments)
    if (b.gabarit.base === 'immeuble' && Math.abs(relief.planchers.get(b.id)?.sol ?? 0) > 0.05)
      dire(
        `${FICHIERS.batiments.chemin}: « ${b.id} »: un immeuble à façades peintes ne se pose qu'à l'altitude 0 (ADR 0028)`,
      );
  const pleins = [
    ...src.mobilier.meubles,
    ...src.nature.arbres.map((a) => ({ ...a, rotation: 0 })),
  ].flatMap((m) => {
    const fiche = m.type === null ? undefined : ctx.meubles.get(m.type);
    if (fiche?.solid !== true) return [];
    const [w, h] = m.rotation % 2 === 0 ? [fiche.w, fiche.h] : [fiche.h, fiche.w];
    return [{ id: m.id, x: m.x, y: m.y, w, h }];
  });
  for (const faute of fautesMarches(etages, pleins)) dire(faute);
}

export function validerPlan(src: PlanSource, ctx: Contexte): void {
  const fautes: string[] = [];
  const dire = (faute: string): void => {
    fautes.push(faute);
  };
  const zones = new Set(Object.keys(src.zones.zones));
  const noeuds = new Set(Object.keys(src.chemins.noeuds));
  const verrous = new Set(Object.keys(src.chemins.verrous));
  const { largeur, hauteur } = src.lieu.taille;
  const noeud = (id: string, fichier: string, quoi: string): void => {
    if (!noeuds.has(id)) dire(`${fichier}: ${quoi}: nœud inconnu « ${id} » (dehors/chemins.json)`);
  };
  const zone = (id: string, fichier: string, quoi: string): void => {
    if (!zones.has(id)) dire(`${fichier}: ${quoi}: zone inconnue « ${id} » (dehors/zones.json)`);
  };

  // ---- chemins
  const chemins = FICHIERS.chemins.chemin;
  for (const [id, n] of Object.entries(src.chemins.noeuds)) {
    zone(n.zone, chemins, `nœud « ${id} »`);
    if (n.dans !== undefined && !src.interieurs[n.dans]?.points.some((p) => p.id === idJeu(id)))
      dire(
        `${chemins}: nœud « ${id} »: « dans » veut un point du même nom dans l'intérieur « ${n.dans} »`,
      );
    // Les contrôles d'accès lisent la case du nœud: hors de la carte, il n'en a pas.
    if (n.x < 0 || n.x >= largeur || n.y < 0 || n.y >= hauteur)
      dire(
        `${chemins}: nœud « ${id} » hors de la carte (${fr(n.x)}; ${fr(n.y)}) pour ${largeur} x ${hauteur} m`,
      );
  }
  for (const a of src.chemins.aretes) {
    noeud(a.a, chemins, 'arête');
    noeud(a.b, chemins, 'arête');
    if (a.verrou !== null && !verrous.has(a.verrou))
      dire(`${chemins}: arête ${a.a} - ${a.b}: verrou inconnu « ${a.verrou} »`);
  }
  const liaisons = src.chemins.liaisons ?? [];
  for (const id of doublons(liaisons.map((l) => l.id)))
    dire(`${chemins}: identifiant en double « ${id} » (liaisons)`);
  for (const l of liaisons) {
    noeud(l.a, chemins, `liaison « ${l.id} »`);
    noeud(l.b, chemins, `liaison « ${l.id} »`);
    if (l.a === l.b) dire(`${chemins}: liaison « ${l.id} »: ses deux bouts sont le même nœud`);
    if (l.verrou !== null && !verrous.has(l.verrou))
      dire(`${chemins}: liaison « ${l.id} »: verrou inconnu « ${l.verrou} »`);
  }
  for (const [id, verrou] of Object.entries(src.chemins.verrous)) {
    if (verrou.modele === null && verrou.sous === undefined)
      dire(`${chemins}: verrou « ${id} »: sans modèle, c'est le sol qui barre: « sous » est dû`);
    const restes = verrou.modele_ouvert !== undefined && verrou.modele_ouvert !== null;
    if (verrou.modele === null && (restes || verrou.pieds !== undefined))
      dire(`${chemins}: verrou « ${id} »: sans modèle, ni « modele_ouvert » ni « pieds »`);
    // Un pied se repère par son arête: elle existe et porte ce verrou, une seule fois.
    const vus = new Set<string>();
    for (const p of verrou.pieds ?? []) {
      const cle = [...p.arete].sort().join(' - ');
      const arete = src.chemins.aretes.find(
        (a) =>
          (a.a === p.arete[0] && a.b === p.arete[1]) || (a.a === p.arete[1] && a.b === p.arete[0]),
      );
      if (arete?.verrou !== id)
        dire(
          `${chemins}: verrou « ${id} »: pied « ${cle} »: aucune arête de ce verrou entre ces nœuds`,
        );
      if (vus.has(cle)) dire(`${chemins}: verrou « ${id} »: pied « ${cle} » décrit deux fois`);
      if (p.plein !== undefined && p.efface !== undefined)
        dire(
          `${chemins}: verrou « ${id} »: pied « ${cle} »: « plein » et « efface » se contredisent: n'en garde qu'un`,
        );
      if (
        verrou.efface !== undefined &&
        p.modele !== undefined &&
        p.plein === undefined &&
        p.efface === undefined
      )
        dire(
          `${chemins}: verrou « ${id} »: pied « ${cle} »: le verrou s'« efface », mais un pied qui a son propre modèle reste plein: écris pourquoi dans « plein », ou retire son « modele »`,
        );
      if (p.plein !== undefined && p.modele === undefined)
        dire(
          `${chemins}: verrou « ${id} »: pied « ${cle} »: « plein » ne vaut que pour un pied qui a son propre « modele »: celui-ci s'efface avec le verrou; donne-lui un « modele », ou retire « plein »`,
        );
      vus.add(cle);
    }
  }
  validerModelesVerrous(src, ctx, dire);

  validerEtages(src, ctx, dire);

  // ---- zones, sols, nature
  for (const id of zones)
    if (src.sols.par_zone[id] === undefined)
      dire(`${FICHIERS.sols.chemin}: par_zone: aucun sol pour la zone « ${id} »`);
  for (const e of src.zones.bordures.exceptions)
    zone(e.zone, FICHIERS.zones.chemin, 'exception de bordure');
  for (const habillage of [
    src.zones.bordures.defaut,
    ...Object.values(src.zones.bordures.regle),
    ...src.zones.bordures.exceptions.map((e) => e.habillage),
    ...(src.zones.bordures.rendus ?? []),
  ])
    if (src.zones.bordures.habillages[habillage] === undefined)
      dire(`${FICHIERS.zones.chemin}: bordures: habillage inconnu « ${habillage} »`);
  const nature = FICHIERS.nature.chemin;
  for (const veg of src.nature.vegetation) zone(veg.zone, nature, 'végétation');
  for (const r of src.nature.ressources)
    if (r.noeud !== undefined) noeud(r.noeud, nature, `ressource « ${r.id} »`);
  for (const coin of src.nature.peche_lieu)
    if (!src.nature.ressources.some((r) => r.id === coin.ressource))
      dire(`${nature}: coin de pêche « ${coin.id} »: ressource inconnue « ${coin.ressource} »`);

  // ---- bâtiments, repères
  const batiments = FICHIERS.batiments.chemin;
  for (const id of doublons(src.batiments.batiments.map((b) => b.id)))
    dire(`${batiments}: identifiant en double « ${id} »`);
  for (const b of src.batiments.batiments) {
    noeud(b.noeud, batiments, `bâtiment « ${b.id} »`);
    const fiche = b.id.replaceAll('_', '-');
    if (b.gabarit.base === 'fiche' && !ctx.fichesBatiments.has(fiche))
      dire(
        `${batiments}: « ${b.id} »: gabarit « fiche » sans fiche donnees/lieux/${src.lieu.id}/batiments/${fiche}.json`,
      );
    for (const faute of fautesImmeuble(b.gabarit))
      dire(`${batiments}: « ${b.id} »: gabarit: ${faute}`);
    // États et fumée: une condition nommée connue, un état et un conduit que la fiche déclare.
    const habillage = ctx.habillages?.get(fiche);
    const condition = (quand: string, quoi: string): void => {
      if (src.conditions.conditions[quand] === undefined)
        dire(
          `${batiments}: « ${b.id} »: ${quoi}: condition « ${quand} » absente de dehors/conditions.json`,
        );
    };
    if ((b.etats !== undefined || b.fumee !== undefined) && b.gabarit.base !== 'fiche')
      dire(`${batiments}: « ${b.id} »: états et fumée demandent une fiche (gabarit « fiche »)`);
    if (b.lampe_de_porte !== undefined && b.gabarit.base === 'fiche')
      dire(
        `${batiments}: « ${b.id} »: lampe de porte: un bâtiment à fiche s'éclaire par elle (« eclairage », « lumieres »)`,
      );
    for (const id of doublons((b.etats ?? []).map((e) => e.etat)))
      dire(`${batiments}: « ${b.id} »: état « ${id} » cité deux fois`);
    for (const e of b.etats ?? []) {
      condition(e.quand, `état « ${e.etat} »`);
      if (habillage !== undefined && !habillage.etats.includes(e.etat))
        dire(
          `${batiments}: « ${b.id} »: état « ${e.etat} » absent de la fiche (états: ${habillage.etats.join(', ') || 'aucun'})`,
        );
    }
    if (b.fumee !== undefined) {
      if (b.fumee.quand !== undefined) condition(b.fumee.quand, 'fumée');
      const [de, a] = b.fumee.heures ?? [0, 1440];
      if (de < 0 || de > 1440 || a < 0 || a > 1440 || de === a)
        dire(`${batiments}: « ${b.id} »: fumée: plage d'heures impossible (${de} à ${a} minutes)`);
      if (habillage !== undefined && !habillage.fumee)
        dire(
          `${batiments}: « ${b.id} »: fumée, mais aucune cheminée de sa fiche n'a « fumee »: true`,
        );
    }
    if (b.porte !== null) {
      const [x, y, l, h] = b.rect;
      const [px, py] = b.porte;
      const surUnCote =
        (Math.abs(px - x) < EPSILON || Math.abs(px - x - l) < EPSILON
          ? py >= y - EPSILON && py <= y + h + EPSILON
          : false) ||
        (Math.abs(py - y) < EPSILON || Math.abs(py - y - h) < EPSILON
          ? px >= x - EPSILON && px <= x + l + EPSILON
          : false);
      if (!surUnCote)
        dire(
          `${batiments}: « ${b.id} »: la porte (${fr(px)}; ${fr(py)}) n'est pas sur un côté de l'emprise`,
        );
    }
  }
  const reperes = FICHIERS.reperes.chemin;
  for (const p of src.reperes.points_interet)
    noeud(p.noeud, reperes, `point d'intérêt « ${p.id} »`);

  // ---- histoire
  const histoire = FICHIERS.histoire.chemin;
  const cles = new Set(src.histoire.points_cles.map((p) => p.noeud));
  for (const q of src.histoire.quetes)
    for (const [n] of [...q.etapes, ...q.retour]) noeud(n, histoire, `quête ${q.id}`);
  for (const p of src.histoire.points_cles) noeud(p.noeud, histoire, 'point clé');
  for (const pair of src.histoire.paires)
    for (const n of pair)
      if (!cles.has(n)) dire(`${histoire}: paires: « ${n} » n'est pas un point clé`);
  for (const o of src.histoire.ordre_histoire) {
    for (const k of o.verrous)
      if (!verrous.has(k)) dire(`${histoire}: ordre « ${o.etape} »: verrou inconnu « ${k} »`);
    for (const z of o.zones) zone(z, histoire, `ordre « ${o.etape} »`);
  }
  for (const [z, a] of Object.entries(src.histoire.antichambres)) {
    zone(z, histoire, 'antichambre');
    for (const n of a.noeuds) noeud(n, histoire, `antichambre ${z}`);
  }

  // ---- mobilier du dehors
  const mobilier = FICHIERS.mobilier.chemin;
  for (const m of src.mobilier.meubles) {
    if (m.type !== null && !ctx.meubles.has(m.type) && m.modele === undefined)
      dire(
        `${mobilier}: « ${m.id} »: type inconnu « ${m.type} » (aucune fiche donnees/commun/meubles/${m.type}.json)`,
      );
    if (m.type === null && m.modele === undefined)
      dire(
        `${mobilier}: « ${m.id} »: sans type, il lui faut le nom du modèle à créer (« modele »)`,
      );
    if (m.x < 0 || m.x > largeur || m.y < 0 || m.y > hauteur)
      dire(
        `${mobilier}: « ${m.id} » est hors de la carte (${fr(m.x)}; ${fr(m.y)}) pour ${largeur} x ${hauteur} m`,
      );
    if (m.quand !== undefined && m.when !== undefined)
      dire(`${mobilier}: « ${m.id} »: « quand » ou « when », pas les deux`);
    if (m.quand !== undefined && src.conditions.conditions[m.quand] === undefined)
      dire(`${mobilier}: « ${m.id} »: condition « ${m.quand} » absente de dehors/conditions.json`);
    if ((m.quand !== undefined || m.when !== undefined) && m.jeu?.when !== undefined)
      dire(
        `${mobilier}: « ${m.id} »: la condition de présence s'écrit une seule fois (pas dans « jeu »)`,
      );
  }

  if (ctx.voies !== undefined)
    for (const faute of fautesVoies(src, ctx.meubles, ctx.voies)) dire(faute);
  if (ctx.voies?.hauteurs !== undefined)
    for (const faute of fautesVoiesHautes(src, ctx.voies.hauteurs)) dire(faute);

  // ---- intérieurs
  if (src.lieu.interieurs.includes('dehors'))
    dire(`${FICHIERS.lieu.chemin}: « dehors » est réservé, un intérieur ne peut pas porter ce nom`);
  for (const id of doublons(src.lieu.interieurs))
    dire(`${FICHIERS.lieu.chemin}: intérieur en double « ${id} »`);
  for (const [cle, it] of Object.entries(src.interieurs)) fautesInterieur(it, cle, src, ctx, dire);
  const places = Object.values(src.interieurs);
  for (const [i, a] of places.entries())
    for (const b of places.slice(i + 1))
      if (
        a.annexe.x < b.annexe.x + b.largeur &&
        b.annexe.x < a.annexe.x + a.largeur &&
        a.annexe.y < b.annexe.y + b.hauteur &&
        b.annexe.y < a.annexe.y + a.hauteur
      )
        dire(
          `${cheminInterieur(a.id)}: « annexe » chevauche celle de ${cheminInterieur(b.id)}: deux pièces ne partagent pas une case`,
        );

  validerSousTerre(src, dire);
  validerNomsFabriques(src, dire);
  for (const faute of fautesReserves(src)) dire(faute);

  // ---- identifiants uniques dans tout le lieu (le jeu réunit le dehors et les pièces)
  const objets = [
    ...src.mobilier.meubles.map((m) => m.id),
    ...src.nature.arbres.map((a) => a.id),
    ...src.nature.ressources
      .filter((r) => src.nature.type_ressource[r.nature] !== undefined && r.x !== undefined)
      .map((r) => idJeu(r.id)),
    ...places.flatMap((it) => it.meubles.map((m) => m.id)),
  ];
  for (const id of doublons(objets))
    dire(
      `identifiant de meuble en double dans le lieu: « ${id} » (dehors et intérieurs confondus)`,
    );
  const points = [
    // Un nœud souterrain (`dans`) et son point dans la pièce sont le même lieu.
    ...Object.entries(src.chemins.noeuds)
      .filter(([, n]) => n.dans === undefined)
      .map(([id]) => idJeu(id)),
    ...src.reperes.points_nommes.map((p) => p.id),
    ...src.nature.ressources.filter((r) => r.x !== undefined).map((r) => idJeu(r.id)),
    ...places.flatMap((it) => it.points.map((p) => p.id)),
  ];
  for (const id of doublons(points))
    dire(
      `identifiant de point en double dans le lieu: « ${id} » (nœuds, points nommés, ressources, points des pièces)`,
    );

  if (fautes.length > 0) throw new ErreurPlan(fautes);
}
