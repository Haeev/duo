#!/usr/bin/env python3
"""Le petit panier: qui le tend quand plusieurs soins ont été faits aussi souvent ?

Usage: python3 -I panier_ferme.py     (instantané; code 1 si la règle dépend de l'ordre du code)
La règle, telle que le moteur la tient (`src/simulation/ferme/soigner.ts`, lot C):
1. « Dans la semaine »: les sept derniers jours, aujourd'hui compris, et après le dernier panier. Un jour compte une fois.
   `rue.soin.jours` est le nombre de jours où l'on a fait au moins un soin; le panier en demande quatre.
2. Le soin le plus fait: le plus de jours dans cette même semaine.
3. À égalité: le soin dont le panier a été reçu il y a le plus longtemps (`rue.soin.panier.<soin>`), jamais reçu d'abord.
4. Encore à égalité (deux jamais reçus): un tirage par la graine de la partie, le jour et le nom du soin.
Et jamais deux paniers en sept jours: c'est le dialogue qui le tient (`days_since aubrune.ferme.panier`).
"""
import hashlib
import itertools
import sys

SOINS = ('linge', 'auge', 'orniere')


def tirage(graine, jour, soin):
    return hashlib.sha256(('%s %d %s' % (graine, jour, soin)).encode()).hexdigest()


def partie(faits, soins=SOINS, graine='duo', fin=60):
    """`faits`: jour -> soins faits. Rend (jour, soin du panier, jours comptés, à égalité ?)."""
    recu, dernier, out = {}, None, []
    for jour in range(1, fin + 1):
        semaine = [j for j in range(max(1, jour - 6), jour + 1) if dernier is None or j > dernier]
        jours = [j for j in semaine if faits(j)]
        if len(jours) < 4 or (dernier is not None and jour - dernier <= 6):
            continue
        compte = {s: sum(s in faits(j) for j in semaine) for s in soins}
        haut = max(compte.values())
        egaux = [s for s in soins if compte[s] == haut]
        choisi = min(egaux, key=lambda s: (recu.get(s, 0), tirage(graine, jour, s)))
        out.append((jour, choisi, len(jours), len(egaux) > 1))
        recu[choisi] = dernier = jour
    return out


CAS = {
    'les trois soins, tous les jours': lambda j: SOINS,
    'le linge un jour sur deux en plus': lambda j: ('auge',) + (('linge',) if j % 2 else ()),
    'un jour sur trois': lambda j: SOINS if j % 3 == 1 else (),
}

if __name__ == '__main__':
    faux = False
    for nom, faits in CAS.items():
        r = partie(faits)
        print('%-34s %s' % (nom, ', '.join('jour %d: %s' % x[:2] for x in r[:6]) or 'aucun panier'))
        # L'ordre où le code range les soins ne doit rien changer, quelle que soit la graine.
        faux |= any(partie(faits, p, str(g)) != partie(faits, SOINS, str(g)) for p in itertools.permutations(SOINS) for g in range(20))
    r = partie(CAS['les trois soins, tous les jours'])
    faux |= any(len({x[1] for x in r[k:k + 3]}) < 3 for k in range(len(r) - 2))
    print('La règle dépend de l\'ordre du code' if faux else 'Même panier quel que soit l\'ordre du code; à égalité tous les jours, les trois paniers tournent')
    sys.exit(1 if faux else 0)
