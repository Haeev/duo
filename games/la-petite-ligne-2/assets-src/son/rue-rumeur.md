# `rue-rumeur`: la rumeur d'Hautefonte

| Champ | Valeur |
|---|---|
| Fichier | `assets/commun/son/effets/rue-rumeur.ogg`, boucle de 32 s, mono, 48 kHz, Vorbis qualité 1, 183 461 octets |
| Fabrication | synthèse du studio, `assets-src/son/sons_ville.py`, graine 512; aucun outil payant, aucun enregistrement |
| Refaire | `duo-python assets-src/son/sons_ville.py` (`--sans-rendu`: mesurer seulement) |
| Demande | la maître, 30 décembre 2026: un fond de grande ville à la place des oiseaux et des grillons d'Aubrune |
| En jeu | `ambiances.json`: `ville-jour` à -22 dB, `ville-nuit` à -28 dB; chargé avec la ville (`sons.json`, `system: rue`) |

## Ce qu'on y a mis

Un grondement entre 150 et 1 400 Hz qui respire; deux trams très loin (à 3 s et 21 s); une charrette qui s'éloigne (12 s); trois fois quelques coups de marteau d'atelier. Aucune voix: la foule viendra à part. Un creux de 4 dB à 2 kHz laisse la place aux deux joueurs qui se parlent. (Instants avant la rotation de 5,6 s du raccord.)

## Mesuré sur le fichier livré

- Sonie intégrée -16,2 LUFS, crête vraie -2,2 dBTP; niveau sur 0,4 s: de -18,2 à -13,7 dB, donc rien qui surgisse.
- Énergie: 16 % sous 150 Hz, 57 % sous 300 Hz, 0,5 % au-dessus de 1,5 kHz.
- Raccord: saut 0,29 fois le centile 99,9 (seuil du studio 1,5); courbure 0,49 fois le centile 99,5, contre 0,74 à 1,34 pour les trois ambiances déjà livrées. Niveau de part et d'autre: -16,2 et -15,9 dB.

## Pas vérifié

Personne ne l'a écouté. À entendre chez le client: `docs/jeux/jeu-1/refonte/son.md`, point 20.
