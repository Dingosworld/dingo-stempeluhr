package de.dingosworld.stempeluhr;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Holt im Hintergrund den Stand, damit das Widget auch zeigt, was woanders gestempelt wurde. */
public class AbgleichJob extends JobService {
    @Override
    public boolean onStartJob(JobParameters p) {
        new Thread(() -> {
            abgleichen(new Speicher(this));
            StempelWidget.alleZeichnen(this);
            jobFinished(p, false);
        }).start();
        return true;
    }

    static void abgleichen(Speicher s) {
        if (!s.angemeldet()) return;
        try {
            new Ha(s).laden();
        } catch (Ha.Fehler e) {
            s.fehler(e.getMessage());
        }
    }

    @Override
    public boolean onStopJob(JobParameters p) { return false; }
}
