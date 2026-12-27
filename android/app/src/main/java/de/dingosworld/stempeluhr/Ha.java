package de.dingosworld.stempeluhr;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import okhttp3.FormBody;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;

/** Verbindung zu Home Assistant. Alles hier blockiert, also nie im Hauptthread aufrufen. */
final class Ha {
    static final String DOMAIN = "dingo_stempeluhr";

    /** Ein Fehler, dessen Text der Benutzer sehen soll. */
    static final class Fehler extends Exception {
        Fehler(String text) { super(text); }
    }

    /** Diese Adresse ist nicht erreichbar, die nächste darf versucht werden. */
    private static final class NichtErreichbar extends Exception { }

    /** Antwort auf eine Aktion: ihr Ergebnis und der Stand danach. */
    static final class Antwort {
        JSONObject ergebnis = new JSONObject();
        JSONObject daten;
    }

    private static final OkHttpClient NETZ = new OkHttpClient.Builder()
            .connectTimeout(4, TimeUnit.SECONDS).readTimeout(10, TimeUnit.SECONDS)
            .followRedirects(false).build();

    private final Speicher speicher;

    Ha(Speicher speicher) { this.speicher = speicher; }

    // ------------------------------------------------------------ Adressen

    /** "homeassistant.local:8123/" wird zu "http://homeassistant.local:8123". */
    static String saubere(String eingabe) throws Fehler {
        String s = eingabe.trim();
        if (s.isEmpty()) return "";
        if (!s.contains("://")) s = (privat(s.split("[:/]")[0]) ? "http://" : "https://") + s;
        try {
            URI u = new URI(s);
            String schema = u.getScheme().toLowerCase(Locale.ROOT);
            if (u.getHost() == null || !(schema.equals("http") || schema.equals("https"))) throw new Fehler("Diese Adresse stimmt nicht: " + eingabe);
            if (schema.equals("http") && !privat(u.getHost())) throw new Fehler("Außerhalb deines Heimnetzes geht es nur verschlüsselt, also mit https://.");
            return schema + "://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "");
        } catch (java.net.URISyntaxException e) {
            throw new Fehler("Diese Adresse stimmt nicht: " + eingabe);
        }
    }

    static boolean privat(String host) {
        String h = host.toLowerCase(Locale.ROOT);
        return h.equals("localhost") || h.matches(".*\\.(local|lan|home|internal|home\\.arpa|fritz\\.box|ts\\.net)") || !h.contains(".")
                || h.matches("(10|127)(\\.\\d{1,3}){3}") || h.matches("192\\.168(\\.\\d{1,3}){2}")
                || h.matches("100\\.(6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])(\\.\\d{1,3}){2}") // Tailscale
                || h.matches("172\\.(1[6-9]|2\\d|3[01])(\\.\\d{1,3}){2}");
    }

    /** Verschlüsselte Adressen zuerst, dann das Heimnetz. */
    private List<String> adressen() {
        List<String> liste = new ArrayList<>();
        for (String a : new String[]{speicher.adresse(), speicher.unterwegs()}) {
            if (a.isEmpty() || liste.contains(a)) continue;
            if (a.startsWith("https")) liste.add(0, a); else liste.add(a);
        }
        return liste;
    }

    // ------------------------------------------------------------ Anmeldung

    /** Den einmaligen Code von der Anmeldeseite gegen eine dauerhafte Anmeldung tauschen. */
    void anmelden(String adresse, String code) throws Fehler {
        String kunde = adresse + "/";
        try {
            JSONObject o = token(adresse, new FormBody.Builder().add("grant_type", "authorization_code")
                    .add("code", code).add("client_id", kunde).build());
            if (o == null) throw new Fehler("Die Anmeldung wurde abgelehnt. Bitte noch einmal versuchen.");
            speicher.anmeldung(kunde, o.getString("refresh_token"));
            speicher.zugang(o.getString("access_token"), o.getLong("expires_in"));
        } catch (NichtErreichbar | JSONException e) {
            throw new Fehler("Home Assistant ist nicht erreichbar.");
        }
    }

    /** null = Home Assistant lehnt die Anmeldung ab. */
    private static JSONObject token(String adresse, FormBody form) throws NichtErreichbar {
        try (Response r = NETZ.newCall(new Request.Builder().url(adresse + "/auth/token").post(form).build()).execute()) {
            String text = r.body().string();
            if (r.code() == 400 || r.code() == 403) {
                new JSONObject(text); // nur eine echte Antwort von Home Assistant zählt als Ablehnung
                return null;
            }
            if (!r.isSuccessful()) throw new NichtErreichbar();
            return new JSONObject(text);
        } catch (IOException | JSONException e) {
            throw new NichtErreichbar();
        }
    }

    private String zugang(String adresse) throws NichtErreichbar, Fehler {
        String z = speicher.zugang();
        if (z != null) return z;
        JSONObject o = token(adresse, new FormBody.Builder().add("grant_type", "refresh_token")
                .add("refresh_token", speicher.dauerschluessel()).add("client_id", speicher.kunde()).build());
        if (o == null) throw new Fehler("Bitte in der App neu anmelden.");
        speicher.zugang(o.optString("access_token"), o.optLong("expires_in"));
        return o.optString("access_token");
    }

    // ------------------------------------------------------------ Stempeluhr

    /** Nur den Stand holen. */
    Antwort laden() throws Fehler { return ausfuehren(null, null); }

    /** Eine Aktion ausführen (oder keine) und den Stand danach merken. */
    synchronized Antwort ausfuehren(String aktion, JSONObject daten) throws Fehler {
        if (!speicher.angemeldet()) throw new Fehler("Bitte zuerst in der App anmelden.");
        for (String adresse : adressen()) {
            try (Leitung l = new Leitung(adresse, zugang(adresse))) {
                Antwort a = l.ausfuehren(aktion, daten);
                speicher.stand(a.daten);
                return a;
            } catch (NichtErreichbar e) {
                // nächste Adresse
            } catch (JSONException e) {
                throw new Fehler("Unerwartete Antwort von Home Assistant.");
            }
        }
        throw new Fehler("Home Assistant ist nicht erreichbar.");
    }

    /** Eine Websocket-Verbindung für genau einen Vorgang. */
    private final class Leitung extends WebSocketListener implements AutoCloseable {
        private static final String ENDE = "";
        private final LinkedBlockingQueue<String> post = new LinkedBlockingQueue<>();
        private final WebSocket ws;
        private JSONObject daten;

        Leitung(String adresse, String zugang) throws NichtErreichbar, Fehler, JSONException {
            ws = NETZ.newWebSocket(new Request.Builder().url(adresse + "/api/websocket").build(), this);
            boolean fertig = false;
            try {
                if (!"auth_required".equals(lesen().optString("type"))) throw new NichtErreichbar();
                ws.send(new JSONObject().put("type", "auth").put("access_token", zugang).toString());
                String art = lesen().optString("type");
                if (art.equals("auth_invalid")) {
                    speicher.zugangVergessen();
                    throw new Fehler("Bitte noch einmal versuchen oder in der App neu anmelden.");
                }
                if (!art.equals("auth_ok")) throw new NichtErreichbar();
                fertig = true;
            } finally {
                if (!fertig) ws.cancel();
            }
        }

        Antwort ausfuehren(String aktion, JSONObject was) throws NichtErreichbar, Fehler, JSONException {
            ws.send(new JSONObject().put("id", 1).put("type", DOMAIN + "/abonnieren").toString());
            while (daten == null) {
                JSONObject o = lesen();
                if (o.optString("type").equals("result") && !o.optBoolean("success"))
                    throw new Fehler("Die Stempeluhr ist in Home Assistant nicht eingerichtet.");
            }
            Antwort a = new Antwort();
            if (aktion != null) {
                ws.send(new JSONObject().put("id", 2).put("type", DOMAIN + "/aktion")
                        .put("aktion", aktion).put("daten", was).toString());
                JSONObject o;
                try {
                    do o = lesen(); while (o.optInt("id") != 2);
                } catch (NichtErreichbar e) {
                    // Vielleicht ist sie noch angekommen. Nicht auf der anderen Adresse wiederholen.
                    throw new Fehler("Die Verbindung ist abgebrochen. Bitte prüfe auf dem Widget, ob es geklappt hat.");
                }
                if (!o.optBoolean("success")) {
                    speicher.stand(daten);
                    JSONObject f = o.optJSONObject("error");
                    throw new Fehler(f == null ? "Das hat nicht geklappt." : f.optString("message", "Das hat nicht geklappt."));
                }
                if (o.optJSONObject("result") != null) a.ergebnis = o.getJSONObject("result");
            }
            a.daten = daten;
            return a;
        }

        /** Nächste Nachricht. Neue Stände werden dabei gemerkt. */
        private JSONObject lesen() throws NichtErreichbar, JSONException {
            try {
                String s = post.poll(12, TimeUnit.SECONDS);
                if (s == null || s.equals(ENDE)) throw new NichtErreichbar();
                JSONObject o = new JSONObject(s);
                if (o.optString("type").equals("event")) daten = o.getJSONObject("event");
                return o;
            } catch (InterruptedException e) {
                throw new NichtErreichbar();
            }
        }

        @Override public void onMessage(WebSocket w, String text) { post.add(text); }
        @Override public void onFailure(WebSocket w, Throwable t, Response r) { post.add(ENDE); }
        @Override public void onClosing(WebSocket w, int code, String grund) { post.add(ENDE); w.close(1000, null); }
        @Override public void close() { ws.close(1000, null); }
    }
}
