package de.dingosworld.stempeluhr;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Was die App sich merkt: Adressen, Anmeldung, letzter Stand und die Auswahl je Widget. */
final class Speicher {
    private final SharedPreferences p;

    Speicher(Context c) {
        p = c.getApplicationContext().getSharedPreferences("stempeluhr", Context.MODE_PRIVATE);
    }

    String adresse() { return p.getString("adresse", ""); }
    String unterwegs() { return p.getString("unterwegs", ""); }
    String kunde() { return p.getString("kunde", ""); }
    String dauerschluessel() { return p.getString("dauer", ""); }
    boolean angemeldet() { return !dauerschluessel().isEmpty(); }

    void adressen(String zuhause, String unterwegs) {
        p.edit().putString("adresse", zuhause).putString("unterwegs", unterwegs).apply();
    }

    void anmeldung(String kunde, String dauer) {
        p.edit().putString("kunde", kunde).putString("dauer", dauer).remove("zugang").remove("bis").commit();
    }

    /** Kurzzeit-Zugang, solange er noch mindestens eine Minute gilt, sonst null. */
    String zugang() {
        return p.getLong("bis", 0) > System.currentTimeMillis() + 60_000 ? p.getString("zugang", null) : null;
    }

    void zugang(String wert, long sekunden) {
        p.edit().putString("zugang", wert).putLong("bis", System.currentTimeMillis() + sekunden * 1000).apply();
    }

    void zugangVergessen() { p.edit().remove("zugang").remove("bis").apply(); }

    void abmelden() {
        p.edit().remove("dauer").remove("zugang").remove("bis").remove("stand").commit();
    }

    // ---- letzter Stand ----

    /** Aus der Antwort von Home Assistant nur das behalten, was das Widget zeigt. */
    void stand(JSONObject daten) throws JSONException {
        List<Job> jobs = Job.lesen(daten);
        JSONArray a = new JSONArray();
        for (Job j : jobs) a.put(j.alsJson());
        p.edit().putString("stand", a.toString()).putString("fehler", "").commit();
    }

    List<Job> jobs() {
        List<Job> liste = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(p.getString("stand", "[]"));
            for (int i = 0; i < a.length(); i++) liste.add(Job.ausJson(a.getJSONObject(i)));
        } catch (JSONException e) {
            liste.clear();
        }
        return liste;
    }

    void fehler(String text) { p.edit().putString("fehler", text).commit(); }
    String fehler() { return p.getString("fehler", ""); }

    // ---- Auswahl je Widget ----

    void wahl(int widget, String person, String job) {
        p.edit().putString("person_" + widget, person).putString("job_" + widget, job).commit();
    }

    void wahlLoeschen(int widget) { p.edit().remove("person_" + widget).remove("job_" + widget).apply(); }

    /** Gewählte Person, null solange nichts gewählt ist. Bei nur einer Person immer diese. */
    String person(int widget) {
        List<Job> jobs = jobs();
        List<String> alle = Job.personen(jobs);
        String gewaehlt = p.getString("person_" + widget, null);
        if (gewaehlt != null) for (String n : alle) if (Job.schluessel(n).equals(Job.schluessel(gewaehlt))) return n;
        return alle.size() == 1 ? alle.get(0) : null;
    }

    /** Gewählter Job, null solange nichts gewählt ist. Nie raten, sonst wird im falschen Job gestempelt. */
    Job job(int widget) {
        String person = person(widget);
        if (person == null) return null;
        List<Job> jobs = Job.von(jobs(), person);
        String id = p.getString("job_" + widget, null);
        for (Job j : jobs) if (j.id.equals(id)) return j;
        return jobs.size() == 1 ? jobs.get(0) : null;
    }
}
