# Socle de la ville: la Gare avant et après son décalage (2026-12-28)

Vrai rendu du jeu par l'Atelier, jour 1, 12 h 15, caméra du jeu à 28 m de large (`place`: 18 m). Chaque image montre à gauche la Gare dans son ancien repère, à droite au repère de la ville (+280 m en y, `../../hautefonte/plan/decaler_gare.py`). Le lieu fait maintenant 512 x 512 m; seule la Gare y est construite.

| Image | Où (repère de la ville) | Ce qu'on y voit |
| --- | --- | --- |
| `place`, `place-28` | (121; 368) | même sol, mêmes arbres, mêmes meubles; les passants ne sont pas aux mêmes places |
| `nord`, `nord-ouest` | (150; 307), (46; 288) | quai 9, cour du siège, grilles inchangées; un bois au nord du siège |
| `nord-est` | (214; 309) | l'emprise garde ses grilles; un coin d'herbe derrière la maison des Tramways |
| `est`, `sud`, `sud-bd` | (219; 420), (121; 443), (198; 443) | **défaut**: au-delà du bord, un bois serré au milieu de la ville, et des bouts de rue arrondis en marches d'escalier |
| `ouest`, `ouest-n` | (5; 420), (5; 327) | inchangés: ce côté touche toujours le bord de la carte |
| `dessus` | la Gare entière | le bois à l'est; façades et toits tirés autrement |

## Ce qui a changé sans être voulu

- **Le bois.** Hors des zones, le sol « hors-jeu » plante une forêt (`reglages-tuiles.ts`). Avant, la carte s'arrêtait au bord de la Gare et rien ne s'y dessinait.
- **Les bouts de rue.** 58 cases de chaussée dépassent du bord est et du bord sud: l'arrondi au bout d'une arête, que l'ancien bord de carte coupait. On y marche; le hors-jeu arrête au-delà.
- **Façades, vitrines tirées au sort, toits.** Le rendu les tire selon la position absolue: la translation change le tirage, pas les commerces déclarés.
- **Les passants.** Les places d'attente au bout des couloirs, à égale distance du nœud, se classent selon l'arrondi des nombres: l'ordre change, pas les places.

`essai-zone-ville-a-venir`: essai non appliqué. Une zone de l'acte 9 autour de la Gare (sol de pavés) remplace le bois par la palissade de Belair déjà prévue dans la règle des lisières; données seules, aucun code.
