# Demande à l'artiste 3D: le monument de la place de la Gare

Pour GM06, si le plan `place-de-la-gare.png` est accepté. Création du studio, style encre du jeu. Repère: mètres, façade au sud (rotation 0), origine au sol au milieu de l'emprise.

| | |
| --- | --- |
| Nom de travail | la Falotière (`station-monument`): la femme au falot, qui allume les réverbères |
| Emprise | 6 x 6 cases, plein; bassin octogonal de 5,6 m entre plats, 7,5 m en tout |
| Triangles | 1 400 au plus, comme la fontaine des Arcades |
| Forme | margelle de pierre à hauteur d'assise (0,45 m); eau immobile; au milieu, un socle de granit de 2,6 m à quatre pans, une gueule de fonte qui verse sur chacun; dessus, une figure de bronze de 2,8 m, une falotière en long manteau, qui lève une lanterne à bout de bras |
| La lanterne | elle éclaire vraiment la nuit: champ `light`, 8 à 9 m, chaude, la plus large de la ville. C'est elle que l'on voit en sortant du train |
| À voir de près | une roue de la Compagnie sur la face nord du socle, le vert-de-gris dans les plis du manteau, des pièces au fond de l'eau; aucune inscription |
| Pourquoi elle | la première rue en face est celle de la Lampisterie: la ville se présente par la lumière, pas par un général. À Aubrune, on attend sous une horloge; ici, sous une lanterne |
| Briques attendues | s'asseoir sur la margelle (deux côte à côte), se débarbouiller comme aux autres fontaines |
| Ne pas faire | cheval, soldat, copie d'une statue ou d'une fontaine réelle, texte |

**Pourquoi pas « la Veilleuse »**: Combe-Veilleuse a déjà la sienne (C1), une lanterne de pierre à trois chambres dans une niche, éteinte depuis 1993, que les joueurs rallument à l'acte 5 avec trois flammes. Rien au dossier ne dit que la Compagnie en ait fait son emblème, et la flamme d'Hautefonte qu'on y porte est la lampe verte du bureau 512 (D-37), pas une statue. La figure reste, le nom change; un écho discret suffit: une femme qui lève une lumière en ville, une lanterne qui attend en haut de la montagne.

**Poids** (relevé du 2026-12-30, octets):

| Fichier de la ville | Poids | Plafond du fichier | Marge |
| --- | --- | --- | --- |
| `ville-mobilier.glb` | 2 024 044 | celui de la ville | |
| `ville-places.glb` | 307 580 | 310 000 | 2 420 |
| `ville-tramway.glb` | 142 744 | 153 600 | 10 856 |
| `ville-chantier.glb` | 111 572 | 115 000 | 3 428 |
| total des décors de la ville | 2 585 940, 4 fichiers | 5 242 880, 6 fichiers (`tests/poids-paquet.test.ts`) | 2 656 940, 2 fichiers |

Elle tient sans relever aucun plafond, dans un fichier à elle, `ville-monument.glb`, le cinquième sur six. À l'échelle de la fontaine des Arcades, 1 400 triangles devraient peser de 60 à 120 Ko: c'est une estimation, à mesurer à l'export.

**En attendant le modèle**: la fontaine des Arcades (`fontaine-des-arcades`, livrée, 5,3 m, 918 triangles) tient exactement l'emprise. Elle ne peut pas rester: la place des Arcades a la sienne, et deux grandes places au même centre se confondraient.
