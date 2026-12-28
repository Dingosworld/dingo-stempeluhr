"""Konstanten für Dingo Stempeluhr."""

from __future__ import annotations

DOMAIN = "dingo_stempeluhr"
VERSION = "1.6.0"

PANEL_PFAD = "stempeluhr"
# Option: Eintrag in der Seitenleiste zeigen. Fehlt sie (ältere Einrichtung), gilt ja.
CONF_SEITENLEISTE = "seitenleiste"
PANEL_ELEMENT = "dingo-stempeluhr-panel"
# Version im Pfad: nach einem Update laden Browser und App sicher die neuen Dateien.
FRONTEND_URL = f"/{DOMAIN}/{VERSION}"
LOGO_URL = f"/{DOMAIN}/icon.png"
