package de.dingosworld.stempeluhr;

import android.app.Activity;
import android.app.TimePickerDialog;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputFilter;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.LocalTime;

/** Stempelt und fragt nach dem Ausstempeln erst nach Trinkgeld, dann nach einer Notiz. */
public class StempelActivity extends Activity {
    private static final long NACHFRAGE = 10 * 3600;

    private boolean beschaeftigt;
    private String job, name;
    private boolean trinkgeld;
    private JSONObject dienst;

    /** Der Auftrag nennt die Richtung. Ist das Widget veraltet, lehnt Home Assistant ab, statt falsch zu stempeln. */
    static Intent auftrag(Context c, Job j, boolean raus) {
        return new Intent(c, StempelActivity.class).setData(Uri.parse("stempeln:" + j.id + (raus ? "/aus" : "/ein")))
                .putExtra("job", j.id).putExtra("name", j.name).putExtra("trinkgeld", j.trinkgeld)
                .putExtra("raus", raus).putExtra("dienst", raus ? j.offen.toString() : null)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.fenster);
        setFinishOnTouchOutside(false);
        if (b != null) { finish(); return; } // von Android wiederhergestellt: nicht noch einmal stempeln
        los();
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (beschaeftigt) return; // Doppeltipp
        setIntent(i);
        los();
    }

    private void los() {
        Intent i = getIntent();
        job = i.getStringExtra("job");
        name = i.getStringExtra("name");
        trinkgeld = i.getBooleanExtra("trinkgeld", true);
        dienst = null;
        if (!i.getBooleanExtra("raus", false)) {
            stempeln("einstempeln", "Einstempeln");
            return;
        }
        try {
            JSONObject offen = new JSONObject(i.getStringExtra("dienst"));
            long lief = System.currentTimeMillis() / 1000 - offen.getLong("start");
            if (lief >= NACHFRAGE) { vergessen(offen, lief); return; }
        } catch (JSONException e) {
            // ohne Nachfrage weiter
        }
        stempeln("ausstempeln", "Ausstempeln");
    }

    private void vergessen(JSONObject offen, long lief) {
        fragen("Ausstempeln vergessen?", "Du bist bei " + name + " seit " + lief / 3600 + " Std. " + lief % 3600 / 60
                + " Min. eingestempelt. Wann hast du aufgehört?", false, "Andere Uhrzeit", "Jetzt");
        klick(R.id.ja, () -> stempeln("ausstempeln", "Ausstempeln"));
        klick(R.id.nein, () -> {
            LocalTime t = LocalTime.now();
            new TimePickerDialog(this, (v, h, m) -> {
                try {
                    JSONObject d = new JSONObject(offen.toString()).put("ende", Zeit.ende(offen.getLong("start"), h, m));
                    senden("dienst_speichern", d, "Ausstempeln", this::nachher);
                } catch (JSONException e) {
                    gescheitert("Das hat nicht geklappt.");
                }
            }, t.getHour(), t.getMinute(), true).show();
        });
    }

    private void stempeln(String aktion, String titel) {
        try {
            senden(aktion, new JSONObject().put("profil", job), titel, this::nachher);
        } catch (JSONException e) {
            gescheitert("Das hat nicht geklappt.");
        }
    }

    private void nachher() {
        if (dienst == null || dienst.isNull("ende")) {
            Toast.makeText(this, "Eingestempelt: " + name + (dienst == null ? "" : ", " + Zeit.uhr(dienst.optLong("start"))), Toast.LENGTH_LONG).show();
            finish();
        } else if (trinkgeld) trinkgeldFragen(); else notizFragen();
    }

    private String fertigText() {
        return name + ": " + Zeit.tagUhr(dienst.optLong("start")) + " bis " + Zeit.uhr(dienst.optLong("ende")) + ", ausgestempelt.";
    }

    private void trinkgeldFragen() {
        EditText feld = fragen("Wie viel Trinkgeld?", fertigText(), true, "Keins", "Speichern");
        feld.setHint("0,00 €");
        feld.setInputType(InputType.TYPE_CLASS_PHONE); // Zifferntasten mit Komma auf allen Handys
        klick(R.id.nein, this::notizFragen);
        klick(R.id.ja, () -> {
            int cent = Zeit.cent(feld.getText().toString());
            if (cent < 0) feld.setError("Zum Beispiel 12,50");
            else if (cent == 0) notizFragen();
            else ergaenzen("trinkgeld", cent, this::notizFragen);
        });
    }

    private void notizFragen() {
        EditText feld = fragen("Möchtest du etwas notieren?", fertigText(), true, "Keine Notiz", "Speichern");
        feld.setHint("Notiz zum Dienst");
        feld.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        feld.setFilters(new InputFilter[]{new InputFilter.LengthFilter(300)});
        klick(R.id.nein, this::finish);
        klick(R.id.ja, () -> {
            String text = feld.getText().toString().trim();
            if (text.isEmpty()) finish(); else ergaenzen("notiz", text, this::finish);
        });
    }

    private void ergaenzen(String was, Object wert, Runnable danach) {
        try {
            senden("dienst_speichern", new JSONObject(dienst.toString()).put(was, wert), "Speichern", danach);
        } catch (JSONException e) {
            gescheitert("Das hat nicht geklappt.");
        }
    }

    // ------------------------------------------------------------ Technik

    private void senden(String aktion, JSONObject daten, String titel, Runnable danach) {
        beschaeftigt = true;
        zeigen(titel, name, true, false, false);
        Speicher s = new Speicher(this);
        new Thread(() -> {
            String fehler = null;
            try {
                Ha.Antwort a = new Ha(s).ausfuehren(aktion, daten);
                dienst = suchen(a.daten.getJSONArray("dienste"), a.ergebnis.optString("id"));
            } catch (Ha.Fehler e) {
                fehler = e.getMessage();
            } catch (JSONException e) {
                fehler = "Unerwartete Antwort von Home Assistant.";
            }
            String f = fehler;
            StempelWidget.alleZeichnen(getApplicationContext());
            if (f != null) StempelWidget.sofort(getApplicationContext());
            runOnUiThread(() -> {
                beschaeftigt = false;
                if (isFinishing() || isDestroyed()) return;
                if (f != null) gescheitert(f); else danach.run();
            });
        }).start();
    }

    private static JSONObject suchen(JSONArray dienste, String id) throws JSONException {
        for (int i = 0; i < dienste.length(); i++) if (dienste.getJSONObject(i).getString("id").equals(id)) return dienste.getJSONObject(i);
        return null;
    }

    private void gescheitert(String text) {
        zeigen("Das hat nicht geklappt", text, false, false, true);
        findViewById(R.id.nein).setVisibility(View.GONE);
        ((Button) findViewById(R.id.ja)).setText("OK");
        klick(R.id.ja, this::finish);
    }

    private EditText fragen(String titel, String text, boolean mitFeld, String nein, String ja) {
        zeigen(titel, text, false, mitFeld, true);
        findViewById(R.id.nein).setVisibility(View.VISIBLE);
        ((Button) findViewById(R.id.nein)).setText(nein);
        ((Button) findViewById(R.id.ja)).setText(ja);
        EditText feld = findViewById(R.id.feld);
        feld.setText("");
        feld.setError(null);
        if (mitFeld) {
            getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE);
            feld.requestFocus();
        }
        return feld;
    }

    private void zeigen(String titel, String text, boolean warten, boolean feld, boolean knoepfe) {
        ((TextView) findViewById(R.id.titel)).setText(titel);
        ((TextView) findViewById(R.id.text)).setText(text);
        findViewById(R.id.warten).setVisibility(warten ? View.VISIBLE : View.GONE);
        findViewById(R.id.feld).setVisibility(feld ? View.VISIBLE : View.GONE);
        findViewById(R.id.knoepfe).setVisibility(knoepfe ? View.VISIBLE : View.GONE);
    }

    private void klick(int id, Runnable was) { findViewById(id).setOnClickListener(v -> was.run()); }
}
