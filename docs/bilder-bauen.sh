#!/bin/sh
# Bilder der Anleitung neu machen. Vorher tests/server.ps1 starten. Aufruf: sh docs/bilder-bauen.sh [name ...]
cd "$(dirname "$0")" || exit 1
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
T=$(mktemp -d); W="$*"
bild() { # name breite höhe maßstab adresse
  [ -n "$W" ] && case " $W " in *" $1 "*) ;; *) return ;; esac
  timeout -k 2 40 "$EDGE" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$(cygpath -w "$T/$1")" --window-size="$2,$3" --force-device-scale-factor="$4" --virtual-time-budget=30000 --screenshot="$(cygpath -wa "bilder/$1.png")" "http://localhost:8377/$5" >/dev/null 2>&1 || echo "FEHLER $1"
}
{ bild karte 1240 850 1 "tests/karte.html?nur=a,b,d"; bild seite 1200 980 1 "tests/demo.html?dienst"; bild jahr 1200 1210 1 "tests/demo.html?tab=uebersicht&sicht=jahr"; } &
{ bild fragen 1240 810 1 "tests/karte.html?nur=h,g,f"; bild monat 1200 1312 1 "tests/demo.html?tab=uebersicht&sicht=monat"; bild wechselnd 700 760 1 "tests/demo.html?dialog=wechselnd"; } &
{ bild karten 1240 1180 1 "tests/demo.html?karten=uebersicht,urlaub"; } &
{ bild backend 1200 1190 1 "tests/demo.html?tab=backend"; bild urlaub 1200 1340 1 "tests/demo.html?tab=urlaub"; bild einzelkarte 500 620 2 "tests/karte.html?nur=a"; } &
wait
# Eingangsbild, setzt sich aus zwei der Bilder zusammen
timeout -k 2 25 "$EDGE" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$(cygpath -w "$T/vorschau")" --window-size=1280,640 --force-device-scale-factor=1.5 --virtual-time-budget=4000 --screenshot="$(cygpath -wa vorschau.png)" "http://localhost:8377/docs/vorschau.html" >/dev/null 2>&1
