"""Le contrôle des teintes de Combe-Veilleuse: rien au-dessus de L* 66 ni de 25 % de saturation
(`10-ressenti-lugubre.md`, P3). C'est cet écart avec les joueurs et les lanternes qui fait lugubre et lisible."""

from __future__ import annotations

import colorsys

CLARTE_MAX, SATURATION_MAX = 66.0, 25.0


def clarte(c) -> float:
    """L* (CIE) d'une teinte d'écran."""
    r, v, b = (x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
    y = 0.2126 * r + 0.7152 * v + 0.0722 * b
    return 116 * y ** (1 / 3) - 16 if y > 0.008856 else 903.3 * y


def fautes(table, ou="teintes") -> list[str]:
    """Les teintes `#RRGGBB` d'un nuancier (dictionnaires et listes imbriqués) au-dessus des plafonds."""
    if isinstance(table, str):
        if not table.startswith("#"):
            return []
        c = tuple(int(table[i:i + 2], 16) / 255 for i in (1, 3, 5))
        saturation, l = colorsys.rgb_to_hls(*c)[2] * 100, clarte(c)
        return [f"{ou} {table}: L* {l:.0f}, saturation {saturation:.0f} %"] if l > CLARTE_MAX or saturation > SATURATION_MAX else []
    paires = table.items() if isinstance(table, dict) else enumerate(table) if isinstance(table, list) else ()
    return [f for k, t in paires for f in fautes(t, f"{ou}/{k}")]
