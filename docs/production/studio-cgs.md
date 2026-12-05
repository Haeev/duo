# Claude Code Game Studios, installé à côté du studio Duo

Installé le 2026-12-05 à la demande du client, depuis `github.com/Donchitos/Claude-Code-Game-Studios` (version 1.3.0, commit abc0de7, licence MIT). Choix du client: « tout, à côté du studio ».

## Ce qui est installé

- 49 agents en anglais dans `.claude/agents/`, à côté des 15 membres du studio Duo.
- 78 compétences dans `.claude/skills/` (par exemple `/design-review`, `/playtest-report`, `/milestone-review`, `/release-checklist`, `/balance-check`, `/adopt`).
- Ce dont les compétences ont besoin pour tourner: `.claude/docs/`, `.claude/engines/`, `.claude/genres/`, `.claude/scripts/` et le seul fichier `.claude/hooks/yaml-helper.sh` (une bibliothèque de lecture de configuration, pas un hook actif).

## Ce qui n'est pas installé, et pourquoi

- Le `CLAUDE.md` du modèle et ses règles `.claude/rules/`: le manuel du studio Duo reste la seule règle. En cas de désaccord entre un agent ou une compétence du modèle et le manuel, le manuel gagne (français, tutoiement, pas de tiret long, membres qui ne committent pas, hiérarchie des modèles).
- Ses hooks et son `settings.json` (permissions, barre d'état, contrôles à chaque écriture, commit et push, vérification de mise à jour par Internet): ils auraient arrêté la boucle autonome et doublé nos contrôles.
- `project.yaml`, les dossiers `design/`, `production/`, `src/` et `studio-tests/` du modèle: ils servent à démarrer un projet neuf.

## Noms changés

Quatre noms existaient déjà et ont été préfixés, avec leurs renvois dans les fichiers importés:

| Nom d'origine | Nom installé | Raison |
|---|---|---|
| `game-designer` | `cgs-game-designer` | membre du studio Duo du même nom |
| `level-designer` | `cgs-level-designer` | idem |
| `sound-designer` | `cgs-sound-designer` | idem |
| `/code-review` | `/cgs-code-review` | compétence intégrée de Claude Code du même nom |

Les tirets longs des fichiers importés ont été remplacés par des traits d'union, pour que le contrôle typographique du dépôt reste muet.

## À savoir

- Les agents du modèle ne connaissent pas Duo: ils supposent un projet rangé à leur façon (`design/gdd/`, `production/`) et un moteur Godot, Unity, Unreal ou Web. Les spécialistes Godot, Unity et Unreal ne servent à rien ici.
- Trois agents du modèle peuvent déléguer (`creative-director`, `technical-director`, `producer`), ce que le manuel interdit aux membres: le manager ne les lance pas comme chefs d'équipe.
- Le script `.claude/scripts/vendor-three.sh` peut télécharger Three.js depuis un CDN: à ne pas utiliser, Duo embarque ses bibliothèques par npm.
- Mise à jour: reprendre le dépôt d'origine, recopier les mêmes dossiers, refaire les quatre renommages et le remplacement des tirets.
