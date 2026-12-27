"""Das Stempelbuch: alle Daten, Prüfungen und Änderungen.

Bewusst ohne Home-Assistant-Importe, damit es sich einzeln testen lässt.
Zeiten sind Unix-Sekunden (auf volle Minuten), Dauern sind Minuten, Geld ist Cent,
Tage sind Text im Format JJJJ-MM-TT.
"""

from __future__ import annotations

from copy import deepcopy
from datetime import date
import math
from typing import Any
from uuid import uuid4

ARTEN = ("urlaub", "krank", "feiertag")
ART_NAMEN = {"urlaub": "Urlaub", "krank": "Krankheit", "feiertag": "Feiertag"}
MAX_DIENST = 48 * 3600
# Bundesländer für die gesetzlichen Feiertage, berechnet in frontend/feiertage.js
LAENDER = frozenset(
    "BW BY BY-M BY-A BE BB HB HH HE MV NI NW RP SL SN SN-F ST SH TH TH-F".split()
)


class StempelFehler(ValueError):
    """Eingabe passt nicht. Der Text wird dem Benutzer angezeigt."""


def leer() -> dict[str, Any]:
    return {"profile": [], "dienste": [], "abwesenheiten": []}


# ---------- Prüfhelfer ----------


def _text(wert: Any, feld: str, laenge: int = 80, pflicht: bool = False) -> str:
    if wert is None:
        wert = ""
    if not isinstance(wert, str):
        raise StempelFehler(f"{feld}: Text erwartet.")
    wert = wert.strip()
    if pflicht and not wert:
        raise StempelFehler(f"{feld} fehlt.")
    if len(wert) > laenge:
        raise StempelFehler(f"{feld} ist zu lang (höchstens {laenge} Zeichen).")
    return wert


def _zahl(wert: Any, feld: str, von: float, bis: float) -> float:
    if (
        isinstance(wert, bool)
        or not isinstance(wert, (int, float))
        or not math.isfinite(wert)
    ):
        raise StempelFehler(f"{feld}: Zahl erwartet.")
    if not von <= wert <= bis:
        raise StempelFehler(f"{feld} liegt außerhalb des erlaubten Bereichs.")
    return wert


def _ganz(wert: Any, feld: str, von: int, bis: int) -> int:
    return round(_zahl(wert, feld, von, bis))


def _tag(wert: Any, feld: str) -> str:
    try:
        return date.fromisoformat(wert).isoformat()
    except (TypeError, ValueError):
        raise StempelFehler(f"{feld}: gültiges Datum erwartet.") from None


def _liste(wert: Any, feld: str) -> list:
    if not isinstance(wert, list):
        raise StempelFehler(f"{feld}: Liste erwartet.")
    return wert


def _objekt(wert: Any, feld: str) -> dict:
    if not isinstance(wert, dict):
        raise StempelFehler(f"{feld}: Angaben fehlen.")
    return wert


def _regelung(roh: Any) -> dict[str, Any]:
    """Arbeitszeit, Pausen und Stunden je Urlaubstag, gültig ab einem Datum."""
    roh = _objekt(roh, "Regelung")
    if roh.get("basis") not in ("woche", "monat"):
        raise StempelFehler("Bitte Stunden pro Woche oder pro Monat wählen.")
    tage = sorted({_ganz(t, "Arbeitstag", 0, 6) for t in _liste(roh.get("tage"), "Arbeitstage")})
    je_woche = roh.get("je_woche")
    if je_woche is not None:
        # Wechselnde freie Tage: nur die Anzahl zählt, die Wochentage bleiben fürs Zurückstellen.
        je_woche = _ganz(je_woche, "Arbeitstage pro Woche", 1, 7)
        tage = tage or [0, 1, 2, 3, 4]
    if not tage:
        raise StempelFehler("Bitte mindestens einen Arbeitstag wählen.")
    if roh.get("pausen_modus") not in ("dienst", "tag"):
        raise StempelFehler("Bitte wählen, wie die Pause beim Teildienst zählt.")
    pausen = {}
    for p in _liste(roh.get("pausen"), "Pausen"):
        p = _objekt(p, "Pause")
        grenze = _ganz(p.get("grenze"), "Pausengrenze", 0, 24 * 60)
        if grenze in pausen:
            raise StempelFehler("Zwei Pausenregeln haben dieselbe Stundengrenze.")
        pausen[grenze] = {
            "grenze": grenze,
            "ab": bool(p.get("ab")),
            "minuten": _ganz(p.get("minuten"), "Pausendauer", 0, 12 * 60),
        }
    urlaub = roh.get("urlaub_minuten")
    return {
        "ab": _tag(roh.get("ab"), "Gültig ab"),
        "basis": roh["basis"],
        "minuten": _ganz(roh.get("minuten"), "Stunden", 0, 744 * 60),
        "tage": tage,
        "je_woche": je_woche,
        "urlaub_minuten": None
        if urlaub is None
        else _ganz(urlaub, "Stunden je Urlaubstag", 0, 24 * 60),
        "pausen_modus": roh["pausen_modus"],
        "pausen": [pausen[g] for g in sorted(pausen)],
    }


def _urlaubsanspruch(roh: Any) -> dict[str, Any]:
    roh = _objekt(roh, "Urlaubsanspruch")
    jahre = {}
    for jahr, werte in _objekt(roh.get("jahre", {}), "Urlaubsjahre").items():
        if not (isinstance(jahr, str) and len(jahr) == 4 and jahr.isdecimal()):
            raise StempelFehler("Urlaubsjahr ist ungültig.")
        werte = _objekt(werte, "Urlaubsjahr")
        jahre[jahr] = {
            "tage": _zahl(werte.get("tage"), "Urlaubstage", 0, 366),
            "uebertrag": _zahl(werte.get("uebertrag", 0), "Resturlaub", -366, 366),
        }
    return {"tage": _zahl(roh.get("tage"), "Urlaubstage", 0, 366), "jahre": jahre}


class Buch:
    """Alle Jobs, Dienste und Abwesenheiten aller Benutzer."""

    def __init__(self, daten: dict[str, Any] | None = None) -> None:
        self.daten = {**leer(), **(daten or {})}

    # ---------- Lesen ----------

    def sicht(self, benutzer: str) -> dict[str, Any]:
        """Nur das, was dieser Home-Assistant-Benutzer sehen darf."""
        profile = [p for p in self.daten["profile"] if self._darf(p, benutzer)]
        ids = {p["id"] for p in profile}
        return deepcopy(
            {
                "profile": [
                    {
                        **{k: v for k, v in p.items() if k != "besitzer"},
                        "eigen": p["besitzer"] == benutzer,
                    }
                    for p in profile
                ],
                "dienste": [d for d in self.daten["dienste"] if d["profil"] in ids],
                "abwesenheiten": [
                    a for a in self.daten["abwesenheiten"] if a["profil"] in ids
                ],
            }
        )

    @staticmethod
    def _darf(profil: dict[str, Any], benutzer: str) -> bool:
        return profil["besitzer"] == benutzer or profil["geteilt"]

    def _profil(self, benutzer: str, profil_id: Any) -> dict[str, Any]:
        for p in self.daten["profile"]:
            if p["id"] == profil_id and self._darf(p, benutzer):
                return p
        raise StempelFehler("Diesen Job gibt es nicht (mehr).")

    def _eintrag(self, benutzer: str, art: str, eintrag_id: Any) -> dict[str, Any]:
        for e in self.daten[art]:
            if e["id"] == eintrag_id:
                self._profil(benutzer, e["profil"])
                return e
        raise StempelFehler("Diesen Eintrag gibt es nicht (mehr).")

    # ---------- Ändern ----------

    def ausfuehren(
        self, benutzer: str, aktion: str, daten: dict[str, Any], jetzt: float
    ) -> dict[str, Any]:
        """Eine Aktion aus der Oberfläche ausführen."""
        jetzt = int(jetzt) // 60 * 60
        aktionen = {
            "einstempeln": self._einstempeln,
            "ausstempeln": self._ausstempeln,
            "dienst_speichern": self._dienst_speichern,
            "dienst_loeschen": self._dienst_loeschen,
            "abwesenheit_speichern": self._abwesenheit_speichern,
            "abwesenheit_loeschen": self._abwesenheit_loeschen,
            "profil_speichern": self._profil_speichern,
            "profil_loeschen": self._profil_loeschen,
            "wiederherstellen": self._wiederherstellen,
        }
        if aktion not in aktionen:
            raise StempelFehler("Unbekannte Aktion.")
        return aktionen[aktion](benutzer, daten, jetzt)

    def _offen(self, profil_id: str) -> dict[str, Any] | None:
        return next(
            (
                d
                for d in self.daten["dienste"]
                if d["profil"] == profil_id and d["ende"] is None
            ),
            None,
        )

    def _frei(self, neu: dict[str, Any]) -> None:
        """Dienste desselben Jobs dürfen sich nicht überschneiden."""
        ende = math.inf if neu["ende"] is None else neu["ende"]
        for d in self.daten["dienste"]:
            if d["profil"] != neu["profil"] or d["id"] == neu["id"]:
                continue
            d_ende = math.inf if d["ende"] is None else d["ende"]
            gleich = neu["start"] == d["start"] and ende == d_ende
            if gleich or (neu["start"] < d_ende and d["start"] < ende):
                raise StempelFehler("Der Dienst überschneidet sich mit einem anderen Dienst.")

    def _einstempeln(self, benutzer: str, daten: dict, jetzt: int) -> dict[str, Any]:
        profil = self._profil(benutzer, daten.get("profil"))
        if self._offen(profil["id"]):
            raise StempelFehler("Du bist in diesem Job schon eingestempelt.")
        dienst = {
            "id": uuid4().hex,
            "profil": profil["id"],
            "start": jetzt,
            "ende": None,
            "pause": None,
            "trinkgeld": 0,
            "notiz": "",
        }
        self._frei(dienst)
        self.daten["dienste"].append(dienst)
        return {"id": dienst["id"]}

    def _ausstempeln(self, benutzer: str, daten: dict, jetzt: int) -> dict[str, Any]:
        profil = self._profil(benutzer, daten.get("profil"))
        dienst = self._offen(profil["id"])
        if not dienst:
            raise StempelFehler("Du bist in diesem Job nicht eingestempelt.")
        dienst["ende"] = max(jetzt, dienst["start"])
        return {"id": dienst["id"]}

    def _dienst_speichern(self, benutzer: str, daten: dict, jetzt: int) -> dict[str, Any]:
        alt = None
        if daten.get("id"):
            alt = self._eintrag(benutzer, "dienste", daten["id"])
            profil_id = alt["profil"]
        else:
            profil_id = self._profil(benutzer, daten.get("profil"))["id"]
        neu = self._dienst_pruefen(daten, profil_id, alt, jetzt)
        self._frei(neu)
        if alt:
            alt.update(neu)
        else:
            self.daten["dienste"].append(neu)
        self.daten["dienste"].sort(key=lambda d: d["start"])
        return {"id": neu["id"]}

    @staticmethod
    def _dienst_pruefen(
        daten: dict, profil_id: str, alt: dict | None, jetzt: int
    ) -> dict[str, Any]:
        start = _ganz(daten.get("start"), "Beginn", 0, 2**40) // 60 * 60
        ende = daten.get("ende")
        if ende is None:
            if not alt:
                raise StempelFehler("Ende fehlt.")
            if alt["ende"] is not None:
                raise StempelFehler("Du hast inzwischen ausgestempelt. Bitte neu öffnen.")
        else:
            ende = _ganz(ende, "Ende", 0, 2**40) // 60 * 60
            # Aus Versehen kurz gestempelt: 0 Minuten sind nur bei schon vorhandenen erlaubt.
            leer = alt is not None and alt["ende"] == alt["start"]
            if ende < start or (ende == start and not leer):
                raise StempelFehler("Das Ende muss nach dem Beginn liegen.")
            # Vergessenes Ausstempeln kann länger sein und muss bearbeitbar bleiben.
            wie_vorher = bool(alt and alt["ende"]) and alt["ende"] - alt["start"] == ende - start
            if ende - start > MAX_DIENST and not wie_vorher:
                raise StempelFehler("Ein Dienst darf höchstens 48 Stunden dauern.")
        if max(start, ende or 0) > jetzt + 60:
            raise StempelFehler("Der Dienst liegt in der Zukunft.")
        pause = daten.get("pause")
        neu = {
            "id": alt["id"] if alt else uuid4().hex,
            "profil": profil_id,
            "start": start,
            "ende": ende,
            "pause": None if pause is None else _ganz(pause, "Pause", 0, 24 * 60),
            "trinkgeld": _ganz(daten.get("trinkgeld", 0), "Trinkgeld", 0, 100_000_00),
            "notiz": _text(daten.get("notiz"), "Notiz", 300),
        }
        if ende is not None and neu["pause"] is not None and neu["pause"] * 60 > ende - start:
            raise StempelFehler("Die Pause ist länger als der Dienst.")
        return neu

    def _dienst_loeschen(self, benutzer: str, daten: dict, jetzt: int) -> dict[str, Any]:
        self.daten["dienste"].remove(self._eintrag(benutzer, "dienste", daten.get("id")))
        return {}

    def _abwesenheit_speichern(self, benutzer: str, daten: dict, jetzt: int) -> dict[str, Any]:
        alt = None
        if daten.get("id"):
            alt = self._eintrag(benutzer, "abwesenheiten", daten["id"])
            profil_id = alt["profil"]
        else:
            profil_id = self._profil(benutzer, daten.get("profil"))["id"]
        if daten.get("art") not in ARTEN:
            raise StempelFehler("Bitte Urlaub, Krank oder Feiertag wählen.")
        neu = {
            "id": alt["id"] if alt else uuid4().hex,
            "profil": profil_id,
            "art": daten["art"],
            "von": _tag(daten.get("von"), "Von"),
            "bis": _tag(daten.get("bis"), "Bis"),
            "jeder_tag": bool(daten.get("jeder_tag")),
            "halb": bool(daten.get("halb")),
            "notiz": _text(daten.get("notiz"), "Notiz", 300),
        }
        if neu["bis"] < neu["von"]:
            raise StempelFehler("Das Ende liegt vor dem Anfang.")
        if (date.fromisoformat(neu["bis"]) - date.fromisoformat(neu["von"])).days > 366:
            raise StempelFehler("Der Zeitraum ist länger als ein Jahr.")
        for a in self.daten["abwesenheiten"]:
            if (
                a["profil"] == profil_id
                and a["id"] != neu["id"]
                and a["art"] == neu["art"]
                and a["von"] <= neu["bis"]
                and neu["von"] <= a["bis"]
            ):
                raise StempelFehler(
                    f"In diesem Zeitraum ist schon {ART_NAMEN[neu['art']]} eingetragen."
                )
        if alt:
            alt.update(neu)
        else:
            self.daten["abwesenheiten"].append(neu)
        self.daten["abwesenheiten"].sort(key=lambda a: a["von"])
        return {"id": neu["id"]}

    def _abwesenheit_loeschen(self, benutzer: str, daten: dict, jetzt: int) -> dict[str, Any]:
        self.daten["abwesenheiten"].remove(
            self._eintrag(benutzer, "abwesenheiten", daten.get("id"))
        )
        return {}

    def _profil_speichern(self, benutzer: str, daten: dict, jetzt: int) -> dict[str, Any]:
        alt = self._profil(benutzer, daten["id"]) if daten.get("id") else None
        regelungen = {}
        for roh in _liste(daten.get("regelungen"), "Regelungen"):
            r = _regelung(roh)
            if r["ab"] in regelungen:
                raise StempelFehler("Zwei Regelungen gelten ab demselben Tag.")
            regelungen[r["ab"]] = r
        if not regelungen:
            raise StempelFehler("Mindestens eine Arbeitszeit-Regelung ist nötig.")
        ende = daten.get("ende") or None
        if ende:
            ende = _tag(ende, "Job endet am")
            if ende < min(regelungen):
                raise StempelFehler("Der Job endet vor seinem Beginn.")
        land = daten.get("feiertage", (alt or {}).get("feiertage")) or None
        if land is not None and (not isinstance(land, str) or land not in LAENDER):
            raise StempelFehler("Dieses Bundesland gibt es nicht.")
        neu = {
            "id": alt["id"] if alt else uuid4().hex,
            "besitzer": alt["besitzer"] if alt else benutzer,
            "name": _text(daten.get("name"), "Name des Jobs", 40, True),
            "person": _text(daten.get("person"), "Person", 40),
            "geteilt": bool(daten.get("geteilt")),
            # Fehlt die Angabe (ältere Sicherung oder Seite), bleibt es wie bisher.
            "trinkgeld": bool(daten.get("trinkgeld", (alt or {}).get("trinkgeld", True))),
            "feiertage": land,
            "feiertag_plus": bool(
                daten.get("feiertag_plus", (alt or {}).get("feiertag_plus", True))
            ),
            "start_saldo": _ganz(daten.get("start_saldo", 0), "Startsaldo", -600_000, 600_000),
            "ende": ende,
            "regelungen": [regelungen[ab] for ab in sorted(regelungen)],
            "urlaub": _urlaubsanspruch(daten.get("urlaub")),
        }
        if alt:
            if alt["besitzer"] != benutzer and neu["geteilt"] != alt["geteilt"]:
                raise StempelFehler("Nur wer den Job angelegt hat, kann die Freigabe ändern.")
            alt.update(neu)
        else:
            self.daten["profile"].append(neu)
        return {"id": neu["id"]}

    def _profil_loeschen(self, benutzer: str, daten: dict, jetzt: int) -> dict[str, Any]:
        profil = self._profil(benutzer, daten.get("id"))
        if profil["besitzer"] != benutzer:
            raise StempelFehler("Nur wer den Job angelegt hat, kann ihn löschen.")
        self.daten["profile"].remove(profil)
        for art in ("dienste", "abwesenheiten"):
            self.daten[art] = [e for e in self.daten[art] if e["profil"] != profil["id"]]
        return {}

    def _wiederherstellen(self, benutzer: str, daten: dict, jetzt: int) -> dict[str, Any]:
        """Jobs aus einer Sicherungsdatei zurückholen. Ganz oder gar nicht.

        Gibt es einen Job schon, ersetzt ihn der Stand aus der Datei. Andere Jobs bleiben.
        """
        if daten.get("art") != "dingo_stempeluhr" or daten.get("format") != 1:
            raise StempelFehler("Das ist keine Sicherung der Stempeluhr.")
        neu = Buch(deepcopy(self.daten))
        ids: dict[str, str] = {}
        for roh in _liste(daten.get("profile"), "Jobs"):
            roh = _objekt(roh, "Job")
            alt_id = _text(roh.get("id"), "Kennung", 64, True)
            if alt_id in ids:
                raise StempelFehler("Ein Job steht doppelt in der Sicherung.")
            vorhanden = next((p for p in neu.daten["profile"] if p["id"] == alt_id), None)
            if vorhanden and vorhanden["besitzer"] == benutzer:
                neu._profil_loeschen(benutzer, {"id": alt_id}, jetzt)
                vorhanden = None
            neue_id = neu._profil_speichern(benutzer, {**roh, "id": None}, jetzt)["id"]
            if not vorhanden:
                neu.daten["profile"][-1]["id"] = neue_id = alt_id
            ids[alt_id] = neue_id
        if not ids:
            raise StempelFehler("Die Sicherung enthält keine Jobs.")

        def ziel(eintrag: Any) -> str:
            profil = _objekt(eintrag, "Eintrag").get("profil")
            if not isinstance(profil, str) or profil not in ids:
                raise StempelFehler("Ein Eintrag in der Sicherung gehört zu keinem Job.")
            return ids[profil]

        dienste = []
        for roh in _liste(daten.get("dienste"), "Dienste"):
            profil_id = ziel(roh)
            # Als "vorhanden" prüfen: laufende und 0-Minuten-Dienste sind hier erlaubt.
            stand = {"id": uuid4().hex, "start": roh.get("start"), "ende": roh.get("ende")}
            dienste.append(self._dienst_pruefen(roh, profil_id, stand, jetzt))
        dienste.sort(key=lambda d: (d["profil"], d["start"], d["ende"] or math.inf))
        for a, b in zip(dienste, dienste[1:]):
            if a["profil"] == b["profil"] and (a["ende"] is None or b["start"] < a["ende"]):
                raise StempelFehler("In der Sicherung überschneiden sich zwei Dienste.")
        neu.daten["dienste"] = sorted(neu.daten["dienste"] + dienste, key=lambda d: d["start"])
        abwesenheiten = _liste(daten.get("abwesenheiten"), "Abwesenheiten")
        for roh in abwesenheiten:
            neu._abwesenheit_speichern(benutzer, {**roh, "profil": ziel(roh), "id": None}, jetzt)
        self.daten = neu.daten
        return {"jobs": len(ids), "dienste": len(dienste), "abwesenheiten": len(abwesenheiten)}
