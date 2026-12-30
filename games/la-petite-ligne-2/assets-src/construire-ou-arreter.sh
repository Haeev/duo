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
# regarder pour les corriger. Une seule construction à la fois (`.construction-en-cours`).
# Limite: tuée net (SIGKILL, coupure), elle ne remet rien; `git status` montre ce qu'elle a laissé.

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

# À la sortie du script, quelle qu'en soit la cause: une construction inachevée se défait. Sans le
# témoin, la sauvegarde n'est pas finie: rien n'a été construit, et rien n'est à remettre.
_fin_de_construction() {
  local code=$? i=0 sortie
  trap '' INT TERM HUP
  if [ -n "${_ATELIER:-}" ] && [ -d "$_ATELIER" ]; then
    if [ -e "$_ATELIER/sauvegarde-complete" ] && [ "$_ACHEVEE" = "non" ]; then
      while IFS= read -r sortie; do
        [ -n "$sortie" ] || continue
        _remettre "$_ATELIER/$i" "$sortie"
        i=$((i + 1))
      done <<<"$_SORTIES"
    fi
    rm -rf -- "$_ATELIER"
  fi
  if [ "${_TENU:-non}" = "oui" ]; then rm -rf -- "$_VERROU"; fi
  if [ "$code" -ne 0 ] && [ "${_ACHEVEE:-non}" = "oui" ]; then
    echo "CONSTRUCTION $_CHAINE: construite, puis refusée par ce qui suit; les fichiers neufs restent, pour les regarder" >&2
  fi
}

# Une seule construction à la fois: sept chaînes écrivent dans le même dossier et le même manifeste.
_verrouiller() {
  local pid qui
  [ "${_TENU:-non}" = "non" ] || return 0
  if ! mkdir "$_VERROU" 2>/dev/null; then
    read -r pid qui 2>/dev/null <"$_VERROU/pid" || true
    if [ -z "${pid:-}" ] || kill -0 "$pid" 2>/dev/null; then
      echo "CONSTRUCTION $_CHAINE: une autre construction tourne déjà (${qui:-chaîne inconnue}, processus ${pid:-inconnu}); si c'est faux, efface $_VERROU" >&2
      exit 1
    fi
    echo "CONSTRUCTION $_CHAINE: la dernière construction (${qui:-?}) a été tuée net; regarde git status" >&2
  fi
  _TENU=oui
  echo "$$ $_CHAINE" >"$_VERROU/pid"
}

construire_ou_arreter() {
  local filtre="$2" suite="${SUITE:-}" i=0 sortie
  _CHAINE="$1"
  shift 2
  [ -n "$suite" ] || suite="rien n'est contrôlé"
  _SORTIES="${SORTIES:?SORTIES: ce que la construction écrit}"
  _ACHEVEE=non
  trap _fin_de_construction EXIT
  trap 'exit 130' INT TERM HUP
  _verrouiller
  _ATELIER="$(mktemp -d)"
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
  if ! "$@" >"$_ATELIER/journal" 2>&1; then
    cat "$_ATELIER/journal" >&2
    echo "CONSTRUCTION $_CHAINE: échec, $suite; les fichiers d'avant sont remis" >&2
    exit 1
  fi
  _ACHEVEE=oui
  grep -E "$filtre" "$_ATELIER/journal" || true
  rm -rf -- "$_ATELIER"
}
