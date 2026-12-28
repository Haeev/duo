# Les Arcades, lot A1: premier essai, arrêté par le poids (2026-12-28)

Vrai rendu du jeu par l'Atelier, caméra du jeu à 28 m de large. Ce sont des images d'essai, pas une livraison: le quartier est éteint dans la source (`QUARTIERS` de `../../hautefonte/plan/dessiner_plan.py`) parce que le lot de fiches d'Hautefonte passerait à 676 234 octets pour un budget de 600 000.

Ce qui tient: les îlots, les corps et les hauteurs du plan, la rue des Tramways et son quai central, les deux voies, le Rempart au-dessus des trains, les vitrines, la nuit.

Ce qui ne va pas encore:

- `place`, `place-nuit`: la place est vide. Il lui manque sa fontaine, ses bancs, ses pigeons, ses étals, ses figures et la foule; les tables et les cagettes ne font pas un marché.
- `terre-plein`: un passage piéton est peint tout le long de la Ceinture.
- `rempart`, `merciers`: la promenade et le passage sont en terre au lieu d'être pavés.
- `dessus`: la voie 3 s'arrête net sous le Rempart; deux tuiles de voies dépassent 50 000 triangles (50 865 et 50 554).
- la falaise n'a pas de hauteur: elle attend son modèle.

Vides mesurés à 12 h 15, seuils du cahier inchangés, sans foule ni vitrines comptées: sur la place, plus grand vide de 19,2 m sans les meubles à brique et de 13,8 m avec eux (seuil 8 m); aucun cadre ne tient dans les deux cas.
