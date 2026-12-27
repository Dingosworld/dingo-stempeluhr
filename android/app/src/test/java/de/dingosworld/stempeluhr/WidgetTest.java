package de.dingosworld.stempeluhr;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.os.Looper;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ListView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

import java.io.File;
import java.io.FileOutputStream;
import java.util.List;

import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;

/**
 * Läuft gegen ein echtes, leeres Test-Home-Assistant auf 127.0.0.1:8123 mit der Stempeluhr
 * (Benutzer test / test1234, Jobs aus testumgebung.py). Nie gegen das echte Haus laufen lassen.
 */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, qualifiers = "de-w412dp-h900dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class WidgetTest {
    private static final String HA = "http://127.0.0.1:8123";
    private static final File BILDER = new File("build/bilder");
    private Context c;
    private Speicher s;

    @Before
    public void anmelden() throws Exception {
        c = RuntimeEnvironment.getApplication();
        s = new Speicher(c);
        s.adressen(HA, "");
        JSONObject f = post("/auth/login_flow", new JSONObject().put("client_id", HA + "/").put("redirect_uri", HA + "/?stempeluhr_app=1")
                .put("handler", new JSONArray().put("homeassistant").put(JSONObject.NULL)));
        JSONObject r = post("/auth/login_flow/" + f.getString("flow_id"), new JSONObject().put("client_id", HA + "/").put("username", "test").put("password", "test1234"));
        new Ha(s).anmelden(HA, r.getString("result"));
        new Ha(s).laden();
        for (Job j : s.jobs()) if (j.offen != null) new Ha(s).ausfuehren("ausstempeln", new JSONObject().put("profil", j.id));
        // Dienste früherer Läufe wegräumen, damit sich nichts überschneidet
        JSONArray alt = new Ha(s).laden().daten.getJSONArray("dienste");
        for (int i = 0; i < alt.length(); i++) new Ha(s).ausfuehren("dienst_loeschen", new JSONObject().put("id", alt.getJSONObject(i).getString("id")));
    }

    private JSONObject post(String pfad, JSONObject o) throws Exception {
        try (okhttp3.Response r = new OkHttpClient().newCall(new Request.Builder().url(HA + pfad)
                .post(RequestBody.create(o.toString(), MediaType.get("application/json"))).build()).execute()) {
            return new JSONObject(r.body().string());
        }
    }

    private Job job(String name) {
        for (Job j : s.jobs()) if (j.name.equals(name)) return j;
        throw new AssertionError(name);
    }

    // ---------------------------------------------------------------- Auswahl

    @Test
    public void ohneWahlWirdNichtGestempelt() throws Exception {
        assertEquals("auswählen", knopf(widget("1-ohne-wahl", 380, 190)));
        assertNull(s.job(7));
        assertNotNull(ziel(R.id.stempeln, WahlActivity.class));
    }

    @Test
    public void personDannArbeitsplatz() throws Exception {
        WahlActivity a = Robolectric.buildActivity(WahlActivity.class, new Intent().putExtra("widget", 7).putExtra("person", true)).setup().get();
        ListView l = a.findViewById(R.id.liste);
        assertEquals(2, l.getAdapter().getCount());
        shadowOf(l).performItemClick(0);
        assertEquals("Arbeitsplatz von Alex", ((TextView) a.findViewById(R.id.titel)).getText().toString());
        assertNull("noch kein Job geraten", s.job(7));
        bild(a.getWindow().getDecorView(), "2-auswahl", 340, 0);
        shadowOf(l).performItemClick(1);
        assertTrue(a.isFinishing());
        assertEquals("Bürodienst Nord", s.job(7).name);
        assertNull("anderes Widget bleibt unberührt", s.job(8));
        // Person mit nur einem Job: sofort fertig
        a = Robolectric.buildActivity(WahlActivity.class, new Intent().putExtra("widget", 7).putExtra("person", true)).setup().get();
        shadowOf((ListView) a.findViewById(R.id.liste)).performItemClick(1);
        assertTrue(a.isFinishing());
        assertEquals("Gärtnerei", s.job(7).name);
    }

    // ---------------------------------------------------------------- Stempeln

    @Test
    public void einUndAusMitTrinkgeldUndNotiz() throws Exception {
        s.wahl(7, "Alex", job("Café am Markt").id);
        assertEquals("einstempeln", knopf(widget("3-ausgestempelt", 380, 190)));
        Activity a = stempeln();
        assertTrue(a.isFinishing());
        assertNotNull(job("Café am Markt").offen);
        assertNull("nur dieser Job", job("Bürodienst Nord").offen);
        View w = widget("4-eingestempelt", 380, 190);
        assertEquals(View.VISIBLE, w.findViewById(R.id.dauer).getVisibility());
        assertEquals(View.GONE, w.findViewById(R.id.uhr).getVisibility());
        assertEquals("ausstempeln", knopf(w));
        widget("5-klein", 300, 160);
        bild(StempelWidget.bild(c, 7, true).apply(c, new FrameLayout(c)), "5-hoch", 380, 340);

        a = stempeln();
        assertFalse(a.isFinishing());
        assertNull(job("Café am Markt").offen);
        assertEquals("Wie viel Trinkgeld?", text(a.getWindow().getDecorView(), R.id.titel));
        feld(a, "abc");
        druecken(a, R.id.ja);
        assertNotNull(((EditText) a.findViewById(R.id.feld)).getError());
        feld(a, "12,50");
        bild(a.getWindow().getDecorView(), "6-trinkgeld", 340, 0);
        druecken(a, R.id.ja);
        warten(a);
        assertEquals("Möchtest du etwas notieren?", text(a.getWindow().getDecorView(), R.id.titel));
        feld(a, "Viel los");
        druecken(a, R.id.ja);
        warten(a);
        assertTrue(a.isFinishing());
        JSONObject d = new Ha(s).laden().daten.getJSONArray("dienste").getJSONObject(0);
        assertEquals(1250, d.getInt("trinkgeld"));
        assertEquals("Viel los", d.getString("notiz"));
        assertFalse(d.isNull("ende"));
    }

    @Test
    public void ohneTrinkgeldGleichNotiz() throws Exception {
        s.wahl(7, "Alex", job("Bürodienst Nord").id);
        stempeln();
        Activity a = stempeln();
        assertEquals("Möchtest du etwas notieren?", text(a.getWindow().getDecorView(), R.id.titel));
        druecken(a, R.id.nein);
        assertTrue(a.isFinishing());
    }

    @Test
    public void veraltetesWidgetStempeltNichtFalsch() throws Exception {
        Job j = job("Gärtnerei");
        s.wahl(7, "Sam", j.id);
        Intent alt = StempelActivity.auftrag(c, j, false); // Widget zeigt noch "Einstempeln"
        new Ha(s).ausfuehren("einstempeln", new JSONObject().put("profil", j.id)); // inzwischen am Dashboard
        Activity a = starten(alt);
        assertEquals("Du bist in diesem Job schon eingestempelt.", text(a.getWindow().getDecorView(), R.id.text));
        assertNotNull("bleibt eingestempelt", job("Gärtnerei").offen);
        assertEquals("ausstempeln", knopf(widget(null, 380, 190)));
    }

    @Test
    public void wiederhergestelltStempeltNichtNochmal() throws Exception {
        Job j = job("Gärtnerei");
        ActivityController<StempelActivity> k = Robolectric.buildActivity(StempelActivity.class, StempelActivity.auftrag(c, j, false));
        k.create(new android.os.Bundle());
        assertTrue(k.get().isFinishing());
        new Ha(s).laden();
        assertNull(job("Gärtnerei").offen);
    }

    @Test
    public void vergessenesAusstempeln() throws Exception {
        Job j = job("Bürodienst Nord");
        new Ha(s).ausfuehren("einstempeln", new JSONObject().put("profil", j.id));
        JSONObject d = new JSONObject(job(j.name).offen.toString());
        long start = d.getLong("start") - 26 * 3600;
        new Ha(s).ausfuehren("dienst_speichern", d.put("start", start));
        s.wahl(7, "Alex", j.id);
        assertTrue(text(widget("7-seit-gestern", 380, 190), R.id.dauer).startsWith("26:0"));
        Activity a = starten(auftrag());
        assertEquals("Ausstempeln vergessen?", text(a.getWindow().getDecorView(), R.id.titel));
        assertNotNull("erst fragen", job(j.name).offen);
        bild(a.getWindow().getDecorView(), "8-vergessen", 340, 0);
        druecken(a, R.id.nein);
        android.app.TimePickerDialog t = (android.app.TimePickerDialog) org.robolectric.shadows.ShadowDialog.getLatestDialog();
        java.time.LocalDateTime soll = Zeit.von(start).plusHours(8);
        t.updateTime(soll.getHour(), soll.getMinute());
        t.getButton(android.content.DialogInterface.BUTTON_POSITIVE).performClick();
        shadowOf(Looper.getMainLooper()).idle();
        warten(a);
        assertNull(job(j.name).offen);
        assertEquals(start + 8 * 3600, job(j.name).letztesEnde);
    }

    /** Keine Prüfung, nur Bilder für die Anleitung (docs/bilder/widget.png). */
    @Test
    public void bilderFuerDieAnleitung() throws Exception {
        s.wahl(7, "Sam", job("Gärtnerei").id);
        widget("readme-aus", 380, 190);
        Job j = job("Café am Markt");
        new Ha(s).ausfuehren("einstempeln", new JSONObject().put("profil", j.id));
        JSONObject d = new JSONObject(job(j.name).offen.toString());
        new Ha(s).ausfuehren("dienst_speichern", d.put("start", d.getLong("start") - 268 * 60));
        s.wahl(7, "Alex", j.id);
        bild(StempelWidget.bild(c, 7, true).apply(c, new FrameLayout(c)), "readme-ein", 340, 340);
    }

    // ---------------------------------------------------------------- Verbindung

    @Test
    public void ersatzadresseUndFehler() throws Exception {
        s.adressen("http://127.0.0.1:9", HA);
        assertEquals(3, new Ha(s).laden().daten.getJSONArray("profile").length());
        s.adressen("http://127.0.0.1:9", "");
        AbgleichJob.abgleichen(s);
        assertEquals("Home Assistant ist nicht erreichbar.", s.fehler());
        s.wahl(7, "Alex", job("Café am Markt").id);
        assertTrue(text(widget("9-offline", 380, 190), R.id.hinweis).contains("nicht erreichbar"));
        s.adressen(HA, "");
        s.zugangVergessen();
        AbgleichJob.abgleichen(s); // holt sich selbst einen neuen Zugang
        assertEquals("", s.fehler());
        s.anmeldung(HA + "/", "falsch");
        AbgleichJob.abgleichen(s);
        assertEquals("Bitte in der App neu anmelden.", s.fehler());
    }

    @Test
    public void adressenUndBetraege() throws Exception {
        assertEquals("http://192.168.1.5:8123", Ha.saubere(" 192.168.1.5:8123/ "));
        assertEquals("https://ha.example.com", Ha.saubere("ha.example.com/lovelace"));
        assertEquals("", Ha.saubere(" "));
        for (String gut : new String[]{"ha.lan:8123", "ha.home.arpa:8123", "100.101.5.6:8123", "ha.tail1.ts.net:8123", "ha:8123"})
            assertEquals("http://" + gut, Ha.saubere(gut));
        for (String schlecht : new String[]{"http://ha.example.com", "http://100.20.1.1", "http://x.lan.example.com", "ftp://x.local", "http://10.0.0.1.example.com", "a b"})
            assertThrows(schlecht, Ha.Fehler.class, () -> Ha.saubere(schlecht));
        assertEquals(1250, Zeit.cent("12,50 €"));
        assertEquals(100000, Zeit.cent("1.000"));
        assertEquals(550, Zeit.cent("5.5"));
        assertEquals(0, Zeit.cent(""));
        assertEquals(-1, Zeit.cent("1,234"));
    }

    @Test
    public void einrichtung() throws Exception {
        Activity a = Robolectric.buildActivity(MainActivity.class).setup().get();
        warten(a);
        assertTrue(text(a.getWindow().getDecorView(), R.id.status).contains("Alex: Café am Markt, Bürodienst Nord"));
        bild(a.getWindow().getDecorView(), "0-app", 412, 800);
        a.findViewById(R.id.abmelden).performClick();
        assertEquals("anmelden", knopf(widget("0-abgemeldet", 380, 190)));
        assertNotNull(ziel(R.id.stempeln, MainActivity.class));
    }

    // ---------------------------------------------------------------- Helfer

    private Intent auftrag() { Job j = s.job(7); return StempelActivity.auftrag(c, j, j.offen != null); }
    private Activity stempeln() throws Exception { return starten(auftrag()); }

    private Activity starten(Intent i) throws Exception {
        Activity a = Robolectric.buildActivity(StempelActivity.class, i).setup().get();
        warten(a);
        return a;
    }

    /** Wartet, bis der Netz-Thread fertig ist und sein Ergebnis angezeigt wurde. */
    private void warten(Activity a) throws Exception {
        for (int i = 0; i < 100; i++) {
            Thread.sleep(50);
            shadowOf(Looper.getMainLooper()).idle();
            View w = a.findViewById(R.id.warten);
            boolean fertig = w != null ? w.getVisibility() == View.GONE || a.isFinishing()
                    : !text(a.getWindow().getDecorView(), R.id.status).contains("geladen…");
            if (fertig) return;
        }
        fail("hängt");
    }

    private void feld(Activity a, String t) { ((EditText) a.findViewById(R.id.feld)).setText(t); }
    private void druecken(Activity a, int id) { ((Button) a.findViewById(id)).performClick(); shadowOf(Looper.getMainLooper()).idle(); }
    private String text(View v, int id) { return ((TextView) v.findViewById(id)).getText().toString(); }

    private String knopf(View v) { return v.findViewById(R.id.stempeln).getContentDescription().toString(); }

    private Intent ziel(int knopf, Class<?> erwartet) {
        View v = StempelWidget.bild(c, 7).apply(c, new FrameLayout(c));
        v.findViewById(knopf).performClick();
        shadowOf(Looper.getMainLooper()).idle();
        Intent i = shadowOf(RuntimeEnvironment.getApplication()).getNextStartedActivity();
        assertEquals(erwartet.getName(), i.getComponent().getClassName());
        return i;
    }

    private View widget(String name, int b, int h) throws Exception {
        View v = StempelWidget.bild(c, 7).apply(c, new FrameLayout(c));
        if (name != null) bild(v, name, b, h);
        return v;
    }

    private void bild(View v, String name, int b, int h) throws Exception {
        float d = c.getResources().getDisplayMetrics().density;
        v.measure(View.MeasureSpec.makeMeasureSpec((int) (b * d), View.MeasureSpec.EXACTLY),
                h == 0 ? View.MeasureSpec.makeMeasureSpec((int) (700 * d), View.MeasureSpec.AT_MOST) : View.MeasureSpec.makeMeasureSpec((int) (h * d), View.MeasureSpec.EXACTLY));
        v.layout(0, 0, v.getMeasuredWidth(), v.getMeasuredHeight());
        Bitmap m = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas k = new Canvas(m);
        k.drawColor(Color.rgb(14, 15, 18));
        v.draw(k);
        BILDER.mkdirs();
        try (FileOutputStream o = new FileOutputStream(new File(BILDER, name + ".png"))) { m.compress(Bitmap.CompressFormat.PNG, 100, o); }
    }
}
