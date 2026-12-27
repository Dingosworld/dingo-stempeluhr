package de.dingosworld.stempeluhr;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import java.util.List;
import java.util.UUID;

/** Einrichtung: Adresse eintragen, auf der Seite von Home Assistant anmelden, Widget ablegen. */
public class MainActivity extends Activity {
    private static final String MERKMAL = "stempeluhr_app";

    private Speicher speicher;
    private WebView web;
    private EditText adresse, unterwegs;
    private String status; // Kennung gegen untergeschobene Anmeldungen

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.seite);
        speicher = new Speicher(this);
        web = findViewById(R.id.web);
        adresse = findViewById(R.id.adresse);
        unterwegs = findViewById(R.id.unterwegs);
        adresse.setText(speicher.adresse());
        unterwegs.setText(speicher.unterwegs());
        web.getSettings().setJavaScriptEnabled(true); // die Anmeldeseite von Home Assistant braucht es
        web.getSettings().setDomStorageEnabled(true);
        findViewById(R.id.anmelden).setOnClickListener(v -> anmelden());
        findViewById(R.id.abmelden).setOnClickListener(v -> {
            speicher.abmelden();
            StempelWidget.alleZeichnen(this);
            zeigen();
        });
        findViewById(R.id.widget).setOnClickListener(v -> {
            AppWidgetManager m = AppWidgetManager.getInstance(this);
            if (!m.isRequestPinAppWidgetSupported() || !m.requestPinAppWidget(new ComponentName(this, StempelWidget.class), null, null))
                Toast.makeText(this, "Bitte lange auf den Startbildschirm drücken und unter Widgets „Dingo Stempeluhr“ wählen.", Toast.LENGTH_LONG).show();
        });
        zeigen();
        if (speicher.angemeldet()) laden();
    }

    private void zeigen() {
        boolean da = speicher.angemeldet();
        findViewById(R.id.widget).setVisibility(da ? View.VISIBLE : View.GONE);
        findViewById(R.id.abmelden).setVisibility(da ? View.VISIBLE : View.GONE);
        ((TextView) findViewById(R.id.anmelden)).setText(da ? "Adressen speichern" : "Anmelden");
        if (!da) { melden("Trag die Adresse ein und melde dich mit deinem Home-Assistant-Benutzer an."); return; }
        List<Job> jobs = speicher.jobs();
        StringBuilder t = new StringBuilder("Angemeldet.");
        if (jobs.isEmpty()) t.append(" Für diesen Benutzer gibt es noch keine Jobs.");
        for (String p : Job.personen(jobs)) {
            t.append("\n").append(p).append(": ");
            String komma = "";
            for (Job j : Job.von(jobs, p)) { t.append(komma).append(j.name); komma = ", "; }
        }
        t.append("\n\nFehlt ein Job? Dann gehört er einem anderen Benutzer. Setz im Backend der Stempeluhr den Haken „Für alle Benutzer sichtbar“.");
        melden(t.toString());
    }

    private void melden(String text) { ((TextView) findViewById(R.id.status)).setText(text); }

    private void anmelden() {
        try {
            String a = Ha.saubere(adresse.getText().toString()), u = Ha.saubere(unterwegs.getText().toString());
            if (a.isEmpty()) throw new Ha.Fehler("Bitte die Adresse von Home Assistant eintragen.");
            speicher.adressen(a, u);
            adresse.setText(a);
            unterwegs.setText(u);
            if (speicher.angemeldet()) laden(); else seiteOeffnen(a);
        } catch (Ha.Fehler e) {
            melden(e.getMessage());
        }
    }

    private void seiteOeffnen(String basis) {
        status = UUID.randomUUID().toString();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return zurueck(basis, r.getUrl()); }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, android.webkit.WebResourceError f) {
                if (r.isForMainFrame()) { webZu(); melden("Home Assistant ist unter " + basis + " nicht erreichbar."); }
            }
        });
        web.setVisibility(View.VISIBLE);
        findViewById(R.id.einstellungen).setVisibility(View.GONE);
        web.loadUrl(anmeldeAdresse(basis, status));
    }

    static String anmeldeAdresse(String basis, String status) {
        return Uri.parse(basis + "/auth/authorize").buildUpon().appendQueryParameter("response_type", "code")
                .appendQueryParameter("client_id", basis + "/")
                .appendQueryParameter("redirect_uri", basis + "/?" + MERKMAL + "=1")
                .appendQueryParameter("state", status).build().toString();
    }

    /** Fängt die Rückkehr von der Anmeldeseite ab. */
    private boolean zurueck(String basis, Uri u) {
        if (!u.toString().startsWith(basis + "/") || u.getQueryParameter(MERKMAL) == null) return false;
        String code = u.getQueryParameter("code");
        boolean echt = status != null && status.equals(u.getQueryParameter("state"));
        status = null;
        webZu();
        if (code == null || !echt) { melden("Die Anmeldung wurde abgebrochen."); return true; }
        melden("Anmeldung läuft…");
        new Thread(() -> {
            String fehler = null;
            try { new Ha(speicher).anmelden(basis, code); } catch (Ha.Fehler e) { fehler = e.getMessage(); }
            String f = fehler;
            runOnUiThread(() -> { if (f != null) melden(f); else laden(); });
        }).start();
        return true;
    }

    private void webZu() {
        web.stopLoading();
        web.loadUrl("about:blank");
        CookieManager.getInstance().removeAllCookies(null);
        WebStorage.getInstance().deleteAllData();
        web.setVisibility(View.GONE);
        findViewById(R.id.einstellungen).setVisibility(View.VISIBLE);
    }

    private void laden() {
        melden("Wird geladen…");
        new Thread(() -> {
            String fehler = null;
            try { new Ha(speicher).laden(); } catch (Ha.Fehler e) { fehler = e.getMessage(); }
            String f = fehler;
            StempelWidget.alleZeichnen(getApplicationContext());
            runOnUiThread(() -> { zeigen(); if (f != null) melden(f); });
        }).start();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (web.getVisibility() == View.VISIBLE) webZu(); else super.onBackPressed();
    }
}
