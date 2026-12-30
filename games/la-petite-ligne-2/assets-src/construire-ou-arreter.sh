# Chargé par les `construire.sh` des chaînes de modèles (`source`).
#
# construire_ou_arreter <chaîne> <filtre> <commande...>: lance la construction et n'en montre que les
# lignes du filtre. Si elle échoue, montre tout ce qu'elle a dit et arrête le script: sinon le contrôle
# qui suit relirait les anciens fichiers et finirait par « 0 erreur(s) ».
construire_ou_arreter() {
  local chaine="$1" filtre="$2" journal
  shift 2
  journal="$(mktemp)"
  if ! "$@" >"$journal" 2>&1; then
    cat "$journal" >&2
    rm -f "$journal"
    echo "CONSTRUCTION $chaine: échec, rien n'est contrôlé" >&2
    exit 1
  fi
  grep -E "$filtre" "$journal" || true
  rm -f "$journal"
}
