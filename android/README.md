# Dingo Stempeluhr: Android-Widget

Kleine Android-App mit einem Widget für die Dingo Stempeluhr. Die Anleitung zum Benutzen steht in der [README des Projekts](../README.md#android-widget).

## Selbst bauen

Du brauchst JDK 17 oder neuer, Gradle 8 und das Android-SDK 34.

```sh
gradle :app:assembleDebug
```

Für eine eigene signierte Version: `gradle :app:assembleRelease -Pschluessel=/pfad/datei.jks -PschluesselPasswort=...` (Alias `stempeluhr`). Eine selbst signierte App lässt sich nicht über die fertige App aus diesem Ordner installieren, die alte muss vorher weg.

## Prüfungen

Die Prüfungen stempeln wirklich. Lass sie nur gegen ein leeres Test-Home-Assistant laufen, nie gegen dein echtes.

1. Frisches Home Assistant mit der Integration auf `127.0.0.1:8123` starten.
2. `python testumgebung.py` einmal ausführen (braucht `aiohttp`). Es legt einen Benutzer und erfundene Jobs an.
3. `gradle :app:testDebugUnitTest`. Bilder vom Widget liegen danach in `app/build/bilder`.
