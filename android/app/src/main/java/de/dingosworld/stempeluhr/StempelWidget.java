package de.dingosworld.stempeluhr;

import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

/** Das Widget: Person, Arbeitsplatz, Stand und ein Knopf zum Stempeln. */
public class StempelWidget extends AppWidgetProvider {
    static final String NEU = "de.dingosworld.stempeluhr.NEU";
    private static final int TAKT = 1, SOFORT = 2;

    @Override
    public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        if (NEU.equals(i.getAction())) sofort(c);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, bild(c, id));
        planen(c);
        sofort(c);
    }

    @Override
    public void onDeleted(Context c, int[] ids) {
        for (int id : ids) new Speicher(c).wahlLoeschen(id);
    }

    @Override
    public void onDisabled(Context c) { c.getSystemService(JobScheduler.class).cancelAll(); }

    static void alleZeichnen(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, StempelWidget.class))) m.updateAppWidget(id, bild(c, id));
    }

    /** Alle 15 Minuten abgleichen, öfter lässt Android im Hintergrund nicht zu. */
    private static void planen(Context c) {
        JobScheduler s = c.getSystemService(JobScheduler.class);
        if (s.getPendingJob(TAKT) != null) return;
        s.schedule(new JobInfo.Builder(TAKT, new ComponentName(c, AbgleichJob.class))
                .setPeriodic(15 * 60_000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
    }

    static void sofort(Context c) {
        c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(SOFORT, new ComponentName(c, AbgleichJob.class))
                .setOverrideDeadline(0).build());
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle b) { m.updateAppWidget(id, bild(c, id)); }

    /** Hoch gezogen sieht das Widget aus wie die Karte, sonst liegt der Knopf links. */
    private static boolean hoch(Context c, int id) {
        // Im Hochformat gilt die größte Höhe, im Querformat die kleinste.
        boolean quer = c.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        return AppWidgetManager.getInstance(c).getAppWidgetOptions(id)
                .getInt(quer ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT) >= 310;
    }

    static RemoteViews bild(Context c, int id) { return bild(c, id, hoch(c, id)); }

    static RemoteViews bild(Context c, int id, boolean hoch) {
        Speicher s = new Speicher(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), hoch ? R.layout.widget_hoch : R.layout.widget);
        String person = s.person(id), fehler = s.fehler();
        Job job = s.job(id);
        boolean da = s.angemeldet() && !s.jobs().isEmpty(), ein = job != null && job.offen != null;

        v.setTextViewText(R.id.person, person == null ? "Person" : person);
        v.setTextViewText(R.id.job, job == null ? "Arbeitsplatz" : job.name);
        v.setContentDescription(R.id.person, "Person wählen" + (person == null ? "" : ", jetzt " + person));
        v.setContentDescription(R.id.job, "Arbeitsplatz wählen" + (job == null ? "" : ", jetzt " + job.name));

        // Texte und Farben wie auf der Dashboard-Karte: mint = eingestempelt, hellblau = ausgestempelt.
        boolean heute = job != null && job.letztesEnde > 0 && Zeit.heute(job.letztesEnde);
        String titel, stand, hinweis;
        if (!s.angemeldet()) { titel = "Nicht angemeldet"; stand = "Home Assistant"; hinweis = "Tippen: anmelden"; }
        else if (!da) { titel = "Keine Jobs"; stand = "Noch nichts geladen"; hinweis = "Tippen: App öffnen"; }
        else if (job == null) { titel = "Bitte wählen"; stand = person == null ? "Person fehlt" : "Arbeitsplatz fehlt"; hinweis = "Tippen: auswählen"; }
        else if (ein) { titel = "Im Dienst"; stand = "Seit " + Zeit.tagUhr(job.seit()); hinweis = "Tippen: ausstempeln"; }
        else if (heute) { titel = "Feierabend"; stand = "Zuletzt " + Zeit.tagUhr(job.letzterStart) + " bis " + Zeit.uhr(job.letztesEnde); hinweis = "Tippen: wieder einstempeln"; }
        else { titel = "Nicht im Dienst"; stand = "Heute nicht gestempelt"; hinweis = "Tippen: einstempeln"; }
        boolean stoerung = s.angemeldet() && !fehler.isEmpty();
        v.setTextViewText(R.id.titel, titel);
        v.setTextViewText(R.id.stand, stand);
        v.setTextViewText(R.id.hinweis, stoerung ? fehler : hinweis);
        v.setTextColor(R.id.hinweis, stoerung ? 0xFFF0906F : 0xFF9A9DA4);

        // Eingestempelt steht im Knopf die laufende Zeit, sonst das Uhrsymbol.
        v.setViewVisibility(R.id.dauer, ein ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.uhr, ein ? View.GONE : View.VISIBLE);
        long lief = ein ? System.currentTimeMillis() - job.seit() * 1000 : 0;
        v.setChronometer(R.id.dauer, SystemClock.elapsedRealtime() - lief, null, ein);
        v.setInt(android.R.id.background, "setBackgroundResource", ein ? R.drawable.widget_ein : R.drawable.widget_aus);
        v.setInt(R.id.stempeln, "setBackgroundResource", ein ? R.drawable.rund_ein : R.drawable.rund_aus);
        v.setContentDescription(R.id.stempeln, hinweis.substring("Tippen: ".length()));
        v.setViewVisibility(R.id.marke, job == null ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.marke, ein ? "eingestempelt" : "ausgestempelt");
        v.setTextColor(R.id.marke, c.getColor(ein ? R.color.ein : R.color.aus));
        v.setInt(R.id.marke, "setBackgroundResource", ein ? R.drawable.marke_ein : R.drawable.marke_aus);
        v.setTextViewCompoundDrawablesRelative(R.id.job, job == null ? 0 : ein ? R.drawable.punkt_ein : R.drawable.punkt_aus, 0, R.drawable.pfeil, 0);

        Intent app = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Intent wahlPerson = wahl(c, id, true), wahlJob = wahl(c, id, person == null);
        v.setOnClickPendingIntent(R.id.person, start(c, da ? wahlPerson : app));
        v.setOnClickPendingIntent(R.id.job, start(c, da ? wahlJob : app));
        v.setOnClickPendingIntent(R.id.stempeln, start(c, !da ? app : job == null ? wahlJob : StempelActivity.auftrag(c, job, ein)));
        v.setOnClickPendingIntent(R.id.neu, PendingIntent.getBroadcast(c, 0, new Intent(c, StempelWidget.class).setAction(NEU), PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    private static Intent wahl(Context c, int id, boolean person) {
        return new Intent(c, WahlActivity.class).setData(Uri.parse("wahl:" + id + (person ? "/person" : "/job")))
                .putExtra("widget", id).putExtra("person", person)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
    }

    private static PendingIntent start(Context c, Intent i) {
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
