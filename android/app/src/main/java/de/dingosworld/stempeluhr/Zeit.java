package de.dingosworld.stempeluhr;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Uhrzeiten und Beträge, gerechnet wie auf der Dashboard-Karte. */
final class Zeit {
    private static final DateTimeFormatter UHR = DateTimeFormatter.ofPattern("HH:mm", Locale.GERMANY);
    private static final DateTimeFormatter TAG_UHR = DateTimeFormatter.ofPattern("dd.MM. HH:mm", Locale.GERMANY);

    static LocalDateTime von(long sekunden) {
        return LocalDateTime.ofInstant(Instant.ofEpochSecond(sekunden), ZoneId.systemDefault());
    }

    static boolean heute(long sekunden) { return von(sekunden).toLocalDate().equals(LocalDate.now()); }
    static String uhr(long sekunden) { return von(sekunden).format(UHR); }
    static String tagUhr(long sekunden) { return heute(sekunden) ? uhr(sekunden) : von(sekunden).format(TAG_UHR); }

    /** Ende zur eingestellten Uhrzeit, bei Diensten über Mitternacht am Folgetag. */
    static long ende(long start, int stunde, int minute) {
        LocalDateTime e = von(start).toLocalDate().atTime(LocalTime.of(stunde, minute));
        long s = e.atZone(ZoneId.systemDefault()).toEpochSecond();
        return s > start ? s : e.plusDays(1).atZone(ZoneId.systemDefault()).toEpochSecond();
    }

    /** "12,50" wird zu 1250 Cent, leer zu 0, Unsinn zu -1. */
    static int cent(String eingabe) {
        String s = eingabe.replaceAll("[€\\s]", "");
        if (s.isEmpty()) return 0;
        if (s.matches("\\d{1,3}(\\.\\d{3})+(,\\d{1,2})?")) s = s.replace(".", "");
        if (!s.matches("\\d{1,7}([.,]\\d{1,2})?")) return -1;
        return new java.math.BigDecimal(s.replace(',', '.')).movePointRight(2).intValueExact();
    }
}
