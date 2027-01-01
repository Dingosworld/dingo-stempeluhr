// Rechenlogik der Stempeluhr, ohne Oberfläche. Dauern in Minuten, Zeiten in Unix-Sekunden.

import { feiertage } from "./feiertage.js";

const zwei = (n) => String(n).padStart(2, "0");
export const iso = (d) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
export const datum = (s) => { const [y, m, t] = s.split("-").map(Number); return new Date(y, m - 1, t); };
export const plusTage = (s, n) => { const d = datum(s); d.setDate(d.getDate() + n); return iso(d); };
export const wochentag = (s) => (datum(s).getDay() + 6) % 7; // Montag = 0
export const tagVon = (sek) => iso(new Date(sek * 1000));
export const montag = (s) => plusTage(s, -wochentag(s));
export const monatsErster = (s) => s.slice(0, 8) + "01";
export const monatsLetzter = (s) => { const d = datum(s); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
export const plusMonate = (s, n) => { const d = datum(s); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1)); };
export function* tage(von, bis) { for (let t = von; t <= bis; t = plusTage(t, 1)) yield t; }

/** ISO-Kalenderwoche: { jahr, kw } */
export function kalenderwoche(s) {
  const donnerstag = plusTage(montag(s), 3);
  const jahr = Number(donnerstag.slice(0, 4));
  const erster = plusTage(montag(`${jahr}-01-04`), 3);
  return { jahr, kw: 1 + Math.round((datum(donnerstag) - datum(erster)) / 604800000) };
}

/** Pause nach Regeln: Es gilt die höchste erreichte Grenze. */
export function regelPause(minuten, regeln) {
  let pause = 0, grenze = -1;
  for (const r of regeln) {
    if ((r.ab ? minuten >= r.grenze : minuten > r.grenze) && r.grenze > grenze) { pause = r.minuten; grenze = r.grenze; }
  }
  return pause;
}

/** Person als Schlüssel: "Anna " und "anna" sind dieselbe. */
export const personKey = (name) => (name || "").trim().toLowerCase();
/** Jobs nach Person gruppiert, in der Reihenfolge des Anlegens. */
export function personen(profile) {
  const alle = new Map();
  for (const p of profile) {
    const key = personKey(p.person);
    if (!alle.has(key)) alle.set(key, { key, name: (p.person || "").trim() || "Ohne Name", jobs: [] });
    alle.get(key).jobs.push(p);
  }
  return [...alle.values()];
}

/** Ab so vielen Stunden am Stück fragt die Uhr, ob das Ausstempeln vergessen wurde. */
export const NACHFRAGE = 10 * 3600;

const WEITER = "dingo_stempeluhr_weiter";
let weiter = null; // Dienst, für den "Ich arbeite noch" gewählt wurde
export function arbeiteNoch(id) { weiter = id; try { localStorage.setItem(WEITER, id); } catch { /* ohne Speicher nur bis zum Neuladen */ } }
/** Der laufende Dienst, wenn nachgefragt werden soll, sonst null. */
export function vergessen(r) {
  if (!r.offen || r.jetzt - r.offen.start < NACHFRAGE) return null;
  let id = weiter;
  try { id = localStorage.getItem(WEITER) || id; } catch { /* siehe oben */ }
  return r.offen.id === id ? null : r.offen;
}

/** Arbeitstage pro Woche: feste Wochentage oder, bei wechselnden freien Tagen, nur ihre Anzahl. */
export const tageJeWoche = (r) => r.je_woche || r.tage.length;

/** Wird in diesem Job Trinkgeld erfasst? Jobs von vor Version 1.3 haben die Angabe noch nicht. */
export const mitTrinkgeld = (profil) => profil.trinkgeld !== false;

/** Stunden je Urlaubstag, wenn nichts Eigenes eingetragen ist. */
export const urlaubMinuten = (r) =>
  r.urlaub_minuten ?? (r.basis === "woche" ? r.minuten : (r.minuten * 3) / 13) / tageJeWoche(r);

const RANG = { feiertag: 3, krank: 2, urlaub: 1 };

export class Rechner {
  constructor(daten, profil, jetzt = Date.now() / 1000) {
    this.profil = profil;
    this.jetzt = Math.floor(jetzt / 60) * 60;
    this.heute = tagVon(this.jetzt);
    this.dienste = new Map();
    this.offen = null;
    for (const d of daten.dienste) {
      if (d.profil !== profil.id) continue;
      const t = tagVon(d.start);
      if (!this.dienste.has(t)) this.dienste.set(t, []);
      this.dienste.get(t).push(d);
      if (d.ende == null) this.offen = d;
    }
    for (const l of this.dienste.values()) l.sort((a, b) => a.start - b.start);
    this.abwesenheiten = daten.abwesenheiten.filter((a) => a.profil === profil.id);
    this.start = profil.regelungen[0].ab;
    this._tage = new Map();
    this._arbeitstage = new Map();
    this._wechsel = new Map();
  }

  /** Regelung an einem Tag. Vor dem Jobbeginn gilt die erste (nur für die Pausen). */
  regelung(tag) {
    let r = this.profil.regelungen[0];
    for (const x of this.profil.regelungen) if (x.ab <= tag) r = x;
    return r;
  }

  imJob(tag) { return tag >= this.start && !(this.profil.ende && tag > this.profil.ende); }

  /** Gesetzlicher Feiertag aus dem Bundesland des Jobs, in der Form einer Abwesenheit. */
  gesetzlich(tag) {
    const name = this.profil.feiertage && this.imJob(tag) && feiertage(this.profil.feiertage, Number(tag.slice(0, 4))).get(tag);
    return name ? { auto: true, art: "feiertag", von: tag, bis: tag, notiz: name } : null;
  }

  /** Abwesenheit an einem Tag. Feiertag geht vor Krankheit, Krankheit vor Urlaub, ein eigener Feiertag vor dem gesetzlichen. */
  abwesend(tag, ohneFeiertag = false) {
    let abw = null;
    for (const a of this.abwesenheiten) {
      if (ohneFeiertag && a.art === "feiertag") continue;
      if (a.von <= tag && tag <= a.bis && (!abw || RANG[a.art] > RANG[abw.art])) abw = a;
    }
    return ohneFeiertag || abw?.art === "feiertag" ? abw : this.gesetzlich(tag) || abw;
  }

  /** Ist das ein Tag, an dem gearbeitet werden soll? */
  arbeitstag(tag) {
    const r = this.regelung(tag);
    if (!r.je_woche) return r.tage.includes(wochentag(tag));
    if (!this._wechsel.has(tag)) this._verteile(tag, r);
    return this._wechsel.get(tag);
  }

  /**
   * Wechselnde freie Tage: die Arbeitstage einer Woche auf die Tage legen, an denen wirklich etwas war.
   * Erst gearbeitete Tage, dann Krankheit, dann Urlaub. Was fehlt, liegt am Ende der Woche,
   * so gibt ein freier Tag erst dann ein Minus, wenn die Woche nicht mehr zu schaffen ist.
   */
  _verteile(tag, r) {
    const monat = r.basis === "monat";
    const gleich = (t) => this.regelung(t) === r && this.imJob(t) === this.imJob(tag) && (!monat || t.slice(0, 7) === tag.slice(0, 7));
    const mo = montag(tag);
    const woche = [...tage(mo, plusTage(mo, 6))].filter(gleich);
    // Im Monat fortlaufend gerundet, damit die Wochenstücke zusammen genau den Monat ergeben.
    const bis = (n) => Math.round((r.je_woche * n) / 7);
    const erster = Number(woche[0].slice(8));
    let frei = monat ? bis(erster - 1 + woche.length) - bis(erster - 1) : bis(woche.length);
    const rang = (t) => {
      const a = this.abwesend(t);
      if (this.dienste.has(t) || (a?.art === "urlaub" && a.jeder_tag)) return 0;
      // Ein Feiertag ist ein freier Tag, außer er liegt in Urlaub oder Krankheit.
      return !a || (a.art === "feiertag" && !this.abwesend(t, true)) ? 3 : a.art === "urlaub" ? 2 : 1;
    };
    const mitRang = woche.map((t) => ({ t, rang: rang(t) }));
    mitRang.sort((a, b) => a.rang - b.rang || (a.rang === 3 ? -1 : 1) * a.t.localeCompare(b.t));
    for (const { t } of mitRang) this._wechsel.set(t, frei-- > 0);
  }

  soll(tag) {
    if (!this.imJob(tag) || !this.arbeitstag(tag)) return 0;
    const r = this.regelung(tag);
    if (r.basis === "woche") return r.minuten / tageJeWoche(r);
    if (r.je_woche) return r.minuten / Math.round((r.je_woche * Number(monatsLetzter(tag).slice(8))) / 7);
    const key = tag.slice(0, 7) + r.ab;
    if (!this._arbeitstage.has(key)) {
      let n = 0;
      for (const t of tage(monatsErster(tag), monatsLetzter(tag))) if (r.tage.includes(wochentag(t))) n++;
      this._arbeitstage.set(key, n);
    }
    return r.minuten / this._arbeitstage.get(key);
  }

  tag(tag) {
    if (this._tage.has(tag)) return this._tage.get(tag);
    const r = this.regelung(tag);
    let soll = this.soll(tag);
    const dienste = (this.dienste.get(tag) || []).map((d) => {
      const brutto = Math.max(0, ((d.ende ?? this.jetzt) - d.start) / 60);
      return { ...d, brutto, eigen: d.pause != null, abzug: d.pause ?? regelPause(brutto, r.pausen) };
    });
    const brutto = dienste.reduce((s, d) => s + d.brutto, 0);
    let pause;
    if (r.pausen_modus === "tag") {
      // Eigene Pausen gelten für ihren Dienst, die Regel für die Summe der übrigen Dienste.
      const auto = dienste.filter((d) => !d.eigen);
      const summe = auto.reduce((s, d) => s + d.brutto, 0);
      const eigene = dienste.filter((d) => d.eigen).reduce((s, d) => s + Math.min(d.pause, d.brutto), 0);
      pause = eigene + Math.min(summe, regelPause(summe, r.pausen));
    } else {
      pause = dienste.reduce((s, d) => s + Math.min(d.abzug, d.brutto), 0);
    }

    const arbeit = brutto - pause;
    const abw = this.abwesend(tag);
    let gutschrift = 0, urlaub = 0;
    if (abw) {
      const teil = abw.halb ? 0.5 : 1;
      if (abw.art === "urlaub") {
        if (abw.jeder_tag || this.arbeitstag(tag)) { urlaub = teil; gutschrift = teil * urlaubMinuten(r); }
      } else if (abw.art === "krank") gutschrift = teil * soll;
      else {
        // Ein Feiertag ohne Arbeit hat 0 Stunden, das Wochensoll bleibt: Ob Plus oder Minus, zeigt die Woche.
        // In Urlaub oder Krankheit bringt er die Stunden eines normalen Tages, damit die Woche voll ist.
        // Bei Arbeit mit Zuschlag fällt das Soll des Tages weg, dann sind alle Stunden Plus.
        const zuschlag = this.profil.feiertag_plus !== false;
        if (this.abwesend(tag, true)) gutschrift = zuschlag ? teil * soll : Math.min(teil * soll, Math.max(0, soll - arbeit));
        else if (zuschlag && dienste.length) soll -= teil * soll;
      }
    }
    const laeuft = dienste.some((d) => d.ende == null);
    // Abgeschaltet zählt es nirgends. Eingetragene Beträge bleiben gespeichert.
    if (!mitTrinkgeld(this.profil)) for (const d of dienste) d.trinkgeld = 0;
    // Geplanter Urlaub in der Zukunft. Ein halber Tag zählt auch nur mit dem halben Soll, die andere Hälfte wird ja noch gearbeitet.
    const geplant = tag > this.heute && !dienste.length && gutschrift > 0;
    if (geplant && abw.halb) soll /= 2;
    const erg = {
      tag, geplant, dienste, brutto, pause, arbeit, gutschrift, urlaub, soll, laeuft,
      abwesenheit: abw, art: abw?.art ?? null,
      ist: arbeit + gutschrift,
      saldo: arbeit + gutschrift - soll,
      trinkgeld: dienste.reduce((s, d) => s + d.trinkgeld, 0),
      // Heute zählt erst, wenn etwas fertig eingetragen ist und nichts mehr läuft.
      zaehlt: !laeuft && (tag < this.heute || (tag === this.heute && (dienste.length > 0 || gutschrift > 0))),
    };
    this._tage.set(tag, erg);
    return erg;
  }

  /** Summen bis heute. Mit geplant = true zählt auch künftiger Urlaub, wie ihn die Tageszeilen zeigen. */
  periode(von, bis, geplant = false) {
    const p = { von, bis, geplant: false, arbeit: 0, gutschrift: 0, pause: 0, soll: 0, sollGanz: 0, trinkgeld: 0, urlaub: 0, arbeitstage: 0, gestempelt: 0, laeuft: false };
    for (const t of tage(von, bis)) {
      const d = this.tag(t);
      p.sollGanz += d.geplant ? this.soll(t) : d.soll;
      p.trinkgeld += d.trinkgeld;
      p.urlaub += d.urlaub;
      if (d.laeuft) p.laeuft = true;
      if (d.dienste.length && t <= this.heute) p.gestempelt++; // Tage mit Stempelung, auch der laufende
      if (geplant && d.geplant) p.geplant = true;
      else if (!d.zaehlt) continue;
      p.arbeit += d.arbeit; p.gutschrift += d.gutschrift; p.pause += d.pause; p.soll += d.soll;
      if (d.dienste.length) p.arbeitstage++;
    }
    p.ist = p.arbeit + p.gutschrift;
    p.saldo = p.ist - p.soll;
    return p;
  }

  woche(tag, geplant) { const m = montag(tag); return this.periode(m, plusTage(m, 6), geplant); }
  monat(tag, geplant) { return this.periode(monatsErster(tag), monatsLetzter(tag), geplant); }
  jahr(j, geplant) { return this.periode(`${j}-01-01`, `${j}-12-31`, geplant); }

  /** Überstundenkonto seit Beginn, mit Startsaldo, bis heute oder bis zu einem früheren Tag. */
  konto(bis = this.heute) {
    let von = this.start;
    for (const t of this.dienste.keys()) if (t < von) von = t;
    for (const a of this.abwesenheiten) if (a.von < von) von = a.von;
    return this.profil.start_saldo + this.periode(von, bis).saldo;
  }

  urlaubsjahr(j) {
    const u = this.profil.urlaub, eigen = u.jahre[j];
    const e = { anspruch: eigen?.tage ?? u.tage, uebertrag: eigen?.uebertrag ?? 0, genommen: 0, geplant: 0 };
    for (const t of tage(`${j}-01-01`, `${j}-12-31`)) {
      const d = this.tag(t);
      if (t <= this.heute) e.genommen += d.urlaub; else e.geplant += d.urlaub;
    }
    e.gesamt = e.anspruch + e.uebertrag;
    e.rest = e.gesamt - e.genommen - e.geplant;
    const letzter = `${j}-12-31`;
    e.minutenJeTag = urlaubMinuten(this.regelung(this.heute < letzter ? this.heute : letzter));
    return e;
  }
}

// ---------- Anzeige und Eingabe ----------

export function dauer(min) {
  const m = Math.round(min), a = Math.abs(m);
  return `${m < 0 ? "−" : ""}${Math.floor(a / 60)}:${zwei(a % 60)}`;
}
export const saldoText = (min) => (Math.round(min) > 0 ? "+" : "") + dauer(min);
export const geld = (cent) => (cent / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
export const zahl = (n) => n.toLocaleString("de-DE", { maximumFractionDigits: 2 });

/** "7:30", "7,5" oder "7.5" in Minuten; mit Vorzeichen. Ungültig = NaN, leer = null. */
export function leseDauer(text) {
  const s = String(text ?? "").trim().replace("−", "-");
  if (!s) return null;
  let m = s.match(/^([+-]?)(\d+):([0-5]\d)$/);
  if (m) return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
  m = s.match(/^[+-]?\d+([.,]\d+)?$/);
  return m ? Math.round(Number(s.replace(",", ".")) * 60) : NaN;
}
/** "12,50", "12.50" oder "1.234,50" in Cent. Leer = 0, ungültig = NaN. */
export function leseGeld(text) {
  let s = String(text ?? "").replace(/[€\s]/g, "");
  if (!s) return 0;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, "");
  return /^\d+([.,]\d{1,2})?$/.test(s) ? Math.round(Number(s.replace(",", ".")) * 100) : NaN;
}
export function leseZahl(text) {
  const s = String(text ?? "").trim().replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
