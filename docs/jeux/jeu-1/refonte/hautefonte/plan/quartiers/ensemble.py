"""La planche d'ensemble mise à jour: le plan de la ville, les trois quartiers détaillés, les quatre visas, les lots."""

VISAS = [   # (nom, couleur, [(noeuds à pied) | 'A' arrêt départ, arrêt arrivée], départ, contrainte)
    ('Léonce, brasserie', '#B5452F', [['siege', 'brasserie']], '11h20', 'service de 12 h à 14 h: partir du siège à 11 h 20 suffit'),
    ('Mamadou, Bains', '#2F6E9E', [['siege', 'arret-gare'], ('Gare', 'Port'), ['arret-port', 'bains']], '8h40', 'avant midi, le temps de chercher Isma au dépôt des trams (à côté de l’arrêt « Gare »)'),
    ('Odile, Bazar', '#4F8A5B', [['siege', 'arret-gare'], ('Gare', 'Arcades'), ['arret-arcades', 'bazar']], '8h40', 'Bazar de 9 h à 18 h; pour le coup de feu de 10 h 30, partir avant 8 h 45'),
    ('Colombe, radio', '#8C3FA0', [['siege', 'arret-gare'], ('Gare', 'Hauteurs'), ['arret-hauteurs', 'radio']], '20h45', 'dernière rame utile à 22 h 00; on dort au studio, bulletin à 7 h'),
]
LOTS = [    # (nom, rectangle, couleur, ce que c'est)
    ('A1', (288, 140, 96, 116), '#B5452F', 'Arcades 1: place, arrêt, Halles, Bazar, Galtier, Merciers, Rempart ouest (12 tuiles)'),
    ('A2', (384, 140, 128, 116), '#D9822B', 'Arcades 2: Fontaine, Fil-d’Or, Abattoirs, Puces, square, Rempart est (16 tuiles)'),
    ('Q1', (275, 354, 97, 158), '#2F6E9E', 'Quais 1: passerelle, Bains, école, friterie, pont tournant, halle, Tête-de-Pont'),
    ('Q2', (372, 354, 140, 96), '#3F8FA8', 'Quais 2: rue du Port, commissariat, esplanade, écluse'),
    ('Q3', (275, 286, 237, 68), '#5C6670', 'Quais 3: imprimerie, rue des Marchandises, cour des marchandises'),
    ('Q4', (372, 450, 140, 62), '#7A9A9A', 'Quais 4: circuit des Tanneurs, chantier des portes'),
    ('H1', (286, 78, 226, 44), '#4F8A5B', 'Hauteurs 1: arrêt, Corniche, entrée du parc, simples, terrasse de l’Est'),
    ('H2', (140, 86, 146, 64), '#8A9A3A', 'Hauteurs 2: rue des Glycines, villa, jardins ouvriers'),
    ('H3', (286, 14, 226, 64), '#2E6B45', 'Hauteurs 3: montée, tour, pigeonnier, belvédère, moulin, théâtre, verger'),
    ('H4', (140, 14, 146, 72), '#6E6A5A', 'Hauteurs 4: cimetière, sentier du Rempart'),
]
# Ordre de construction recommandé (README.md, section 6)
SUITE = ['A1', 'A2', 'Q1', 'Q2', 'H1', 'H3', 'H2', 'Q3', 'Q4', 'H4']
ARRET_NOEUD = {'Gare': 'arret-gare', 'Port': 'arret-port', 'Arcades': 'arret-arcades', 'Hauteurs': 'arret-hauteurs'}
ORDRE = ['Gare', 'Port', 'Arcades', 'Hauteurs']


def modules(d):
    out = {}
    for nom in d.QUARTIERS:
        q = d.charger('e_' + nom, d.os.path.join(d.ICI, nom + '.py'))
        q.ERREURS = []
        out[nom] = q
    return out


def jambe(d, qs, et):
    """Distance et points d'un trajet à pied: graphe détaillé dans les trois quartiers, graphe du plan à la Gare."""
    for q in qs.values():
        n, _ = d.graphe(q)
        if all(k in n for k in et) and d.m.ZONE_NOEUD.get(et[0]) == q.ZONE:
            return d.trajet(q, et)
    lg, pts_ = 0.0, []
    for a, b in zip(et, et[1:]):
        dd, seq = d.m.chemin(a, b)
        lg += dd
        pts_ += [d.m.N[k] for k in seq]
    return lg, pts_


def hm(mn):
    return '%d h %02d' % divmod(int(round(mn)) % 1440, 60)


def dessiner(d, faits):
    m, K, TOP, PAN = d.m, 3.0, 50, 620
    qs = modules(d)
    W, H = int(512 * K) + PAN, int(512 * K) + TOP + 10
    et, c = m.Etiquettes(), []
    m.dessin_ville(c, K)
    for q in qs.values():
        for coul, _, f in q.TEINTES + q.VOLUMES:
            if isinstance(f, tuple) and f[0] == 'l':
                c.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%.1f" stroke-linejoin="round"/>' % (m.pts(f[2], K), coul, 2 * f[1] * K))
            elif isinstance(f, tuple) and not isinstance(f[0], tuple):
                c.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s"/>' % (f[0] * K, f[1] * K, f[2] * K, f[3] * K, coul))
            else:
                c.append('<polygon points="%s" fill="%s"/>' % (m.pts(f, K), coul))
        for _, _, larg, p in q.FOULE:
            c.append('<polyline points="%s" fill="none" stroke="#7A2E20" stroke-opacity="0.18" stroke-width="%.1f"/>' % (m.pts(p, K), larg * K))
        for _, a, b, coul in q.FERMETURES:
            c.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3"/>' % (a[0] * K, a[1] * K, b[0] * K, b[1] * K, coul))
    for i in range(0, 513, 32):
        c.append('<path d="M%g 0V%g M0 %gH%g" stroke="%s" stroke-width="0.5" opacity="0.2"/>' % (i * K, 512 * K, i * K, 512 * K, m.ENCRE))
    for _, _, pts_, _ in faits:
        for x, y, coul in pts_:
            c.append('<circle cx="%.1f" cy="%.1f" r="1.5" fill="%s"/>' % (x * K, y * K, coul))
    for nom, (x, y, w, h), coul, _ in LOTS:
        c.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="none" stroke="%s" stroke-width="3" stroke-dasharray="12 6" opacity="0.85"/>' % (
            x * K + 2, y * K + 2, w * K - 4, h * K - 4, coul))
        c.append('<rect x="%.1f" y="%.1f" width="26" height="15" fill="%s"/>' % (x * K + 4, y * K + 4, coul) + m.svg_texte(x * K + 17, y * K + 15.5, nom, 11, '#FFFDF5', 'middle', True))
        et.poser(x * K + 17, y * K + 15, nom, 14, 'middle', 'lot ' + nom)
    x, y, w, h = m.PROTO
    c.append('<rect x="%g" y="%g" width="%g" height="%g" fill="none" stroke="#3F6F8F" stroke-width="3"/>' % (x * K + 2, y * K, w * K, h * K))
    c.append(m.svg_texte(8, (y + 6) * K, 'zone construite (la Gare)', 11, '#FFFFFF', gras=True, fond='#3F6F8F'))
    for k, (_, coul, etapes, _, _) in enumerate(VISAS):
        for e in etapes:
            if isinstance(e, list):
                _, p = jambe(d, qs, e)
                dec = (k - 1.5) * 0.7
                c.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="3" stroke-linejoin="round"/>' % (m.pts([(a + dec, b + dec) for a, b in p], K), coul))
    for num, _, _, (x, y), typ in m.LIEUX:
        for q in qs.values():
            if q.PASTILLES.get(num):
                x, y = q.PASTILLES[num]
        c.append('<circle cx="%g" cy="%g" r="8.5" fill="%s" stroke="%s" stroke-width="1.4"/>' % (x * K, y * K, m.COUL_LIEU[typ], m.FOND))
        c.append(m.svg_texte(x * K, y * K + 3.4, str(num), 9.5, '#FFFFFF', 'middle', True))
    for x, y, t, ta in ((8, 508, 'LA GARE', 17), (410, 447, 'LES QUAIS', 17), (446, 134, 'LES ARCADES', 17), (322, 9, 'LES HAUTEURS', 17), (18, 158, 'la Mirande', 11), (6, 60, 'ancienne carrière: front de taille de 30 m', 11),
                        (440, 276, 'vers Aubrune', 11), (124, 204, 'dépôt des locomotives', 11), (120, 267, 'Gare Centrale', 11), (318, 256, 'le Rempart', 10), (318, 74, 'parc de la Colline', 11),
                        (300, 119.5, 'la Corniche', 10), (176, 12, 'cimetière', 11), (180, 149, 'jardins ouvriers', 11), (398, 393, 'esplanade', 11), (386, 497, 'circuit des Tanneurs', 11), (300, 445, 'Grand Canal', 11)):
        c.append(m.svg_texte(x * K, y * K, t, ta, gras=ta > 12, fond=m.FOND))
        et.poser(x * K, y * K, t, ta, 'start', t)
    o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (W, H, W, H), '<rect width="100%%" height="100%%" fill="%s"/>' % m.FOND,
         m.svg_texte(12, 30, 'Hautefonte: plan d’ensemble, quartiers détaillés (512 x 512 m, 1 case = 1 m, 3 px par mètre, nord en haut)', 18, gras=True)]
    bx = 512 * K + 260
    o.append('<path d="M%g 8 l7 15 h-14 z M%g 23 v16" fill="%s" stroke="%s" stroke-width="2"/>' % (bx - 40, bx - 40, m.ENCRE, m.ENCRE) + m.svg_texte(bx - 28, 34, 'N', 13, gras=True))
    o.append('<rect x="%g" y="14" width="%g" height="7" fill="%s"/>' % (bx, 100 * K, m.ENCRE) + m.svg_texte(bx, 36, '100 m: 1 min 07 s de marche, 32 min de jeu', 10))
    o.append('<svg x="0" y="%d" width="%g" height="%g" viewBox="0 0 %g %g">' % (TOP, 512 * K, 512 * K, 512 * K, 512 * K))
    o += c + ['<rect width="100%%" height="100%%" fill="none" stroke="%s" stroke-width="2"/></svg>' % m.ENCRE]
    px, y = 512 * K + 16, TOP + 14

    def titre(t):
        nonlocal y
        y += 8
        o.append(m.svg_texte(px, y, t, 13, gras=True))
        y += 17
    titre('Lieux numérotés (dossier 03)')
    for num, _, nom, _, typ in m.LIEUX:
        o.append('<circle cx="%g" cy="%g" r="6.5" fill="%s"/>' % (px + 7, y - 4, m.COUL_LIEU[typ]) + m.svg_texte(px + 7, y - 1, str(num), 8, '#FFFFFF', 'middle', True) + m.svg_texte(px + 18, y, nom, 10.5))
        y += 15.4
    titre('Les quatre visas, à pied depuis le siège (5) et chaque arrêt')
    for nom, coul, etapes, dep, _ in VISAS:
        lg = sum(jambe(d, qs, e)[0] for e in etapes if isinstance(e, list))
        r, j = d.temps(lg)
        o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="4"/>' % (px, y - 4, px + 24, y - 4, coul) + m.svg_texte(px + 32, y, '%s: %d m à pied, %s, %s de jeu' % (nom, round(lg), r, j), 10.5))
        y += 15.4
    titre('Lots de construction proposés (README.md, section 6)')
    for nom, _, coul, t in LOTS:
        o.append('<rect x="%g" y="%g" width="24" height="12" fill="%s"/>' % (px, y - 10, coul) + m.svg_texte(px + 12, y - 0.6, nom, 9, '#FFFDF5', 'middle', True) + m.svg_texte(px + 32, y, t, 9.4))
        y += 15.4
    titre('Signes')
    for coul, t in ((d.COUL['faire'], 'à faire'), (d.COUL['inter'], 'à toucher'), (d.COUL['voir'], 'à voir'), (d.COUL['rien'], 'structure (lampes, bornes)')):
        o.append('<circle cx="%g" cy="%g" r="3" fill="%s"/>' % (px + 7, y - 4, coul) + m.svg_texte(px + 18, y, t, 10.5))
        y += 14
    for t in ('Traits rouge et bleu: tram A et B; pointillé: tunnel. Bandes brunes: foule. Quadrillage: tuiles de 32 m.',
              'Le détail (façades, portes, objets, trajets) est sur les trois planches de quartier.'):
        o.append(m.svg_texte(px, y, t, 9.8))
        y += 14
    y += 6
    titre('Cadres de caméra sans rien à voir ni à faire, à midi')
    for nom, _, _, js in faits:
        h = js['heures']['12 h 15']
        o.append(m.svg_texte(px, y, '%s: %d sur %d; tiennent les minimums du cahier: %d %% (seuil 95)' % (qs[nom].NOM, h['cadres_vides'], h['cadres'], 100 * sum(v['centres_qui_tiennent'] for v in h['types'].values()) // sum(v['centres'] for v in h['types'].values())), 10.5))
        y += 15.4
    if y > H:
        et.conflits.append('légende trop haute')
    o.append('</svg>')
    return '\n'.join(o), et.conflits


def tableaux(d, faits):
    m, qs, t = d.m, modules(d), {}
    rows = []
    for nom, _, etapes, dep, note in VISAS:
        mn, txt, total = d.heure(dep), ['%s départ du siège' % hm(d.heure(dep))], 0.0
        for e in etapes:
            if isinstance(e, list):
                lg, _ = jambe(d, qs, e)
                total += lg
                mn += lg / m.MARCHE * m.MIN_JEU_PAR_S
                txt.append('%s %s (%d m)' % (hm(mn), {'arret-gare': 'arrêt « Gare »'}.get(e[-1], 'à la porte'), round(lg)))
            else:
                k = ORDRE.index(e[1])
                rame = -(-mn // 12) * 12 if mn <= 1320 else 1380
                mn = rame + 10 * k
                txt.append('Ceinture de %s, %s à l’arrêt « %s »' % (hm(rame), hm(mn), e[1]))
        rows.append((nom, '%d m' % round(total), *d.temps(total), '; '.join(txt), note))
    t['visas'] = d.tableau(['Visa', 'À pied', 'Marche (réel)', 'Marche (jeu)', 'Déroulé', 'Contrainte'], rows)
    rows = []
    for n, (lib, _, _) in m.ACTES.items():
        a = m.trajets_acte(n)
        rows.append((lib, '%d m' % round(a[0]), *d.temps(a[0]), len(a[1])))
    t['actes'] = d.tableau(['Acte', 'À pied', 'Marche (réel)', 'Horloge du jeu', 'Tronçons de tram'], rows)
    rows, pr = [], []
    for nom, _, _, js in faits:
        h, n = js['heures']['12 h 15'], js['heures']['22 h']
        g = max(((v['plus_grand_vide_m'], v['ou'], k) for k, v in h['types'].items()), key=lambda z: z[0])
        cr = max(v['surface_creuse_m2'] for v in h['types'].values())
        c, o = sum(v['centres'] for v in h['types'].values()), sum(v['centres_qui_tiennent'] for v in h['types'].values())
        rows.append((qs[nom].NOM, h['cadres'], h['cadres_vides'], h['cadres_vides_en_jeu'], '%s m en (%s; %s), %s' % (d.nb(g[0], 1), d.nb(g[1][0]), d.nb(g[1][1]), m.NOM_ENDROIT[g[2]]), '%d m²' % cr,
                     '%d m' % max(v['trajet_sans_rencontre_m'] for v in h['types'].values()), '%d %%' % (100 * o // c), '%d; %d' % (n['cadres_vides'], n['cadres_vides_en_jeu'])))
        p = js['poids']
        pr.append((qs[nom].NOM, p['tuiles'], p['corps'], p['poses'], d.nb(p['poses'] / p['tuiles'], 1), '%d (tuile %s)' % (p['pire_tuile_objets'][1]['objets'], p['pire_tuile_objets'][0]) if False else p['pire_tuile_objets'][1]['objets'],
                   p['pire_cadre_18'][0], p['pire_cadre_28'][0], d.nb(p['triangles_objets'] / 1000, 0) + ' k', d.nb(p['pire_tuile_triangles'][1]['triangles_objets'] / 1000, 1) + ' k'))
    t['vides'] = d.tableau(['Quartier', 'Cadres', 'Sans rien', 'Sans rien de vu en jeu', 'Plus grand vide (rayon)', 'Plus grande surface creuse', 'Trajet sans rencontre', 'Centres qui tiennent les trois minimums', 'À 22 h: sans rien; sans rien de vu'], rows)
    t['poids'] = d.tableau(['Quartier', 'Tuiles', 'Corps de bâtiment', 'Objets et figures posés', 'Par tuile', 'Pire tuile', 'Pire cadre à 18 m', 'Pire cadre à 28 m', 'Triangles des objets', 'Pire tuile (objets)'], pr)
    # Ce que chaque lot demande de neuf, dans l'ordre recommandé (un modèle ne compte qu'au premier lot qui s'en sert)
    vus, genres, rows = set(), set(d.GENRES_PRETS), []
    par_lot = {l[0]: l for l in LOTS}
    objets = {nom: d.lire_poses(q) for nom, q in qs.items()}
    lots = {nom: d.lire_lots(q)[0] for nom, q in qs.items()}
    zone = {'A': 'arcades', 'Q': 'quais', 'H': 'hauteurs'}
    for l in SUITE:
        _, r, _, txt = par_lot[l]
        nom = zone[l[0]]
        ici = [e for e in objets[nom] if m._dans_rect_l((e['x'], e['y']), r)]
        neufs = sorted({e['type'] for e in ici if e['type'] in d.NEUFS and d.NEUFS[e['type']][5]} - vus)
        vus |= set(neufs)
        g = sorted({f['metier'] for f in lots[nom] if f['metier'] and f['face'] in d.FACE_VUE and m._dans_rect_l((f['x'], f['y']), (r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2))} - genres)
        genres |= set(g)
        x0, y0, x1, y1 = r[0] // 32, r[1] // 32, -(-(r[0] + r[2]) // 32), -(-(r[1] + r[3]) // 32)
        rows.append((l, txt.split(': ', 1)[1], (x1 - x0) * (y1 - y0), len(ici), '%d: %s' % (len(neufs), ', '.join(neufs)), len(g)))
    t['lots'] = d.tableau(['Lot', 'Contenu', 'Tuiles touchées', 'Objets et figures', 'Modèles neufs (au premier lot qui s’en sert)', 'Genres de vitrine neufs (faces vues)'], rows)
    figs = {nom: sum(e['type'] in ('figure', 'figure-vendeur', 'musicien', 'pecheur', 'travail-en-cours', 'passementiere') for e in objets[nom]) for nom in qs}
    t['figures'] = 'Figures de métier et artisans: %s. Modèles neufs en tout: %d, dont %d de moins de 700 triangles. Genres de vitrine neufs sur les faces vues: %d.' % (
        ', '.join('%s %d' % (qs[k].NOM, v) for k, v in figs.items()), len(vus), sum(d.NEUFS[v][5] < 700 for v in vus), len(genres - set(d.GENRES_PRETS)))
    return t
