// Gesetzliche Feiertage je Bundesland, für jedes Jahr berechnet, ohne Internet.

/** Schlüssel und Name. Wo es vom Ort abhängt, gibt es ein Land mehrfach. Dieselben Schlüssel stehen in buch.py. */
export const LAENDER = {
  BW: "Baden-Württemberg", BY: "Bayern", "BY-M": "Bayern, mit Mariä Himmelfahrt", "BY-A": "Bayern, Stadt Augsburg", BE: "Berlin", BB: "Brandenburg", HB: "Bremen", HH: "Hamburg",
  HE: "Hessen", MV: "Mecklenburg-Vorpommern", NI: "Niedersachsen", NW: "Nordrhein-Westfalen", RP: "Rheinland-Pfalz", SL: "Saarland", SN: "Sachsen", "SN-F": "Sachsen, mit Fronleichnam",
  ST: "Sachsen-Anhalt", SH: "Schleswig-Holstein", TH: "Thüringen", "TH-F": "Thüringen, mit Fronleichnam",
};

const tag = (jahr, monat, t) => new Date(Date.UTC(jahr, monat - 1, t)).toISOString().slice(0, 10);

/** Ostersonntag im gregorianischen Kalender als [Monat, Tag]. */
export function ostern(jahr) {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451), x = h + l - 7 * m + 114;
  return [Math.floor(x / 31), (x % 31) + 1];
}

const fertig = new Map();

/** Feiertag im Bundesland. Ohne Bundesland zählt nur, was überall frei ist. */
export const istFeiertag = (land, t) => (LAENDER[land] ? [land] : Object.keys(LAENDER)).every((l) => feiertage(l, Number(t.slice(0, 4))).has(t));

/** Alle Feiertage eines Jahres: Map von JJJJ-MM-TT auf den Namen, nach Datum sortiert. */
export function feiertage(land, jahr) {
  if (!LAENDER[land]) return new Map();
  const key = land + jahr;
  if (fertig.has(key)) return fertig.get(key);
  const [om, ot] = ostern(jahr), o = (n) => tag(jahr, om, ot + n), l = land.slice(0, 2), in_ = (...x) => x.includes(l) || x.includes(land);
  const liste = [
    [tag(jahr, 1, 1), "Neujahr"],
    in_("BW", "BY", "ST") && [tag(jahr, 1, 6), "Heilige Drei Könige"],
    ((l === "BE" && jahr >= 2019) || (l === "MV" && jahr >= 2023)) && [tag(jahr, 3, 8), "Frauentag"],
    [o(-2), "Karfreitag"],
    l === "BB" && [o(0), "Ostersonntag"],
    [o(1), "Ostermontag"],
    [tag(jahr, 5, 1), "Tag der Arbeit"],
    l === "BE" && (jahr === 2020 || jahr === 2025) && [tag(jahr, 5, 8), "Tag der Befreiung"],
    [o(39), "Christi Himmelfahrt"],
    l === "BB" && [o(49), "Pfingstsonntag"],
    [o(50), "Pfingstmontag"],
    in_("BW", "BY", "HE", "NW", "RP", "SL", "SN-F", "TH-F") && [o(60), "Fronleichnam"],
    l === "BE" && jahr === 2028 && [tag(jahr, 6, 17), "75 Jahre Volksaufstand"],
    land === "BY-A" && [tag(jahr, 8, 8), "Friedensfest"],
    in_("SL", "BY-M", "BY-A") && [tag(jahr, 8, 15), "Mariä Himmelfahrt"],
    l === "TH" && jahr >= 2019 && [tag(jahr, 9, 20), "Weltkindertag"],
    [tag(jahr, 10, 3), "Tag der Deutschen Einheit"],
    (in_("BB", "MV", "SN", "ST", "TH") || jahr === 2017 || (in_("HB", "HH", "NI", "SH") && jahr >= 2018)) && [tag(jahr, 10, 31), "Reformationstag"],
    in_("BW", "BY", "NW", "RP", "SL") && [tag(jahr, 11, 1), "Allerheiligen"],
    // Der Mittwoch vor dem 23. November
    l === "SN" && [tag(jahr, 11, 22 - ((new Date(Date.UTC(jahr, 10, 22)).getUTCDay() + 4) % 7)), "Buß- und Bettag"],
    [tag(jahr, 12, 25), "1. Weihnachtstag"],
    [tag(jahr, 12, 26), "2. Weihnachtstag"],
  ].filter(Boolean).sort((a, b) => a[0].localeCompare(b[0]));
  const erg = new Map();
  for (const [t, name] of liste) erg.set(t, erg.has(t) ? `${erg.get(t)}, ${name}` : name); // 2008 fielen zwei auf einen Tag
  fertig.set(key, erg);
  return erg;
}
