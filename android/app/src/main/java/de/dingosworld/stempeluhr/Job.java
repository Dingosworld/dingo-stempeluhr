package de.dingosworld.stempeluhr;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Ein Job der Stempeluhr mit seinem laufenden und seinem letzten Dienst. */
final class Job {
    static final String OHNE_NAME = "Ohne Name";

    String id, name, person;
    boolean trinkgeld;
    /** Laufender Dienst, sonst null. */
    JSONObject offen;
    /** Letzter beendeter Dienst in Unix-Sekunden, 0 = keiner. */
    long letzterStart, letztesEnde;

    long seit() { return offen == null ? 0 : offen.optLong("start"); }

    static List<Job> lesen(JSONObject daten) throws JSONException {
        List<Job> liste = new ArrayList<>();
        JSONArray profile = daten.getJSONArray("profile"), dienste = daten.getJSONArray("dienste");
        for (int i = 0; i < profile.length(); i++) {
            JSONObject p = profile.getJSONObject(i);
            Job j = new Job();
            j.id = p.getString("id");
            j.name = p.getString("name");
            String person = p.isNull("person") ? "" : p.optString("person").trim();
            j.person = person.isEmpty() ? OHNE_NAME : person;
            j.trinkgeld = p.optBoolean("trinkgeld", true);
            for (int k = 0; k < dienste.length(); k++) {
                JSONObject d = dienste.getJSONObject(k);
                if (!j.id.equals(d.getString("profil"))) continue;
                if (d.isNull("ende")) j.offen = d;
                else if (d.getLong("ende") >= j.letztesEnde) {
                    j.letzterStart = d.getLong("start");
                    j.letztesEnde = d.getLong("ende");
                }
            }
            liste.add(j);
        }
        return liste;
    }

    JSONObject alsJson() throws JSONException {
        return new JSONObject().put("id", id).put("name", name).put("person", person).put("trinkgeld", trinkgeld)
                .put("offen", offen == null ? JSONObject.NULL : offen).put("start", letzterStart).put("ende", letztesEnde);
    }

    static Job ausJson(JSONObject o) throws JSONException {
        Job j = new Job();
        j.id = o.getString("id");
        j.name = o.getString("name");
        j.person = o.getString("person");
        j.trinkgeld = o.getBoolean("trinkgeld");
        j.offen = o.optJSONObject("offen");
        j.letzterStart = o.getLong("start");
        j.letztesEnde = o.getLong("ende");
        return j;
    }

    static String schluessel(String person) { return person.trim().toLowerCase(Locale.ROOT); }

    static List<String> personen(List<Job> jobs) {
        List<String> namen = new ArrayList<>(), bekannt = new ArrayList<>();
        for (Job j : jobs) {
            if (bekannt.contains(schluessel(j.person))) continue;
            bekannt.add(schluessel(j.person));
            namen.add(j.person);
        }
        return namen;
    }

    static List<Job> von(List<Job> jobs, String person) {
        List<Job> liste = new ArrayList<>();
        for (Job j : jobs) if (schluessel(j.person).equals(schluessel(person))) liste.add(j);
        return liste;
    }
}
