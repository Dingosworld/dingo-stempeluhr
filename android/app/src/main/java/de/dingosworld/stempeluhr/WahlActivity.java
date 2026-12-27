package de.dingosworld.stempeluhr;

import android.app.Activity;
import android.os.Bundle;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.widget.ArrayAdapter;
import android.widget.ListView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/** Auswahlfenster für Person und Arbeitsplatz. Es stempelt nie. */
public class WahlActivity extends Activity {
    private int widget;
    private Speicher speicher;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.wahl);
        speicher = new Speicher(this);
        widget = getIntent().getIntExtra("widget", 0);
        String person = speicher.person(widget);
        if (getIntent().getBooleanExtra("person", true) || person == null) personen(); else jobs(person);
    }

    private void personen() {
        List<String> namen = Job.personen(speicher.jobs());
        List<CharSequence> zeilen = new ArrayList<>(namen);
        zeigen("Wer stempelt?", zeilen, i -> {
            String person = namen.get(i);
            List<Job> jobs = Job.von(speicher.jobs(), person);
            speicher.wahl(widget, person, jobs.size() == 1 ? jobs.get(0).id : null);
            StempelWidget.alleZeichnen(this);
            if (jobs.size() == 1) finish(); else jobs(person);
        });
    }

    private void jobs(String person) {
        List<Job> jobs = Job.von(speicher.jobs(), person);
        List<CharSequence> zeilen = new ArrayList<>();
        for (Job j : jobs) {
            boolean ein = j.offen != null;
            SpannableStringBuilder t = new SpannableStringBuilder(j.name).append("\n");
            int ab = t.length();
            t.append(ein ? "eingestempelt" : "ausgestempelt");
            t.setSpan(new RelativeSizeSpan(0.8f), ab, t.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            t.setSpan(new ForegroundColorSpan(getColor(ein ? R.color.ein : R.color.aus)), ab, t.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            zeilen.add(t);
        }
        zeigen("Arbeitsplatz von " + person, zeilen, i -> {
            speicher.wahl(widget, person, jobs.get(i).id);
            StempelWidget.alleZeichnen(this);
            finish();
        });
    }

    private interface Gewaehlt { void nummer(int i); }

    private void zeigen(String titel, List<CharSequence> zeilen, Gewaehlt g) {
        ((TextView) findViewById(R.id.titel)).setText(titel);
        ListView l = findViewById(R.id.liste);
        l.setAdapter(new ArrayAdapter<>(this, R.layout.zeile, zeilen));
        l.setOnItemClickListener((a, v, i, id) -> g.nummer(i));
    }
}
