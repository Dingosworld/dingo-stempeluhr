"""Macht aus logo-sw.png die Zeichenbefehle für den Kopf der PDF-Seiten. Gezeichnet statt als Bild, weil manche PDF-Apps das Bild nicht zeigten.
Aufruf in docs/logo: sh rendern.sh sw 360 logo-sw.png && python3 pdf-logo.py   Braucht: pip install pillow numpy potracer"""
from pathlib import Path

import numpy as np
import potrace
from PIL import Image

N, HIER = 720, Path(__file__).parent
bild = Image.open(HIER / "logo-sw.png").convert("RGBA")
grund = Image.new("RGBA", bild.size, "white")
grund.alpha_composite(bild)
hell = np.array(grund.convert("L").resize((N, N), Image.LANCZOS)) >= 128
punkt = lambda p: f"{p.x / N * 1000:.0f} {1000 - p.y / N * 1000:.0f}"
aus = []
for linie in potrace.Bitmap(hell).trace(turdsize=12, opttolerance=0.6):
    aus.append(punkt(linie.start_point) + " m")
    for s in linie.segments:
        aus.append(f"{punkt(s.c)} l {punkt(s.end_point)} l" if s.is_corner else f"{punkt(s.c1)} {punkt(s.c2)} {punkt(s.end_point)} c")
    aus.append("h")
(HIER / "../../custom_components/dingo_stempeluhr/frontend/pdf-logo.js").write_text(
    "// Logo für den Kopf der PDF-Seiten als Zeichenbefehle auf 1000 x 1000 Punkten. Erzeugt mit docs/logo/pdf-logo.py.\n"
    f'export const LOGO = "{" ".join(aus)} f*";\n', encoding="utf-8")
