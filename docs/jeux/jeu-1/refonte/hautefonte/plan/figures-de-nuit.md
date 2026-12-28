# Figures de nuit de la Gare (pour le lot Foule)

`foule.json` ne connaît que des couloirs et des terrasses: le plan ne peut pas encore y poser quelqu'un qui reste sur place. Ce tableau dit qui garde chaque feu (`FEUX_DE_NUIT` de `dessiner_plan.py`). Chaque feu brûle exactement aux heures de sa figure (`dehors/conditions.json`): aucun ne reste seul une fois les figures posées. D'ici là, les feux brûlent sans gardien. Repère du lieu, en mètres.

| Identifiant | Qui | Place | Tourné vers | Heures | Geste | Pourquoi |
| --- | --- | --- | --- | --- | --- | --- |
| `nuit-porteur-1`, `nuit-porteur-2` | deux porteurs | debout, (130,7; 332,5), (129,5; 331,3) | feu (129,5; 332,5) | 20 h à 23 h 30 | se chauffe les mains | ils attendent les derniers voyageurs; la dernière banlieue arrive vers 23 h |
| `nuit-veilleur-marche` | veilleur du marché | debout, (198,3; 383,5) | feu (199,5; 383,5) | 20 h à 5 h | mains au feu | il garde les étals bâchés |
| `nuit-cocher-1`, `nuit-cocher-2` | deux cochers | debout, (199,5; 339,7), (198,3; 338,5) | feu (199,5; 338,5) | 21 h à 3 h | parle, se chauffe | leurs voitures sont à côté; après 23 h il n'y a plus de tram |
| `nuit-gardien-chantier` | gardien de Belair | debout, (198,3; 434) | feu (199,5; 434) | 20 h à 5 h | se chauffe les mains | Belair craint pour ses planches |
| `nuit-veilleur-siege` | veilleur du siège | debout, (37,7; 321,5) | la porte du siège (40; 320), feu à côté | 20 h à 5 h | debout, sa lanterne à la main | dix étages de dossiers, un seul homme; du feu il ne voit pas le quai 9 bis, caché par le siège |
| `nuit-rempailleur` | rempailleur | debout, (51,3; 401,5) | feu (52,5; 401,5) | 20 h à 22 h 30 | jette ses chutes au feu | il finit sa journée; ses deux chaises sont à vendre, il ne s'y assoit pas |
| `nuit-voisin-1`, `nuit-voisin-2` | deux voisins de la cour | assis, chaises `ville-chaise-cour-loge-n2` (69,5; 391,5) et `ville-chaise-cour-loge-s2` (69,5; 393,5) | l'un vers l'autre, la table entre eux, le feu à côté | 20 h à 23 h | parle | la soirée de la cour |
| `nuit-balayeur` | balayeur | debout, (99,7; 425,5) | feu (98,5; 425,5) | 23 h à 5 h | appuyé sur son balai | sa pause, sur le trottoir, à côté du passage |
| `nuit-cheminot` | cheminot de la Cité | debout, (126,3; 439,7) | feu (127,5; 439,7) | 21 h à 5 h | se chauffe les mains | il rentre de service, le dortoir est à deux pas; un autre le relaie |
| `nuit-chef-manoeuvre` | chef de manœuvre | debout, (163,2; 304) | feu (162; 304) | 21 h à 5 h | sa lanterne aux pieds | les wagons se trient la nuit |
| `nuit-tourtes` | marchande de tourtes | debout, (127,5; 410,6), au sud de sa table | la rue (ouest) | 20 h à 23 h | sert | l'étal du parvis, déplacé le soir; sa table se regarde seulement tant qu'elle n'est pas là |

Un laitier (3 h à 6 h, rue du Buffet) attend son modèle de charrette à bidons: avec la charrette du livreur, au même endroit, on ne voyait pas de différence.

## Le dortoir

Nanou en parle dans deux réponses sur trois de son accueil: qui répond « Plus tard, les nouvelles » ne l'entend pas. C'est accepté: les deux avis (sortie de la gare, porte du 14) et la carte du carnet suffisent.

## Le milieu des carrefours, la nuit (proposition, rien n'est posé)

Les angles sont éclairés, les milieux non: 147 m² de creux au carrefour de la Lampisterie et de la rue du Terminus, 249 m² sur le boulevard (22 h, mesure du 28 décembre).

| Où | Quoi | Pourquoi là | Ce qu'il faut |
| --- | --- | --- | --- |
| carrefour Lampisterie et Terminus, vers (121; 420) | refuge rond de 3 m, candélabre à trois lanternes au centre, quatre bornes | les voitures tournent autour, les piétons s'y arrêtent à mi-traversée | sols (refuge), couloirs de foule à contourner: le nœud `lamp-terminus` est au centre exact |
| contre-allée du Buffet, vers (179; 405) | kiosque de cocher: cabane verte à une lampe, volet ouvert sur la soupe | la station de fiacres est à côté; de nuit c'est le seul endroit chaud ouvert | un modèle de bâtiment 2 x 3 m, une figure |
| terre-plein du boulevard, vers (199,5; 420) | vespasienne de fonte à deux places, lanterne au toit | entre le marché et le chantier, là où l'on travaille la nuit; assez loin des façades | un modèle 2 x 2 m |
| place, vers (123,5; 383,5) | fontaine de ville et candélabre à lanternes, au débouché de la Lampisterie | l'eau s'entend quand la place se tait | modèles livrés; à écarter du flot x 119 à 123 |
