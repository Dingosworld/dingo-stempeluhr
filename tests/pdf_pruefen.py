"""Liest die erzeugten PDF-Dateien mit pypdf und prüft Seiten, Inhalt und Summen."""
import re
import micropip
await micropip.install(["pypdf", "pillow"])
from pypdf import PdfReader

aus = []
def ist(name, a, b): aus.append(f"OK   {name}" if a == b else f"FAIL {name}: ist {a!r}, soll {b!r}")
def lies(name): return [s.extract_text() for s in PdfReader(f"/{name}.pdf", strict=True).pages]

g = lies("alles")
ist("PDF: Übersicht, dann jeder Monat auf eigener Seite", [s.split("\n")[0] for s in g], ["Übersicht", "März 2026", "April 2026"])
ist("PDF: Person und Job im Kopf", all("Alex, Café & Bar" in s for s in g), True)
ist("PDF: jeder Tag vom 1. bis zum 31.", len(re.findall(r"(?:Mo|Di|Mi|Do|Fr|Sa|So) \d\d\.03\.", g[1])), 31)
ist("PDF: Teildienst, Trinkgeld und Notiz am Tag", [x in g[1] for x in ("11:00–14:00, 17:00–22:00", "12,50 €", "=1+1 <b>")], [True] * 3)
ist("PDF: Plus/Minus und Stundenkonto", [x in g[1] for x in (SOLL["saldo"], SOLL["konto"], "Stundenkonto am 31.03.2026")], [True] * 3)
ist("PDF: Summen beim Trinkgeld", ["22,50 €" in g[1], "20,25 €" in g[2], "42,75 €" in g[0]], [True] * 3)
ist("PDF: einzelner Monat ist eine Seite", [s.split("\n")[0] for s in lies("monat")], ["März 2026"])
o = lies("ohne")
ist("PDF: ohne Trinkgeld kommt es nirgends vor", [("trinkgeld" in s.lower(), "€" in s) for s in o], [(False, False)] * 3)
w = lies("woche")
ist("PDF: Woche ist eine Seite mit 7 Tagen", (len(w), len(re.findall(r"(?:Mo|Di|Mi|Do|Fr|Sa|So) \d\d\.\d\d\.", w[0]))), (1, 7))
x = lies("lang")
ist("PDF: lange Notizen laufen auf weitere Seiten, kein Tag fehlt", (len(x) > 1, "(Fortsetzung)" in x[1], len(re.findall(r"(?:Mo|Di|Mi|Do|Fr|Sa|So) \d\d\.03\.", "\n".join(x)))), (True, True, 31))
ist("PDF: Klammern, Umlaute und fremde Zeichen", all(t in x[0] for t in ("(a\\b)", "Straße", "Lukasz", "5 €")), True)
inhalt = lambda name: [s.get_contents().get_data().decode("latin1") for s in PdfReader(f"/{name}.pdf").pages]
ist("PDF: Logo auf jeder Seite, gezeichnet statt als Bild", [(len(s.images), " f* Q" in t) for s, t in zip(PdfReader("/alles.pdf").pages, inhalt("alles"))], [(0, True)] * 3)
ist("PDF: Wochenenden und Feiertage farbig", [(t.count("0.87 0.92 0.97 rg"), t.count("1 0.95 0.78 rg")) for t in inhalt("frei")], [(9, 4)])
"\n".join(aus)
