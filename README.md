<img src="https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/custom_components/dingo_stempeluhr/brand/icon@2x.png" width="120" align="right" alt="Icon: ein goldener Dingo, dahinter eine Uhr">

# Dingo Stempeluhr

**Deine eigene Stempeluhr in Home Assistant: Arbeitszeit, Pausen, Überstunden, Urlaub und Trinkgeld.**

Ein Tipp beim Kommen, ein Tipp beim Gehen. Die Pause zieht die Stempeluhr selbst ab, die Überstunden rechnet sie mit. Handy und PC zeigen denselben Stand, und alle Daten bleiben bei dir zu Hause.

*[English summary below](#english)*

![Die Stempeluhr als Seite am PC, davor die Karte fürs Dashboard](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/vorschau.png)

**Inhalt:** [Was sie kann](#was-sie-kann) · [So sieht es aus](#so-sieht-es-aus) · [Installation](#installation) · [Die ersten Schritte](#die-ersten-schritte) · [Dashboard-Karten](#dashboard-karten) · [Android-Widget](#android-widget) · [Besonderheiten](#besonderheiten) · [So wird gerechnet](#so-wird-gerechnet) · [Export und Sicherung](#export-und-sicherung) · [Häufige Fragen](#häufige-fragen)

## Was sie kann

- ⏱️ **Stempeln mit einem Tipp**, auf der eigenen Seite oder direkt auf dem Dashboard. Auch mehrmals am Tag (Teildienst) und über Mitternacht
- ☕ **Pausen automatisch:** 15 Minuten ab 4 Stunden, 30 Minuten nach 6, 45 Minuten nach 9. Jede Grenze ist änderbar, auch die Pause eines einzelnen Dienstes
- 📈 **Überstunden und Minusstunden** pro Tag, Woche, Monat und Jahr, dazu ein laufendes Stundenkonto
- 📅 **Arbeitstage im Jahr:** an wie vielen Tagen du eingestempelt warst
- 🌴 **Urlaub** von bis, auch halbe Tage, mit Anspruch und Resturlaub. Dazu Krankheit
- 🎉 **Gesetzliche Feiertage** für jedes Bundesland und jedes Jahr, ganz von selbst
- 🔄 **Wechselnde freie Tage** für Gastronomie und Schichtdienst, mit Samstag und Sonntag als normalen Arbeitstagen
- 💶 **Trinkgeld und Notiz** nach dem Ausstempeln, beides freiwillig. Trinkgeld lässt sich pro Job ganz abschalten
- 👥 **Mehrere Jobs und mehrere Personen**, jeder Job mit eigenen Regeln
- 🔔 **Ausstempeln vergessen?** Nach 10 Stunden fragt die Uhr nach
- ✏️ **Alles nachträglich änderbar:** Dienste nachtragen, Zeiten korrigieren, löschen
- 🧩 **Vier Karten fürs Dashboard:** Stempeln, Übersicht, Urlaub und Backend. Damit geht alles auch ohne Seitenleiste
- 📱 **Widget für Android:** Person und Job wählen und direkt vom Startbildschirm stempeln
- 📄 **PDF und Excel**, jeder Monat einzeln aufgeschlüsselt, zum Beispiel für den Chef. Wahlweise mit oder ohne Trinkgeld, und eine Sicherungsdatei zum Wiedereinspielen

## So sieht es aus

Alle Bilder zeigen erfundene Beispieldaten.

### Die Karte fürs Dashboard

Mint heißt eingestempelt, Hellblau ausgestempelt. Das große Rund ist der Knopf. Darunter stehen die Stunden und die Über- oder Minusstunden für Woche, Monat und Jahr.

![Drei Karten: eingestempelt, ausgestempelt und die Nachfrage nach vergessenem Ausstempeln](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/karte.png)

Nach dem Ausstempeln kommen zwei kurze Fragen: erst das Trinkgeld, dann eine Notiz. Links siehst du eine Karte, die fest auf eine zweite Person eingestellt ist.

![Drei Karten: feste zweite Person, Frage nach Trinkgeld, Frage nach einer Notiz](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/fragen.png)

### Die Seite in der Seitenleiste

![Startseite: im Dienst, mit Überstunden, Resturlaub und Trinkgeld](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/seite.png)

### Übersicht für Woche, Monat und Jahr

![Monatsübersicht mit Diagramm und jedem einzelnen Tag](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/monat.png)

<details>
<summary><b>Mehr Bilder: Jahr, Urlaub, Backend, PDF und Excel</b></summary>

**Das ganze Jahr**

![Jahresübersicht mit allen Monaten](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/jahr.png)

**Urlaub**

![Urlaubsseite mit Anspruch, genommenen und geplanten Tagen](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/urlaub.png)

**Backend: Zeiten, Pausen, Urlaub, Jobs und Export**

![Backend mit allen Einstellungen](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/backend.png)

**PDF: jeder Monat auf einer Seite**

![PDF-Seite für einen Monat mit allen Tagen, darunter die Summen](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/pdf-monat.png)

**Excel: jeder Monat auf einem Blatt**

![Excel-Blatt für einen Monat, vom 1. bis zum letzten Tag, darunter die Summen](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/excel-monat.png)

**Excel: Übersicht über alle Monate**

![Excel-Blatt mit einer Zeile pro Monat und der Gesamtsumme](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/excel-uebersicht.png)

</details>

## Installation

Du brauchst Home Assistant ab Version 2025.1. Getestet ist die Stempeluhr mit 2026.12. Die Oberfläche ist auf Deutsch.

[![In deinem Home Assistant öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Dingosworld&repository=dingo-stempeluhr&category=integration)

1. Auf den Knopf oben klicken. Dein Home Assistant öffnet sich und fragt, ob du das Projekt hinzufügen möchtest.
2. „Dingo Stempeluhr“ installieren.
3. Home Assistant neu starten.
4. **Einstellungen → Geräte & Dienste → Integration hinzufügen** und „Dingo Stempeluhr“ auswählen.
5. Die Seite im Browser mit Strg+F5 neu laden. In der Companion-App die App einmal ganz schließen und neu öffnen.

Danach steht **Stempeluhr** in der Seitenleiste. Den Eintrag kannst du [ausblenden](#seitenleiste-ausblenden).

<details>
<summary>Der Knopf klappt nicht? So geht es von Hand</summary>

**Home Assistant ab 2026.11 (Marketplace):** **Einstellungen → Marketplace** öffnen und oben rechts das Hinzufügen per Link wählen (englisch „Add from link“). `https://github.com/Dingosworld/dingo-stempeluhr` eintragen und hinzufügen. Dafür muss GitHub verbunden sein, der Marketplace fragt bei Bedarf danach.

**Ältere Versionen mit [HACS](https://hacs.xyz):** In HACS oben rechts auf die drei Punkte tippen, **Benutzerdefinierte Repositories** öffnen, dieselbe Adresse eintragen und als Typ **Integration** wählen.

Danach oben bei Schritt 2 weitermachen.

**Ganz ohne Marketplace und HACS:** Den Ordner `custom_components/dingo_stempeluhr` nach `/config/custom_components/` kopieren und bei Schritt 3 weitermachen.

</details>

## Die ersten Schritte

1. **Stempeluhr** in der Seitenleiste öffnen und auf **Job anlegen** tippen.
2. Name, Stunden pro Woche oder Monat, Arbeitstage und Urlaubstage eintragen.
3. Bei **Stunden zählen ab** festlegen, ab wann gerechnet wird. Bringst du schon Über- oder Minusstunden mit, kommen sie in **Startsaldo**.
4. **Einstempeln.** Fertig.

Pausenregeln, Urlaubsanspruch und weitere Jobs findest du unter **Backend**.

## Dashboard-Karten

Es gibt vier Karten. Du findest sie beim Bearbeiten des Dashboards unter **Karte hinzufügen**, such dort nach „Stempeluhr“. Nimm nur die, die du brauchst:

| Karte | Wofür | Typ in YAML |
|---|---|---|
| **Dingo Stempeluhr** | Ein- und ausstempeln, Trinkgeld, Notiz | `custom:dingo-stempeluhr-card` |
| **Dingo Stempeluhr: Übersicht** | Woche, Monat und Jahr mit Diagramm, Excel und PDF | `custom:dingo-stempeluhr-uebersicht-card` |
| **Dingo Stempeluhr: Urlaub** | Resturlaub sehen, Urlaub, Krankheit und Feiertage eintragen | `custom:dingo-stempeluhr-urlaub-card` |
| **Dingo Stempeluhr: Backend** | Zeiten nachtragen, Pausen, Urlaubsanspruch, Jobs, Sicherung | `custom:dingo-stempeluhr-backend-card` |

![Die Karten Übersicht und Urlaub nebeneinander auf dem Dashboard](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/karten.png)

**Ganz ohne Seitenleiste:** Leg alle vier Karten aufs Dashboard, dann hast du dort alles, was auch die Seite kann. Wechselst du auf einer Karte den Job, wechseln die anderen mit. Den Knopf **Öffnen** auf der Stempelkarte kannst du dann ausblenden. Alles lässt sich dort anklicken. **Öffnen** auf der Stempelkarte führt zur ganzen Seite, **Zurück** oben links wieder zum Dashboard. Als YAML sieht es so aus:

```yaml
type: custom:dingo-stempeluhr-card
# person: Sam          nur die Jobs dieser Person zeigen
# job: Restaurant      nur diesen Job zeigen
# name: Stempeluhr     eigener Titel
# show_logo: true      Icon im Kopf zeigen
# show_open: false     Knopf „Öffnen“ ausblenden (nur bei der Stempelkarte)
```

### Seitenleiste ausblenden

Nutzt du nur die Karten, schaltest du den Eintrag ab: **Einstellungen → Geräte & Dienste → Dingo Stempeluhr → Konfigurieren** (Zahnrad), dort **In der Seitenleiste anzeigen** ausschalten. Das gilt sofort und für alle Benutzer. Der Knopf **Öffnen** auf der Stempelkarte führt weiterhin zur ganzen Seite.

## Android-Widget

Mit der kleinen App **Dingo Stempeluhr** stempelst du direkt vom Startbildschirm, ohne Home Assistant zu öffnen. Sie ist freiwillig, die Stempeluhr läuft auch ohne sie.

![Das Widget eingestempelt und ausgestempelt, dazu die Auswahl des Arbeitsplatzes](https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/widget.png)

**Das brauchst du:**

- ein Handy ab Android 8
- die eingerichtete Stempeluhr in Home Assistant (getestet mit Version 1.5.0) und mindestens einen Job
- die Adresse von Home Assistant in deinem Heimnetz, zum Beispiel `http://homeassistant.local:8123`
- für unterwegs zusätzlich deine Adresse von außen mit `https://`, zum Beispiel über Nabu Casa oder einen Cloudflare-Tunnel

**So richtest du es ein:**

1. [**dingo-stempeluhr-widget.apk** herunterladen](https://github.com/Dingosworld/dingo-stempeluhr/raw/main/android/dingo-stempeluhr-widget.apk) und auf dem Handy öffnen. Die App kommt nicht aus dem Play Store, deshalb fragt Android nach, ob du die Installation erlaubst.
2. In der App die Adresse von Home Assistant eintragen, für unterwegs auch die zweite Adresse. Dann auf **Anmelden** tippen und dich mit deinem Benutzer von Home Assistant anmelden.
3. Auf **Widget auf den Startbildschirm** tippen.
4. Auf dem Widget Person und Arbeitsplatz wählen. Der runde Knopf stempelt ein und aus.

**Gut zu wissen:**

- Nach dem Ausstempeln fragt die App nach Trinkgeld und Notiz, wie auf der Karte. Nach 10 Stunden fragt sie vor dem Ausstempeln, wann du aufgehört hast.
- Du siehst nur deine eigenen Jobs und die, die für alle Benutzer freigegeben sind.
- Du kannst mehrere Widgets ablegen, jedes merkt sich seine eigene Auswahl. Höher gezogen sieht es aus wie die Karte.
- Die Zeit im Knopf läuft seit dem Einstempeln, ohne Abzug der Pause. Gerechnet wird weiterhin in der Stempeluhr.
- Hast du woanders gestempelt, zeigt das Widget das nach etwa 15 Minuten oder später, mit dem Kreispfeil sofort. Ein veralteter Stand stempelt nicht falsch, dann kommt eine Meldung.
- Ohne `https://` verbindet sich die App nur mit Adressen im Heimnetz oder über Tailscale. Selbst ausgestellte Zertifikate gehen nicht.
- Die App spricht nur mit deinem Home Assistant. Dein Passwort speichert sie nicht, nur die Anmeldung. Die kannst du jederzeit in deinem Profil in Home Assistant unter **Sicherheit** wieder löschen.
- Neue Versionen installierst du von Hand über die alte. Der Code liegt im Ordner [android](https://github.com/Dingosworld/dingo-stempeluhr/tree/main/android).

## Besonderheiten

### Wechselnde freie Tage

In der Gastronomie oder im Schichtdienst liegt das Wochenende selten auf Samstag und Sonntag. Stell dafür beim Job unter **Freie Tage** auf **Wechselnde freie Tage** und gib nur an, wie viele Tage pro Woche du arbeitest.

<img src="https://raw.githubusercontent.com/Dingosworld/dingo-stempeluhr/main/docs/bilder/wechselnd.png" width="480" alt="Einstellung für wechselnde freie Tage mit 5 Arbeitstagen pro Woche">

Ein Beispiel mit 40 Stunden an 5 Tagen:

| Situation | Was die Stempeluhr daraus macht |
|---|---|
| Montag und Dienstag frei, Mittwoch bis Sonntag gearbeitet | ganz normale Woche, kein Minus |
| Mitten in der Woche ein freier Tag | kein Minus, solange die 5 Tage noch zu schaffen sind |
| Ein sechster Arbeitstag | zählt komplett als Überstunden |
| Am Samstag krank, obwohl Dienst gewesen wäre | 8 Stunden werden gutgeschrieben |
| Urlaub von Montag bis Sonntag | 5 Urlaubstage |
| 4 Tage gearbeitet, danach Freitag bis Sonntag Urlaub | nur 1 Urlaubstag |

Arbeit, Krankheit und Urlaub zählen zusammen also höchstens so viele Tage pro Woche, wie du eingestellt hast. Am besten gilt die Einstellung ab einem Montag. Trägst du Urlaub im Voraus ein und die Dienste derselben Woche fehlen noch, ist die Zahl der Urlaubstage vorläufig. Sie passt sich an, sobald du gestempelt hast.

### Teildienst

Mittags arbeiten, abends noch einmal: einfach wieder einstempeln. Beide Dienste zählen zum selben Tag. Ob die Pause für jeden Dienst einzeln oder für den ganzen Tag zusammen gerechnet wird, stellst du beim Job ein.

### Mehrere Jobs

Jeder Job hat eigene Stunden, Pausen, Urlaubstage und ein eigenes Stundenkonto. Gewechselt wird über ein Aufklappfeld, damit niemand aus Versehen im falschen Job stempelt. Bist du in einem anderen Job noch eingestempelt, steht das dabei.

### Job ohne Trinkgeld

Bekommst du in einem Job kein Trinkgeld, nimmst du im Backend unter „Personen und Jobs“ beim Job den Haken **Trinkgeld erfassen** heraus. Dann fragt die Uhr nicht mehr danach, und es verschwindet aus Karten, Übersichten, Excel und PDF. Andere Jobs bleiben, wie sie sind. Schon eingetragene Beträge bleiben gespeichert und sind wieder da, wenn du den Haken neu setzt.

### Mehrere Personen

- **Jeder mit eigenem Benutzer in Home Assistant:** Jeder sieht nur seine eigenen Jobs. Einen Job kannst du für alle freigeben, dann können ihn auch alle ändern.
- **Mehrere Personen unter einem Benutzer:** Trag beim neuen Job einfach einen anderen Namen bei „Person“ ein. Auf der Karte wählst du die Person aus oder stellst sie in den Karteneinstellungen fest ein. Änderst du den Namen später, musst du ihn auch in der Karte ändern.

An einem Wandtablet mit eigenem Benutzer erscheinen nur Jobs, die du für alle freigegeben hast.

### Stempeln vergessen

- **Ausstempeln vergessen:** Nach 10 Stunden fragt die Uhr nach. Du trägst die richtige Uhrzeit ein oder tippst auf „Ich arbeite noch“.
- **Einstempeln vergessen:** Jetzt einstempeln und danach im Backend den Beginn korrigieren.
- **Ganzen Dienst vergessen:** Im Backend auf **Nachtragen** tippen oder in der Übersicht den Tag öffnen.

### Neuer Vertrag

Ändern sich deine Stunden, legst du im Backend eine **Neue Regelung** mit „Gültig ab“ an. Alles davor bleibt, wie es war.

## So wird gerechnet

- Ein Dienst zählt zu dem Tag, an dem er begonnen hat.
- „Ab 4 Stunden“ gilt schon bei genau 4:00, „nach 6 Stunden“ erst ab 6:01.
- Bei festen Arbeitstagen verteilt sich das Soll gleichmäßig auf diese Tage. Nur sie kosten Urlaubstage.
- Der heutige Tag zählt in den Überstunden erst, wenn du ausgestempelt hast.
- Geplanter Urlaub zählt in der Übersicht, in Excel und PDF schon mit, auf der Stempelkarte und im Stundenkonto erst, wenn der Tag da ist.
- **Gesetzliche Feiertage** zählen von selbst, sobald du beim Job dein Bundesland gewählt hast (Backend, Job ändern). Sie werden berechnet, auch die beweglichen wie Ostern, und gelten rückwirkend ab Jobbeginn. Der Dialog zeigt vorher, wie sich dein Stundenkonto dadurch ändert. Ohne Bundesland bleibt alles wie bisher.
- **Regionale Feiertage:** Für Mariä Himmelfahrt in Bayern, Augsburg und Fronleichnam in Teilen von Sachsen und Thüringen gibt es eigene Einträge in der Liste. Beschließt ein Land einen neuen Feiertag, braucht es ein Update. Bis dahin trägst du ihn selbst ein.
- **Feiertag ohne Arbeit** zählt 0 Stunden. Dein Wochensoll bleibt gleich: Arbeitest du in der Woche weniger, gibt es Minus, arbeitest du mehr, gibt es Plus. Liegt der Feiertag in Urlaub oder Krankheit, bringt er die Stunden eines normalen Tages: Eine ganze Urlaubswoche gibt immer deine vollen Wochenstunden. Einen Urlaubstag kostet er nicht.
- **Arbeit am Feiertag** zählt zusätzlich als Plus. Das lässt sich im Job abschalten, dann zählt er wie ein normaler Arbeitstag.
- **Eigene Feiertage** trägst du unter Urlaub ein. Sie zählen wie gesetzliche und gehen vor. Feiertag und Krankheit gehen vor Urlaub, dieser Urlaubstag bleibt dir also.

Die voreingestellten Pausen sind nur ein Vorschlag. Was für dich gilt, steht in deinem Vertrag und im Gesetz. Die Stempeluhr ist für deinen eigenen Überblick gedacht und ersetzt keine Zeiterfassung des Arbeitgebers.

## Export und Sicherung

- **Excel:** in der Übersicht für den gezeigten Zeitraum, im Backend für alles. Jeder Monat steht auf einem eigenen Blatt, vom 1. bis zum letzten Tag, darunter Summen und Plus- oder Minusstunden. Bei mehreren Monaten liegt vorn eine Übersicht. Beim Speichern wählst du „Mit Trinkgeld“ oder „Ohne Trinkgeld“. Zum Herunterladen: [Beispiel mit Trinkgeld](https://github.com/Dingosworld/dingo-stempeluhr/raw/main/docs/Beispiel-Export.xlsx) und [ohne](https://github.com/Dingosworld/dingo-stempeluhr/raw/main/docs/Beispiel-Export%20ohne%20Trinkgeld.xlsx).
- **PDF:** dieselben Angaben zum Ausdrucken oder Weitergeben, jeder Monat auf einer eigenen Seite im Format A4, oben rechts das Logo in Schwarz-Weiß. Für den Chef öffnest du die Übersicht, wählst **Monat** und tippst auf **PDF**. Für ein ganzes Jahr oder alles kommt vorn eine Übersicht dazu. Notizen stehen mit drin. Zum Herunterladen: [Beispiel-PDF](https://github.com/Dingosworld/dingo-stempeluhr/raw/main/docs/Beispiel-Export.pdf). Emojis fallen im PDF weg, und Schriften wie Kyrillisch oder Arabisch gehen dort nicht.
- **Farben in Excel und PDF:** Wochenenden sind hellblau, Feiertage gelb hinterlegt. Ohne Bundesland beim Job sind es die bundesweiten Feiertage.
- **Stunden im PDF** stehen als Stunden und Minuten, zum Beispiel 7:30.
- **Stunden in Excel** sind Dezimalzahlen, damit Excel damit rechnen kann: 7,50 bedeutet 7 Stunden 30 Minuten.
- **Sicherungsdatei:** im Backend speichern und dort wieder einspielen. Gibt es einen Job schon, ersetzt ihn der Stand aus der Datei.
- **Sicherung von Home Assistant:** Deine Zeiten stecken in jeder vollständigen Sicherung. Lädt eine App diese nach Google Drive hoch, sind sie auch dort enthalten.

## Häufige Fragen

**Welche Version habe ich?** Sie steht im Backend ganz unten.

**Die Karte fehlt oder zeigt einen Fehler.** Lade die Seite mit Strg+F5 neu oder schließe die App einmal ganz.

**Wo liegen meine Daten?** In deinem Home Assistant, in der Datei `/config/.storage/dingo_stempeluhr`. Nichts davon geht ins Internet.

**Was passiert, wenn ich die Integration entferne?** Die Zeiten bleiben gespeichert. Richtest du sie wieder ein, ist alles noch da.

**Ich habe „Kein Trinkgeld“ getippt, es gab aber doch welches.** Öffne den Dienst im Backend und trag es nach.

**Kann jemand anderes meine Zeiten sehen?** Auf der Seite und der Karte nur, wenn du den Job für alle freigibst. Wer Zugriff auf die Dateien oder Sicherungen deines Home Assistant hat, kann sie dort lesen.

## Ausprobieren ohne Home Assistant

Projekt herunterladen, unter Windows `tests/server.ps1` mit PowerShell starten und im Browser öffnen:

- Demo mit Beispieldaten: http://localhost:8377/tests/demo.html
- Karten: http://localhost:8377/tests/karte.html
- Alle Karten auf einem Dashboard: http://localhost:8377/tests/demo.html?karten
- Prüfungen: http://localhost:8377/tests/test.html (Rechnen und Speichern) und http://localhost:8377/tests/oberflaeche.html (Klicks)

Dafür brauchst du Internet, weil Python hier im Browser läuft (Pyodide).

---

## English

**Dingo Stempeluhr is a personal time clock for Home Assistant.** Clock in and out with one tap, on its own sidebar page or on a dashboard card. The user interface is in German only.

- Automatic breaks with editable rules, split shifts and shifts past midnight
- Overtime per day, week, month and year, plus a running balance
- Vacation, sick days and public holidays (holidays are entered by hand)
- Rotating days off for hospitality and shift work: you only set the number of working days per week
- Optional tip and note after each shift
- Several jobs and several people, private per Home Assistant user unless shared
- A reminder after 10 hours in case you forgot to clock out, and every entry can be edited later
- Four dashboard cards (clock, overview, vacation, back end), so it also works without the sidebar (the sidebar entry can be switched off in the integration options)
- An optional Android home screen widget: pick person and job, clock in and out ([download the APK](https://github.com/Dingosworld/dingo-stempeluhr/raw/main/android/dingo-stempeluhr-widget.apk), enter your Home Assistant URL and sign in)
- German public holidays for every federal state, calculated automatically
- PDF and Excel export, broken down by month, weekends and public holidays highlighted, with or without tips (tips can be switched off per job), and a backup file you can restore

**Install:** use the button above, or add `https://github.com/Dingosworld/dingo-stempeluhr` as a custom repository (type: integration) in HACS or the Marketplace. Install it, restart Home Assistant, then add “Dingo Stempeluhr” under **Settings → Devices & services**. Reload the page once.

All data stays in your Home Assistant.

## Lizenz

[MIT](https://github.com/Dingosworld/dingo-stempeluhr/blob/main/LICENSE)
