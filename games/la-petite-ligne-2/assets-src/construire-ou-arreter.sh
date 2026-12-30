# Chargé par les scripts de construction des modèles (`source`).
#
# SORTIES="<dossier ou fichier> ..." construire_ou_arreter <chaîne> <filtre> <commande...>
#
# Lance la construction et n'en montre que les lignes du filtre. Si elle échoue ou s'interrompt, montre
# tout ce qu'elle a dit, remet chaque sortie comme avant et arrête le script: sinon le contrôle qui suit
# relirait les anciens fichiers, ou une moitié des neufs, et finirait par « 0 erreur(s) ».
# `SORTIES`: un chemin par ligne (espaces permis). `SUITE`: ce que dit l'échec (« rien n'est contrôlé »).

# Remet une sortie comme sa copie; un fichier resté pareil n'est pas récrit.
_remettre() {
  local copie="$1" sortie="$2" fichier
  if [ ! -e "$copie" ]; then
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
  else
    cmp -s "$copie" "$sortie" || cp -p "$copie" "$sortie"
  fi
}

# À la sortie du script, quelle qu'en soit la cause: une construction inachevée se défait.
_fin_de_construction() {
  local i=0 sortie
  if [ -n "${_ATELIER:-}" ] && [ -d "$_ATELIER" ]; then
    if [ "${_ACHEVEE:-non}" = "non" ]; then
      while IFS= read -r sortie; do
        [ -n "$sortie" ] || continue
        _remettre "$_ATELIER/$i" "$sortie"
        i=$((i + 1))
      done <<<"$_SORTIES"
    fi
    rm -rf -- "$_ATELIER"
  fi
}

construire_ou_arreter() {
  local chaine="$1" filtre="$2" suite="${SUITE:-}" i=0 sortie
  shift 2
  [ -n "$suite" ] || suite="rien n'est contrôlé"
  _SORTIES="${SORTIES:?SORTIES: ce que la construction écrit}"
  _ATELIER="$(mktemp -d)"
  _ACHEVEE=non
  trap _fin_de_construction EXIT
  trap 'exit 130' INT TERM HUP
  while IFS= read -r sortie; do
    [ -n "$sortie" ] || continue
    if [ -e "$sortie" ]; then cp -Rp "$sortie" "$_ATELIER/$i"; fi
    i=$((i + 1))
  done <<<"$_SORTIES"
  if ! "$@" >"$_ATELIER/journal" 2>&1; then
    cat "$_ATELIER/journal" >&2
    echo "CONSTRUCTION $chaine: échec, $suite; les fichiers d'avant sont remis" >&2
    exit 1
  fi
  _ACHEVEE=oui
  grep -E "$filtre" "$_ATELIER/journal" || true
  _fin_de_construction
}
