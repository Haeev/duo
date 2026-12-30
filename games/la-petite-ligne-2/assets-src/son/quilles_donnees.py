"""Écrit les entrées des quilles dans `src/audio/donnees/sons.json` et `evenements.json`.

Les règles dépendent des durées de course (une par tranche de force, `sons_quilles.TRANCHES`):
les écrire à la main inviterait à les désaccorder des fichiers. Relançable sans risque (retire
d'abord ce qu'il a écrit, repère: tout son `quilles-*` et toute règle qui en joue un), puis
formate avec prettier. Usage: duo-python assets-src/son/quilles_donnees.py
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))

import sons_quilles as q  # noqa: E402

DELAI_HORS = 0.3  # s après le premier choc
RACINE = Path(__file__).resolve().parents[2]
DONNEES = RACINE / "src" / "audio" / "donnees"


def son(nom: str, volume: float, priorite: int, pitch: float, gain: float = 0.5, voix: int = 2, intervalle: int = 0) -> dict:
    return {
        "files": [f"effets/{f}.ogg" for f, _ in q.fichiers() if f == nom or (f.startswith(nom + "-") and f[len(nom) + 1:].isdigit())],
        "category": "effects",
        "volumeDb": volume,
        "pitchVariation": pitch,
        "gainVariationDb": gain,
        "priority": priorite,
        "maxVoices": voix,
        "minIntervalMs": intervalle,
    }


def sons() -> dict[str, dict]:
    t = {
        "quilles-lache": son("quilles-lache", -9, 2, 0.04, 1.0),
        "quilles-roulement-court": son("quilles-roulement-court", -12, 3, 0.02, 0.5, 2),
        "quilles-rigole": son("quilles-rigole", -11, 2, 0.02, 0.5, 2),
        "quilles-hors": son("quilles-hors", -13, 3, 0.03, 0.8, 2),
        "quilles-saut": son("quilles-saut", -9, 2, 0.02, 0.5, 2),
        "quilles-chute-une": son("quilles-chute-une", -8, 2, 0.04, 1.0, 3),
        "quilles-chute-quelques": son("quilles-chute-quelques", -7, 2, 0.04, 1.0, 3),
        "quilles-chute-beaucoup": son("quilles-chute-beaucoup", -6, 2, 0.03, 1.0, 3),
        "quilles-touche": son("quilles-touche", -10, 3, 0.04, 1.0, 3),
        "quilles-chef": son("quilles-chef", -8, 1, 0.01, 0.5, 2),
        "quilles-butee": son("quilles-butee", -9, 2, 0.03, 0.5, 2),
        "quilles-tronc": son("quilles-tronc", -10, 2, 0.03, 0.5, 2),
        "quilles-lot": son("quilles-lot", -8, 1, 0.0, 0.0, 2),
        "quilles-record": son("quilles-record", -7, 1, 0.0, 0.0, 2),
    }
    for i in range(len(q.TRANCHES)):
        t[f"quilles-roulement-{i + 1}"] = son(f"quilles-roulement-{i + 1}", -12, 3, 0.015, 0.5, 3)
    return t


def regle(on: str, sound: str, where: dict | None = None, delay: float = 0.0, also: bool = False) -> dict:
    r: dict = {"on": on, "sound": sound}
    if where:
        r["where"] = where
    r.update({"audience": "both", "placed": False})
    if delay > 0:
        r["delay"] = round(delay, 2)
    if also:
        r["also"] = True
    return r


def regles_boule() -> list[dict]:
    """Une boule jouée (`skittles_rolled`): les cas de fin sans quille d'abord, puis, par tranche de
    force, le roulement et les chocs à l'heure exacte de la course, puis une seule chute (la
    première règle qui convient parmi big, chef, annoncée, nombre de points)."""
    on = "skittles_rolled"
    out = [
        regle(on, "quilles-saut", {"special": {"has": "jump"}}),
        regle(on, "quilles-rigole", {"special": {"has": "gutter"}}),
        regle(on, "quilles-roulement-court", {"special": {"has": "soft"}}),
    ]
    for i, (bas, haut) in enumerate(q.TRANCHES):
        force = {"gt": bas - 1, "lt": haut}
        t = round(q.impact(i), 2)
        base = {"forceMilli": force}

        def avec(**champs: dict) -> dict:
            return {**base, **champs}

        out += [
            regle(on, f"quilles-roulement-{i + 1}", base, also=True),
            regle(on, "quilles-chef", avec(special={"has": "chief"}), t, also=True),
            # Sortie dans la terre: un instant après le frôlement qui l'a dévoyée.
            regle(on, "quilles-hors", avec(special={"has": "out"}), t + DELAI_HORS, also=True),
            regle(on, "quilles-butee", avec(special={"has": "butt"}), q.butee(i), also=True),
            regle(on, "quilles-chute-beaucoup", avec(special={"has": "big"}), t),
            # Chef touché (+10 points): 10 = aucune quille tombée, 11 = une, au-delà quelques.
            regle(on, "quilles-touche", avec(special={"has": "chief"}, points={"lt": 11}), t),
            regle(on, "quilles-chute-une", avec(special={"has": "chief"}, points={"lt": 12}), t),
            regle(on, "quilles-chute-quelques", avec(special={"has": "chief"}), t),
            # Quille annoncée (+3 points): 3 = aucune tombée, 4 = une.
            regle(on, "quilles-touche", avec(special={"has": "announced"}, points={"lt": 4}), t),
            regle(on, "quilles-chute-une", avec(special={"has": "announced"}, points={"lt": 5}), t),
            regle(on, "quilles-chute-quelques", avec(points={"gt": 1}), t),
            regle(on, "quilles-chute-une", avec(points={"gt": 0}), t),
            regle(on, "quilles-touche", base, t),
        ]
    out.append(regle(on, "quilles-roulement-court"))
    return out


def regles() -> list[dict]:
    return [
        *regles_boule(),
        regle("skittles_started", "quilles-tronc", {"honor": False}, 0.3),
        regle("skittles_ended", "quilles-lot", {"prize": {"gt": 0}, "refund": False}, 0.2, also=True),
        regle("skittles_ended", "quilles-record", {"record": {"notNull": True}}, 2.0),
    ]


# Valeurs par défaut des schémas (src/audio/schemas.ts): elles ne s'écrivent pas dans les tables.
DEFAUTS_SON = {
    "category": "effects",
    "pitchVariation": 0,
    "gainVariationDb": 0.5,
    "priority": 2,
    "maxVoices": 1,
    "minIntervalMs": 0,
}
DEFAUTS_REGLE = {"audience": "both", "placed": False}


def sans_defauts(entree, defauts):
    return {k: v for k, v in entree.items() if k not in defauts or v != defauts[k]}


def main() -> int:
    chemin_sons = DONNEES / "sons.json"
    table = {k: v for k, v in json.loads(chemin_sons.read_text(encoding="utf-8")).items() if not k.startswith("quilles-")}
    table.update(sons())
    table = {k: sans_defauts(v, DEFAUTS_SON) for k, v in table.items()}
    chemin_sons.write_text(json.dumps(table, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    chemin_ev = DONNEES / "evenements.json"
    ev = json.loads(chemin_ev.read_text(encoding="utf-8"))
    ev["rules"] = [r for r in ev["rules"] if not r["sound"].startswith("quilles-")] + regles()
    ev["cues"]["quilles-lancer"] = "quilles-lache"
    ev["rules"] = [sans_defauts(r, DEFAUTS_REGLE) for r in ev["rules"]]
    chemin_ev.write_text(json.dumps(ev, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    subprocess.run(["pnpm", "exec", "prettier", "--write", str(chemin_sons), str(chemin_ev)], cwd=RACINE, check=True,
                   capture_output=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
