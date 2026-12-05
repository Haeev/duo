# Aubrune: pilote Suno (plan d'essai)

| Champ | Valeur |
|---|---|
| Statut | proposition, aucun son généré; le manager lance les générations, le sound designer intègre et mesure |
| Rédaction | sound-designer, 2026-12-05 |
| Budget | 2 525 crédits, 27 téléchargements: le pilote en consomme 11 au plus et en garde 16 pour la suite |
| Référence | `son.md` (direction), `assets/commun/son/musique/index.json`, `assets-src/son/` (chaîne MIDI, FluidSynth, `controler.py`) |

## 1. Diagnostic

- **Le plus « banque General MIDI »**: les morceaux du bourg et la valse `fete`. L'écriture est bonne (motif du quai, sol majeur, repos), mais l'accordéon, la clarinette et la guitare FluidR3 sont des échantillons figés, sombres au-dessus de 3 kHz, sans souffle ni phrasé; à 96 BPM, `bourg-matin` (le plus entendu, 8 h à 12 h 30) sonne « maquette » au mauvais sens du mot. Opus mono à 36 kbit/s n'aide pas.
- **Pauvre**: l'ambiance `jour` (oiseaux de synthèse, boucle de 32 s qui se repère en une soirée) et les applaudissements (foule et « bravo » par formants: le son le moins crédible du jeu).
- **À ne pas toucher**: le babil (procédural, une voix par habitant, joué lettre par lettre), les jingles (2 à 5,8 s, écrits sur le motif et calés sur sol: Suno ne tient ni la durée ni la note), les gestes (0,07 à 0,4 s, variantes et hauteur aléatoire, départ immédiat), les cloches et sonneries (accordées, scénarisées), le roulement de draisine et les quilles (calés sur la physique), la musique jouée (moteur en temps réel), les huit airs de la collection (leur thème est l'histoire: une génération libre les trahirait).
- **Suno n'apporte rien** aux bruitages de geste ni aux jingles; son intérêt est le grain acoustique de la musique longue et la densité d'une ambiance.

## 2. Essais, par gain attendu

**Essai 1: `bourg-matin` (remplace, 80 s, 2 versions écoutées, 4 téléchargements au plus).** Deux voies à comparer: A, consigne texte seule; B, téléversement du rendu actuel de `bourg-matin` (WAV refait par `assets-src/son/musique/generer.py`) en reprise (« cover ») avec la même consigne, pour garder le motif du quai (ré, sol, si, la, sol). B est préférée si la mélodie survit.
- Style: `Instrumental. Gentle acoustic folk tune for a sunny village morning, warm and unhurried, model railway charm. 96 BPM, 4/4, G major, simple diatonic harmony, no minor chords. Small acoustic ensemble: nylon-string guitar strumming lightly, upright bass, accordion, clarinet carrying the melody, soft felt piano, a few glockenspiel notes. Soft brushes only. Close, dry wooden room, natural dynamics, steady energy from start to end, no build-up, no intro, no ending, no fade out.`
- À exclure: `vocals, choir, humming, whistling, lyrics, electronic drums, synth, orchestra, string swell, epic, cinematic, fade out`.
- Oui si: plus vivant que l'actuel en écoute A/B à -16 LUFS, sol majeur tenu (mesure de chroma: aucune note hors gamme saillante), tempo stable à 1 BPM près, aucune voix, une section de 64 ou 80 s qui boucle. Non au moindre doute sur la tonalité ou si l'ensemble sonne « publicité ».

**Essai 2: ambiance `jour` (remplace, boucle de 90 à 120 s, 2 téléchargements).**
- Style: `No music. Realistic field recording ambience of a quiet countryside village on a late spring morning: soft breeze in tree leaves, sparse distant songbirds, an occasional nearby small bird, faint insects. Calm, even level, nothing sudden. No voices, no traffic, no engines, no bells, no dogs, no melody.`
- Oui si: aucune source musicale, aucune cloche (les cloches du jeu sont des événements), pas d'événement qui attire l'oreille (sinon on l'entend revenir à chaque boucle), bruit de fond régulier. Non si cela sonne « bande-son relaxante ».

**Essai 3: applaudissements (remplace les trois, 3 téléchargements, ou 1 si les trois sont tirés d'un même clip).**
- Style: `Sound effect, no music. A small outdoor village audience applauding after a short street performance, about eight people, close and natural, a couple of happy wordless exclamations, ends naturally after four seconds.` Variantes: `five people, polite and brief` et `eleven people, enthusiastic, quick clapping, two cheers`.
- Oui si: crédible, pas de mot intelligible, pas de musique, découpable en 2,5 à 4 s avec une fin naturelle.

**Essai 4: `fete` (remplace, valse de 80 s, 2 téléchargements), seulement si l'essai 1 est un oui.**
- Style: `Instrumental. Joyful small-town dance waltz for an evening village ball, 108 BPM, 3/4, G major, diatonic, bright but gentle. Accordion lead, clarinet in thirds, upright bass on the downbeat, nylon guitar on beats two and three, light piano, glockenspiel accents. Acoustic, dry, steady energy, no intro, no ending.` Exclure comme l'essai 1.
- Oui si: mêmes critères que l'essai 1, et même famille de timbres que lui (sinon le fondu de 6 s trahit le changement de source).

## 3. Intégration

| Essai | Boucle | Couches air et fond | Niveau, format | Poids |
|---|---|---|---|---|
| 1 `bourg-matin` | coupe sur deux premiers temps de même harmonie, 64 ou 80 s exactes, fondu de 20 à 100 ms, amorce de 1 s de chaque côté, `controler.py` (raccord sous 0,45 fois le centile 99,5) | à garder: stems Suno (mélodie contre reste) si la séparation est propre; sinon piste unique en `fond` et `air` muet, et la couche « nuit, air -6 dB » ne joue plus (à confirmer avec le moteur) | -16 LUFS intégrés, crête sous -1 dBTP, Opus mono 36 kbit/s | 2 x 360 Ko, neutre (l'actuel pèse 759 Ko) |
| 2 `jour` | circulaire de 90 à 120 s, même méthode, souffle aigu très faible si le raccord ressort après encodage | sans objet | couche -22 dB, fichier à -16 LUFS, Opus mono 40 kbit/s | 450 à 600 Ko, soit +260 à +410 Ko |
| 3 applaudissements | sans boucle | sans objet | crête -1,2 dBFS, -16 LUFS momentanés, OGG | 3 x 30 à 40 Ko, neutre |
| 4 `fete` | comme l'essai 1 | comme l'essai 1 | comme l'essai 1 | neutre (actuel 759 Ko) |

Marge: 56 - 49,54 = 6,46 Mo sur les fichiers livrés, mais la musique est à 12 Mo sur un plafond de 12 Mo: un morceau généré doit garder la même durée et le même format, jamais passer en stéréo (+40 %). Le pilote complet ajoute au plus 0,4 Mo. Chaque fichier garde sa fiche de génération (outil, consigne, identifiants, date) et sa source WAV hors dépôt; la découpe et le mastering passent par un script versionné dans `assets-src/son/suno/`.

## 4. Risques et recommandation

- **Cohérence**: deux générations ne partagent ni salle, ni instruments, ni mixage. Un morceau Suno au milieu de neuf morceaux FluidSynth s'entendra à chaque fondu horaire; un oui à l'essai 1 engage toute la famille du bourg (6 morceaux, 6 à 12 téléchargements), avec la même consigne de base et, si possible, la reprise des rendus actuels.
- **Tonalité et tempo**: Suno ne garantit ni sol majeur ni la durée; tout ce qui sort de la gamme est refusé (les fondus et jingles reposent sur les sept notes communes).
- **Voix parasites**: case « instrumental » plus liste d'exclusion; contrôle à l'écoute et au spectrogramme (bande 300 Hz à 3 kHz).
- **Taille**: plafond musique atteint, voir section 3.
- **Droits**: l'offre Pro autorise l'usage commercial des créations faites pendant l'abonnement; relire les conditions en vigueur le jour de la génération (dépôt public, fichiers visibles), noter Suno dans `CREDITS.md` et dans chaque fiche; ne téléverser que nos propres rendus.
- **Téléchargements**: 27 seulement; écouter en ligne, ne télécharger que les candidats.

**Recommandation**: lancer les essais 1 (voie B d'abord) et 3, puis 2; ne passer à l'essai 4 et à la famille du bourg qu'après un oui du client à l'oreille sur l'essai 1.

## 5. Résultats du premier tour (manager, 2026-12-05, 13 h 10)

Crédits: 2 525 avant, 2 501 après (24 dépensés). Téléchargements: 27, aucun dépensé (chacun demande l'accord du client). Écoute par l'analyse de Suno, pas encore par une oreille du studio ni mesurée par nos scripts.

| Essai | Prise (identifiant Suno) | Constat | Avis |
|---|---|---|---|
| 1, voie A | `91ee54e0-4fff-4165-9b72-bddd954563aa` | 80 s, sol majeur, 93 BPM au lieu de 96, corde pincée et flûte au lieu de l'accordéon et de la clarinette, pas de voix; mélodie nouvelle, sans le motif du quai | écartée |
| 1, voie A | `ef77c0d7-17b3-40a3-af76-720e4edf4914` | sifflement humain dans le mixage | refusée |
| 1, voie B | `74464f1a-45b8-4ab8-82e7-dd4408357cd5` | voix « ooh » sans paroles, fondu final | refusée |
| 1, voie B | `cb08a779-39f7-4f1f-ae11-46cd879111e4` | reprise de notre rendu: sol majeur, 96 BPM stable, guitare nylon, contrebasse, accordéon, pas de voix; garde le motif 82 s puis le développe; intro de 12 s, fin à partir de 2 min (134 s en tout); pas de clarinette | candidate, à télécharger |
| 3 | `a773b84f-dca3-4fe0-9ac4-19892592661e` | 4,8 s, huit personnes environ, fin naturelle, une voix faible au fond sans mot intelligible | candidate, à télécharger |
| 3 | `ec716eab-554e-4ca8-9996-0370f29799e3` | 3,6 s, coupée en plein applaudissement | écartée |
| 2 | `7ee89a15-eada-4913-aa88-653c74d21ea3`, `1a4b7a5f-0b85-4deb-a172-1688655018d1` | 17 s seulement: l'outil « sons » ne fait pas de boucle de 90 s; analyse automatique en échec | à refaire en génération longue |

Enseignements: la reprise de nos propres rendus (voie B) tient la tonalité, le tempo et le motif, la consigne seule (voie A) non; une prise sur deux a une voix parasite malgré l'exclusion; la reprise rallonge le morceau (134 s pour 82 s), il faudra couper une section de 64 ou 80 s entre 12 s et 2 min.
