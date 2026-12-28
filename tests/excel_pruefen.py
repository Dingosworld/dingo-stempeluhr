"""Liest die erzeugten Excel-Dateien mit openpyxl und prüft Aufbau, Summen und Formeln."""
import re
import micropip
await micropip.install("openpyxl")
from openpyxl import load_workbook

aus = []
def ist(name, a, b): aus.append(f"OK   {name}" if a == b else f"FAIL {name}: ist {a!r}, soll {b!r}")
def zeilen(blatt): return list(blatt.iter_rows(values_only=True))
def finde(z, name): return next((x for x in z if x[0] == name), None)
def rund(x): return round(x, 6)

w = load_workbook("/alles.xlsx", data_only=True)
ist("Excel: Blätter", w.sheetnames, ["Übersicht", "März 2026", "April 2026"])
m = zeilen(w["März 2026"])
kopf = m[1]
tg, notiz, saldo = kopf.index("Trinkgeld"), kopf.index("Notiz"), kopf.index("Plus/Minus")
tage = [z for z in m[2:] if hasattr(z[0], "day")]
ist("Excel: Monat vom 1. bis zum letzten Tag", (len(tage), tage[0][0].day, tage[-1][0].day), (31, 1, 31))
ist("Excel: Trinkgeld am Tag", tage[1][tg], 12.5)
ist("Excel: Summe steht unter dem letzten Tag", (m[33][0], m[33][tg]), ("Summe", 22.5))
ist("Excel: Plus/Minus unten", [rund(finde(m, "Plus/Minus-Stunden")[3]), rund(finde(zeilen(w["April 2026"]), "Plus/Minus-Stunden")[3])], [rund(SOLL["maerz"]), rund(SOLL["april"])])
ist("Excel: Stundenkonto unten", [rund(finde(m, "Stundenkonto am 31.03.2026")[3]), rund(finde(zeilen(w["April 2026"]), "Stundenkonto heute")[3])], [rund(SOLL["konto_maerz"]), rund(SOLL["konto"])])
ist("Excel: Trinkgeld unten", finde(m, "Trinkgeld")[3], 22.5)
ist("Excel: Notiz ist Text, keine Formel", tage[1][notiz], "=1+1 <b>")
u = zeilen(w["Übersicht"])
ist("Excel: Übersicht je Monat und gesamt", [finde(u[1:], n)[7] for n in ("März 2026", "April 2026", "Gesamt")], [22.5, 20.25, 42.75])
ist("Excel: Übersicht = Monatsblatt", rund(finde(u, "März 2026")[5]), rund(m[33][saldo]))

# Formeln nachrechnen: SUM über einen Bereich oder Verweis auf eine Zelle
fehler = anzahl = 0
for datei in ("/alles.xlsx", "/ohne.xlsx", "/woche.xlsx"):
    werte, formeln = load_workbook(datei, data_only=True), load_workbook(datei)
    for blatt in formeln:
        for reihe in blatt.iter_rows():
            for c in reihe:
                if c.data_type != "f": continue
                anzahl += 1
                bereich = re.fullmatch(r"=SUM\((\w+:\w+)\)", c.value)
                v = werte[blatt.title]
                soll = sum(x[0].value or 0 for x in v[bereich[1]]) if bereich else v[c.value[1:]].value
                fehler += abs(soll - v[c.coordinate].value) > 1e-9
ist("Excel: Formeln passen zu den Werten", (fehler, anzahl > 20), (0, True))

o = load_workbook("/ohne.xlsx", data_only=True)
ist("Excel: ohne Trinkgeld kommt es nirgends vor", [b.title for b in o for z in zeilen(b) for x in z if "trinkgeld" in str(x).lower() or x in (12.5, 22.5, 42.75)], [])
ist("Excel: ohne Trinkgeld gleiche Stunden", [z[:8] for z in zeilen(o["März 2026"])[:34]], [z[:8] for z in m[:34]])
ist("Excel: einzelner Monat ist ein Blatt", load_workbook("/monat.xlsx").sheetnames, ["März 2026"])
wo = load_workbook("/woche.xlsx", data_only=True)
ist("Excel: Woche ist ein Blatt mit 7 Tagen", (wo.sheetnames, zeilen(wo.active)[9][0], zeilen(wo.active)[9][tg]), (["2026 KW 14"], "Summe", 30.25))
j = load_workbook("/jahr.xlsx").sheetnames
ist("Excel: Jahr ohne leere Monate", (j[0], j[-1], len(j)), ("Übersicht", "April 2026", 6 - int(SOLL["start"][5:7])))
f = load_workbook("/frei.xlsx").active
farbe = {z[0].value.day: {c.fill.fgColor.rgb if c.fill.fill_type else None for c in z} for z in f.iter_rows(min_row=3, max_row=33)}
ist("Excel: Feiertage gelb, Wochenenden blau, sonst keine Farbe", farbe, {t: {"FFFFF2C7" if t in (1, 14, 16, 25) else "FFDEEBF7" if t in (2, 3, 9, 10, 17, 23, 24, 30, 31) else None} for t in range(1, 32)})
ist("Excel: Formate in farbigen Zeilen bleiben", [f.cell(3, c).number_format for c in (1, 6, 8)], [m0.number_format for m0 in (f.cell(6, 1), f.cell(6, 6), f.cell(6, 8))])
"\n".join(aus)
