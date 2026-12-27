// PDF zum Ausdrucken und Weitergeben, ohne fremde Bibliotheken. Aufbau wie die Excel-Datei: jeder Monat auf eigener Seite.
import { dauer, geld, monatsLetzter, saldoText, tage, wochentag, zahl } from "./calc.js";
import { LOGO_DATEN, LOGO_GROESSE } from "./pdf-logo.js";
import { ARTEN, monateMitDaten, tagText, text, uhr } from "./export.js";

// ---------- Schrift: Helvetica steckt in jedem PDF-Programm, nur die Breiten (1/1000) muss man kennen ----------
const BREITEN = [
  "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584",
  "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584",
].map((s) => s.split(" ").map(Number));
const SONDER = { "€": 128, "‚": 130, "„": 132, "…": 133, "Š": 138, "Œ": 140, "Ž": 142, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "™": 153, "š": 154, "œ": 156, "ž": 158, "Ÿ": 159 };
const ERSATZ = { "−": "-", "Ł": "L", "ł": "l", "Đ": "D", "đ": "d", "ı": "i", "\u202f": " ", "\u00a0": " ", "\u2011": "-", "\n": " ", "\t": " " };

/** Text in die Zeichen der PDF-Schrift (Windows-1252). Akzente fallen notfalls weg, Emojis auch, andere Schriften werden "?". */
function latin(s) {
  let aus = "";
  for (let z of String(s ?? "").normalize("NFC")) {
    z = ERSATZ[z] ?? z;
    const geht = (c) => (c >= " " && c <= "~") || (c >= "\u00a1" && c <= "\u00ff");
    if (SONDER[z]) aus += String.fromCharCode(SONDER[z]);
    else if (geht(z)) aus += z;
    else {
      const ohne = z.normalize("NFD")[0];
      if (geht(ohne)) aus += ohne; else if (/\p{L}|\p{N}/u.test(z)) aus += "?";
    }
  }
  return aus;
}
const zeichenBreite = (z, fett) => {
  let c = z.charCodeAt(0);
  if (c === 133 || c === 151 || c === 153) return 1000;
  if (c === 0xdf) return 611;
  if (c >= 0xc0) c = z.normalize("NFD").charCodeAt(0);
  return BREITEN[fett ? 1 : 0][c - 32] ?? 556;
};
const breite = (s, gr, fett) => { let b = 0; for (const z of s) b += zeichenBreite(z, fett); return (b * gr) / 1000; };

/** Auf `max` Punkte umbrechen, überlange Wörter werden geteilt. */
function umbruch(s, max, gr, fett) {
  const zeilen = [];
  let zeile = "";
  for (let wort of latin(s).split(" ")) {
    if (zeile && breite(`${zeile} ${wort}`, gr, fett) <= max) { zeile += ` ${wort}`; continue; }
    if (zeile) zeilen.push(zeile);
    while (breite(wort, gr, fett) > max) {
      let n = wort.length - 1;
      while (n > 1 && breite(wort.slice(0, n), gr, fett) > max) n--;
      zeilen.push(wort.slice(0, n)); wort = wort.slice(n);
    }
    zeile = wort;
  }
  if (zeile) zeilen.push(zeile);
  return zeilen;
}

// ---------- Seiten, A4 hoch, Maße in Punkt, y zählt von oben ----------
const B = 595.28, H = 841.89, RAND = 36, UNTEN = H - 46;
const TINTE = "0.13 0.14 0.16", GRAU = "0.42 0.44 0.48", GOLD = "0.95 0.87 0.71", LINIE = "0.85 0.86 0.88", PLUS = "0.05 0.45 0.25", MINUS = "0.75 0.15 0.1";
const n = (x) => x.toFixed(2);

class Papier {
  constructor() { this.seiten = []; this.neu(); }
  neu() { this.seiten.push([]); this.y = RAND; }
  flaeche(x, y, b, h, farbe) { this.seiten.at(-1).push(`${farbe} rg ${n(x)} ${n(H - y - h)} ${n(b)} ${n(h)} re f`); }
  logo(x, y, g) { this.seiten.at(-1).push(`q ${n(g)} 0 0 ${n(g)} ${n(x)} ${n(H - y - g)} cm /L Do Q`); }
  /** y ist die Grundlinie. `rechts`: x ist die rechte Kante. */
  schreibe(s, x, y, { gr = 8, fett = false, farbe = TINTE, rechts = false, max = 0, roh = false } = {}) {
    let t = roh ? s : latin(s);
    if (max && breite(t, gr, fett) > max) { while (t && breite(`${t}\x85`, gr, fett) > max) t = t.slice(0, -1); t += "\x85"; }
    if (rechts) x -= breite(t, gr, fett);
    this.seiten.at(-1).push(`BT /F${fett ? 2 : 1} ${gr} Tf ${farbe} rg ${n(x)} ${n(H - y)} Td (${t.replace(/[\\()]/g, "\\$&")}) Tj ET`);
  }

  datei(titel, fuss) {
    this.seiten.forEach((s, i, alle) => {
      this.seiten.push(s); // schreibe() schreibt auf die letzte Seite
      this.schreibe(fuss, RAND, H - 24, { gr: 7.5, farbe: GRAU });
      this.schreibe(`Seite ${i + 1} von ${alle.length - 1}`, B - RAND, H - 24, { gr: 7.5, farbe: GRAU, rechts: true });
      this.seiten.pop();
    });
    const hex = [..."\ufeff" + titel].flatMap((z) => z.split("")).map((c) => c.charCodeAt(0).toString(16).padStart(4, "0")).join("");
    const schrift = (name) => `<</Type/Font/Subtype/Type1/BaseFont/${name}/Encoding/WinAnsiEncoding>>`;
    const logo = atob(LOGO_DATEN);
    const objekte = [
      "<</Type/Catalog/Pages 2 0 R/Lang(de-DE)/ViewerPreferences<</DisplayDocTitle true>>>>",
      `<</Type/Pages/Count ${this.seiten.length}/Kids[${this.seiten.map((_, i) => `${7 + 2 * i} 0 R`).join(" ")}]>>`,
      schrift("Helvetica"), schrift("Helvetica-Bold"), `<</Title<${hex}>/Creator(Dingo Stempeluhr)>>`,
      `<</Type/XObject/Subtype/Image/Width ${LOGO_GROESSE}/Height ${LOGO_GROESSE}/ColorSpace/DeviceGray/BitsPerComponent 4/Interpolate true/Filter/FlateDecode/Length ${logo.length}>>stream\n${logo}\nendstream`,
      ...this.seiten.flatMap((s, i) => {
        const inhalt = s.join("\n");
        return [`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${B} ${H}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>/XObject<</L 6 0 R>>>>/Contents ${8 + 2 * i} 0 R>>`, `<</Length ${inhalt.length}>>stream\n${inhalt}\nendstream`];
      }),
    ];
    let pdf = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
    const orte = objekte.map((o, i) => { const ort = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return ort; });
    const xref = pdf.length;
    pdf += `xref\n0 ${objekte.length + 1}\n0000000000 65535 f \n${orte.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size ${objekte.length + 1}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
    return new Blob([Uint8Array.from(pdf, (z) => z.charCodeAt(0))], { type: "application/pdf" });
  }
}

/** Seitenkopf: Titel links, Person und Job darunter, rechts das Logo. */
function kopf(p, titel, r) {
  const LOGO = 48, max = B - 2 * RAND - LOGO - 12;
  p.logo(B - RAND - LOGO, p.y - 8, LOGO);
  p.schreibe(titel, RAND, p.y + 16, { gr: 18, fett: true, max });
  p.schreibe([r.profil.person, r.profil.name].filter(Boolean).join(", "), RAND, p.y + 32, { gr: 10.5, farbe: GRAU, max });
  p.y += 46;
}

const farbeVon = (min) => (Math.round(min) > 0 ? PLUS : Math.round(min) < 0 ? MINUS : TINTE);
const saldoZelle = (min) => ({ t: saldoText(min), farbe: farbeVon(min) });

/** spalten: [Name, Breite, rechtsbündig]. zeilen: { zellen, fett, grund }. Zelle ist Text oder { t, farbe }. */
function tabelle(p, spalten, zeilen, wiederholen) {
  const GR = 8, LUFT = 4, HOCH = 10, x = [RAND];
  for (const [, b] of spalten) x.push(x.at(-1) + b);
  const setze = (zellen, y, opt, umbrochen) => zellen.forEach((z, i) => {
    if (z == null) return;
    const rechts = spalten[i][2], o = { gr: GR, ...opt, ...(z.farbe && { farbe: z.farbe }) }, kante = rechts ? x[i + 1] - LUFT : x[i] + LUFT;
    (umbrochen ? umbrochen[i] : [latin(z.t ?? z)]).forEach((s, k) => p.schreibe(s, kante, y + k * HOCH, { ...o, rechts, roh: true }));
  });
  const kopfzeile = () => { p.flaeche(RAND, p.y, B - 2 * RAND, 17, GOLD); setze(spalten.map(([name]) => name), p.y + 11.5, { fett: true }); p.y += 17; };
  kopfzeile();
  for (const { zellen, fett, grund } of zeilen) {
    const um = zellen.map((z, i) => (z == null ? [] : umbruch(z.t ?? z, spalten[i][1] - 2 * LUFT, GR, fett))), h = Math.max(1, ...um.map((u) => u.length)) * HOCH + 5.5;
    if (p.y + h > UNTEN) { p.neu(); wiederholen(); kopfzeile(); }
    if (grund) p.flaeche(RAND, p.y, B - 2 * RAND, h, grund);
    setze(zellen, p.y + 10.5, { fett }, um);
    p.y += h;
    p.flaeche(RAND, p.y - 0.4, B - 2 * RAND, 0.4, LINIE);
  }
}

/** Summen in zwei Spalten, immer zusammen auf einer Seite. */
function summen(p, werte, wiederholen) {
  const je = Math.ceil(werte.length / 2), halb = (B - 2 * RAND - 24) / 2;
  if (p.y + 14 + je * 17 > UNTEN) { p.neu(); wiederholen(); } else p.y += 14;
  werte.forEach(([name, wert], i) => {
    const x = RAND + (i < je ? 0 : halb + 24), y = p.y + (i % je) * 17;
    p.schreibe(name, x + 4, y + 11.5, { gr: 9.5 });
    p.schreibe(wert.t ?? wert, x + halb - 4, y + 11.5, { gr: 9.5, fett: true, rechts: true, farbe: wert.farbe });
    p.flaeche(x, y + 16.6, halb, 0.4, LINIE);
  });
  p.y += je * 17;
}

/** Jeder Tag eine Zeile, darunter die Summen. */
function tagebuch(p, r, von, bis, titel, trinkgeld) {
  const s = r.periode(von, bis), tg = (z) => (trinkgeld ? [z] : []), weiter = () => kopf(p, `${titel} (Fortsetzung)`, r);
  const fest = [["Tag", 50], ["Zeiten", 104], ["Abwesend", 64], ["Pause", 36, true], ["Stunden", 43, true], ["Soll", 36, true], ["+/-", 42, true], ...tg(["Trinkgeld", 50, true])];
  const spalten = [...fest, ["Notiz", B - 2 * RAND - fest.reduce((a, [, b]) => a + b, 0)]];
  const zeilen = [...tage(von, bis)].map((t) => {
    const d = r.tag(t), art = d.art && (d.art !== "urlaub" || d.urlaub) ? ARTEN[d.art] + (d.abwesenheit.halb ? " (halb)" : "") : null;
    const z = d.zaehlt && (d.ist || d.soll || d.dienste.length); // freie und künftige Tage bleiben leer
    return {
      grund: wochentag(t) > 4 ? "0.96 0.965 0.97" : null,
      zellen: [`${text(t, { weekday: "short" }).replace(".", "")} ${text(t, { day: "2-digit", month: "2-digit" })}`,
        d.dienste.map((x) => `${uhr(x.start)}–${x.ende == null ? "läuft" : uhr(x.ende)}`).join(", ") || null, art,
        z && d.pause ? dauer(d.pause) : null, z ? dauer(d.ist) : null, z ? dauer(d.soll) : null, z ? saldoZelle(d.saldo) : null,
        ...tg(d.trinkgeld ? geld(d.trinkgeld) : null), [...d.dienste.map((x) => x.notiz), d.abwesenheit?.notiz].filter(Boolean).join("; ") || null],
    };
  });
  zeilen.push({ fett: true, grund: GOLD, zellen: ["Summe", null, null, dauer(s.pause), dauer(s.ist), dauer(s.soll), saldoZelle(s.saldo), ...tg(geld(s.trinkgeld)), null] });
  kopf(p, titel, r);
  tabelle(p, spalten, zeilen, weiter);
  summen(p, [
    ["Gearbeitet", `${dauer(s.arbeit)} Std.`], ["Urlaub, Krank, Feiertag", `${dauer(s.gutschrift)} Std.`], ["Soll", `${dauer(s.soll)} Std.`],
    ["Plus/Minus-Stunden", { t: `${saldoText(s.saldo)} Std.`, farbe: farbeVon(s.saldo) }],
    ...(von <= r.heute ? [((k) => [bis < r.heute ? `Stundenkonto am ${tagText(bis)}` : "Stundenkonto heute", { t: `${saldoText(k)} Std.`, farbe: farbeVon(k) }])(r.konto(bis < r.heute ? bis : r.heute))] : []),
    ["Arbeitstage", zahl(s.arbeitstage)], ["Urlaubstage", zahl(s.urlaub)], ...tg(["Trinkgeld", geld(s.trinkgeld)]),
  ], weiter);
}

/** Gleiche Angaben wie excel(). Bei mehreren Monaten kommt zuerst eine Übersicht. */
export function pdf(r, von, bis, titel, { trinkgeld = true, woche = false } = {}) {
  const p = new Papier(), fertig = () => p.datei(`Stempeluhr ${[r.profil.person, r.profil.name].filter(Boolean).join(", ")}: ${titel}`, `Stand ${tagText(r.heute)}, ${uhr(r.jetzt)} Uhr. Zeiten in Stunden und Minuten.`);
  if (woche) { tagebuch(p, r, von, bis, `${titel}, ${tagText(von)} bis ${tagText(bis)}`, trinkgeld); return fertig(); }
  const monate = monateMitDaten(r, von, bis), name = (t) => text(t, { month: "long", year: "numeric" });
  if (monate.length > 1) {
    const tg = (z) => (trinkgeld ? [z] : []), jahr = Number(r.heute.slice(0, 4)), weiter = () => kopf(p, `${titel} (Fortsetzung)`, r);
    const g = { arbeit: 0, gutschrift: 0, ist: 0, soll: 0, saldo: 0, urlaub: 0, trinkgeld: 0 };
    const zeile = (n, m) => [n, dauer(m.arbeit), dauer(m.gutschrift), dauer(m.ist), dauer(m.soll), saldoZelle(m.saldo), zahl(m.urlaub), ...tg(geld(m.trinkgeld))];
    const zeilen = monate.map((t) => { const m = r.monat(t); for (const k in g) g[k] += m[k]; return { zellen: zeile(name(t), m) }; });
    zeilen.push({ fett: true, grund: GOLD, zellen: zeile("Gesamt", g) });
    const fest = [["Gearbeitet", 58, true], ["Urlaub, Krank, Feiertag", 100, true], ["Stunden", 52, true], ["Soll", 52, true], ["+/-", 52, true], ["Urlaubstage", 58, true], ...tg(["Trinkgeld", 62, true])];
    kopf(p, /^\d+$/.test(titel) ? `Jahresübersicht ${titel}` : "Übersicht", r);
    tabelle(p, [["Monat", B - 2 * RAND - fest.reduce((a, [, b]) => a + b, 0)], ...fest], zeilen, weiter);
    const konto = r.konto();
    summen(p, [["Stundenkonto heute", { t: `${saldoText(konto)} Std.`, farbe: farbeVon(konto) }], [`Resturlaub ${jahr}`, `${zahl(r.urlaubsjahr(jahr).rest)} Tage`]], weiter);
    p.neu();
  }
  monate.forEach((t, i) => { if (i) p.neu(); tagebuch(p, r, t, monatsLetzter(t), name(t), trinkgeld); });
  return fertig();
}
