# Chargé par les scripts de construction des modèles (`source`).
#
# SORTIES="<dossier ou fichier> ..." construire_ou_arreter <chaîne> <filtre> <commande...>
#
# Lance la construction et n'en montre que les lignes du filtre. Si elle échoue ou s'interrompt, montre
# tout ce qu'elle a dit, remet chaque sortie comme avant et arrête le script: sinon le contrôle qui suit
# relirait les anciens fichiers, ou une moitié des neufs, et finirait par « 0 erreur(s) ».
# `SORTIES`: un chemin par ligne (espaces permis). `SUITE`: ce que dit l'échec (« rien n'est contrôlé »).
#
# Un contrôle qui échoue APRÈS une construction réussie laisse les fichiers neufs, exprès: il faut les
# regarder pour les corriger. Interrompue (Ctrl+C) à n'importe quel moment, mise en forme et contrôle
# compris, elle remet ceux d'avant.
#
# Une seule construction à la fois (`.construction-en-cours`). Ce verrou dit aussi où est la sauvegarde:
# tuée net (SIGKILL, coupure), la construction suivante, de n'importe quelle chaîne, remet d'abord les
# fichiers. Sauvegarde perdue (redémarrage): toutes refusent, tant que quelqu'un n'a pas regardé.

_VERROU="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/.construction-en-cours"

# Remet une sortie comme sa copie; un fichier resté pareil n'est pas récrit.
_remettre() {
  local copie="$1" sortie="$2" fichier
  if [ -e "$copie.absente" ]; then
    rm -rf -- "$sortie"
  elif [ -d "$copie" ]; then
    (cd "$copie" && find . -type f -print0) | while IFS= read -r -d '' fichier; do
      if ! cmp -s "$copie/$fichier" "$sortie/$fichier"; then
        mkdir -p "$(dirname "$sortie/$fichier")"
        cp -p "$copie/$fichier" "$sortie/$fichier"
      fi
    done
    (cd "$sortie" && find . -type f -print0) | while IFS= read -r -d '' fichier; do
      [ -e "$copie/$fichier" ] || rm -f -- "$sortie/$fichier"
    done
  elif [ -f "$copie" ]; then
    cmp -s "$copie" "$sortie" || cp -p "$copie" "$sortie"
  fi
}

# Remet toutes les sorties d'un atelier de sauvegarde ($1), nommées une par ligne ($2).
_tout_remettre() {
  local i=0 sortie
  while IFS= read -r sortie; do
    [ -n "$sortie" ] || continue
    _remettre "$1/$i" "$sortie"
    i=$((i + 1))
  done <<<"$2"
}

# À la sortie du script, quelle qu'en soit la cause: une construction inachevée ou interrompue se
# défait. Sans le témoin, la sauvegarde n'est pas finie: rien n'a été construit, et rien n'est à remettre.
_fin_de_construction() {
  local code=$?
  trap '' INT TERM HUP
  if [ -n "${_ATELIER:-}" ] && [ -e "$_ATELIER/sauvegarde-complete" ]; then
    if [ "$_ACHEVEE" = "non" ] || [ "${_INTERROMPUE:-non}" = "oui" ]; then
      _tout_remettre "$_ATELIER" "$_SORTIES"
      if [ "${_INTERROMPUE:-non}" = "oui" ]; then
        echo "CONSTRUCTION $_CHAINE: interrompue; les fichiers d'avant sont remis" >&2
      fi
    elif [ "$code" -ne 0 ]; then
      echo "CONSTRUCTION $_CHAINE: construite, puis refusée par ce qui suit; les fichiers neufs restent, pour les regarder" >&2
    fi
  fi
  # Le verrou d'abord: sans lui, la sauvegarde ne sert plus à personne.
  if [ "${_TENU:-non}" = "oui" ]; then rm -rf -- "$_VERROU"; fi
  if [ -n "${_ATELIER:-}" ]; then rm -rf -- "$_ATELIER"; fi
}

_occupe() {
  echo "CONSTRUCTION $_CHAINE: une autre construction tourne déjà ($1); si c'est faux, efface $2" >&2
  exit 1
}

# Le verrou d'une construction tuée net: un seul le reprend (`reprise`), et remet ses fichiers.
_reprendre() {
  local pid="" qui="" atelier sorties
  mkdir "$_VERROU/reprise" 2>/dev/null || _occupe "reprise en cours" "$_VERROU"
  # Relu une fois seul: un autre a pu le reprendre, et finir, entre-temps.
  read -r pid qui 2>/dev/null <"$_VERROU/pid" || true
  if [ -z "$pid" ] || kill -0 "$pid" 2>/dev/null; then
    rmdir "$_VERROU/reprise" 2>/dev/null || true
    _occupe "${qui:-chaîne inconnue}, processus ${pid:-inconnu}" "$_VERROU"
  fi
  if [ -e "$_VERROU/atelier" ]; then
    atelier="$(cat "$_VERROU/atelier")"
    sorties="$(cat "$_VERROU/sorties")"
    if [ -e "$atelier/sauvegarde-complete" ]; then
      _tout_remettre "$atelier" "$sorties"
      rm -rf -- "$atelier"
      echo "CONSTRUCTION $_CHAINE: la dernière construction ($qui) a été tuée net; ses fichiers d'avant sont remis" >&2
    elif [ -e "$_VERROU/construit" ]; then
      rmdir "$_VERROU/reprise"
      echo "CONSTRUCTION $_CHAINE: la dernière construction ($qui) a été tuée net, sa sauvegarde est perdue: ses fichiers sont peut-être à moitié écrits. Regarde git status, rends-les (git checkout), puis efface $_VERROU" >&2
      exit 1
    else
      rm -rf -- "$atelier"
    fi
  fi
}

# Une seule construction à la fois: sept chaînes écrivent dans le même dossier et le même manifeste.
_verrouiller() {
  local pid="" qui=""
  [ "${_TENU:-non}" = "non" ] || return 0
  if ! mkdir "$_VERROU" 2>/dev/null; then
    read -r pid qui 2>/dev/null <"$_VERROU/pid" || true
    if [ -z "$pid" ] || kill -0 "$pid" 2>/dev/null; then
      _occupe "${qui:-chaîne inconnue}, processus ${pid:-inconnu}" "$_VERROU"
    fi
    _reprendre
  fi
  _TENU=oui
  # Le numéro d'abord: dès qu'il est celui d'un vivant, personne d'autre ne reprend le verrou.
  echo "$$ $_CHAINE" >"$_VERROU/pid"
  rm -rf -- "$_VERROU/atelier" "$_VERROU/sorties" "$_VERROU/construit" "$_VERROU/reprise"
}

construire_ou_arreter() {
  local filtre="$2" suite="${SUITE:-}" i=0 sortie
  # Une seconde construction du même script: la première est contrôlée, sa sauvegarde ne sert plus.
  if [ -n "${_ATELIER:-}" ]; then
    rm -f -- "$_VERROU/construit"
    rm -rf -- "$_ATELIER"
  fi
  _CHAINE="$1"
  shift 2
  [ -n "$suite" ] || suite="rien n'est contrôlé"
  _SORTIES="${SORTIES:?SORTIES: ce que la construction écrit}"
  _ACHEVEE=non
  trap _fin_de_construction EXIT
  trap '_INTERROMPUE=oui; exit 130' INT TERM HUP
  _verrouiller
  _ATELIER="$(mktemp -d)"
  echo "$_SORTIES" >"$_VERROU/sorties"
  echo "$_ATELIER" >"$_VERROU/atelier"
  while IFS= read -r sortie; do
    [ -n "$sortie" ] || continue
    if [ ! -e "$sortie" ]; then
      : >"$_ATELIER/$i.absente"
    elif ! cp -Rp "$sortie" "$_ATELIER/$i" || ! diff -rq "$sortie" "$_ATELIER/$i" >/dev/null; then
      echo "CONSTRUCTION $_CHAINE: sauvegarde impossible de $sortie; rien n'a été construit ni changé" >&2
      exit 1
    fi
    i=$((i + 1))
  done <<<"$_SORTIES"
  : >"$_ATELIER/sauvegarde-complete"
  : >"$_VERROU/construit"
  if ! "$@" >"$_ATELIER/journal" 2>&1; then
    cat "$_ATELIER/journal" >&2
    echo "CONSTRUCTION $_CHAINE: échec, $suite; les fichiers d'avant sont remis" >&2
    exit 1
  fi
  _ACHEVEE=oui
  grep -E "$filtre" "$_ATELIER/journal" || true
}
