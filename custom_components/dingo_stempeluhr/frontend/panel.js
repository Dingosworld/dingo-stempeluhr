import {
  Rechner, mitTrinkgeld, datum, dauer, geld, iso, kalenderwoche, leseDauer, leseGeld, leseZahl, monatsErster, monatsLetzter,
  arbeiteNoch, montag, personen, personKey, plusMonate, plusTage, saldoText, tagVon, tage, tageJeWoche, urlaubMinuten, vergessen, zahl,
} from "./calc.js";
import { CSS } from "./styles.js";
import { LAENDER, feiertage } from "./feiertage.js";
import { allesVonBis, excel, sicherung, speichern } from "./export.js";
import { pdf } from "./pdf.js";

const DOMAIN = "dingo_stempeluhr";
export const MERKER = `${DOMAIN}_job`;
export const JOB_GEWECHSELT = `${DOMAIN}-job`; // Seite und Karten zeigen denselben Job
const WT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const ARTEN = { urlaub: "Urlaub", krank: "Krank", feiertag: "Feiertag" };
const TABS = { uhr: "Stempeluhr", uebersicht: "Übersicht", urlaub: "Urlaub", backend: "Backend" };
const PAUSEN = [{ grenze: 240, ab: true, minuten: 15 }, { grenze: 360, ab: false, minuten: 30 }, { grenze: 540, ab: false, minuten: 45 }];

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = (opt) => { const f = new Intl.DateTimeFormat("de-DE", opt); return (s) => f.format(typeof s === "string" ? datum(s) : new Date(s * 1000)); };
const uhrzeit = fmt({ hour: "2-digit", minute: "2-digit" });
const kurz = fmt({ day: "2-digit", month: "2-digit" });
const voll = fmt({ day: "2-digit", month: "2-digit", year: "numeric" });
const lang = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const wtKurz = fmt({ weekday: "short" });
const monatName = fmt({ month: "long", year: "numeric" });
const monatKurz = fmt({ month: "short" });
const monatLang = fmt({ month: "long" });
const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${{
  menue: "M4 7h16M4 12h16M4 17h16", links: "M15 5l-7 7 7 7", rechts: "M9 5l7 7-7 7", plus: "M12 5v14M5 12h14", weg: "M6 6l12 12M18 6L6 18",
  unten: "M6 9l6 6 6-6", ok: "M5 12l5 5 9-10", rein: "M4 12h11M11 7l5 5-5 5M14 4h5v16h-5", laden: "M12 4v11M7 11l5 5 5-5M5 20h14", raus: "M9 12h11M16 7l5 5-5 5M10 4H4v16h6",
}[n]}"/></svg>`;
const saldo = (m) => `<span class="${Math.round(m) > 0 ? "plus" : Math.round(m) < 0 ? "minus" : ""}">${saldoText(m)}</span>`;
const eingabeDauer = (m) => (m == null ? "" : dauer(m).replace("−", "-"));
const spanne = (d) => `${uhrzeit(d.start)} bis ${d.ende == null ? "jetzt" : uhrzeit(d.ende)}`;
const tageText = (n) => `${zahl(n)} ${n === 1 ? "Tag" : "Tage"}`;
const zeitraum = (a) => (a.von === a.bis ? voll(a.von) : `${voll(a.von)} bis ${voll(a.bis)}`);

export class StempeluhrPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>${CSS}</style><div class="huelle"></div><dialog></dialog>`;
    this.seite = this.shadowRoot.querySelector(".huelle");
    this.dlg = this.shadowRoot.querySelector("dialog");
    this.tab = "uhr";
    this.sicht = "monat";
    this.bezug = iso(new Date());
    this.urlaubsJahr = new Date().getFullYear();

    this.seite.addEventListener("click", (e) => this.klick(e));
    this.dlg.addEventListener("click", (e) => this.klick(e));
    // Job-Auswahl: Escape oder Tippen daneben schließt sie.
    const wahlZu = () => { if (this.wahl) { this.wahl = false; this.zeichnen(); } };
    this.addEventListener("click", (e) => { if (!e.composedPath().some((x) => x.classList?.contains("jobwahl"))) wahlZu(); });
    this.seite.addEventListener("keydown", (e) => { if (e.key === "Escape") { wahlZu(); this.seite.querySelector("[data-act=wahl]")?.focus(); } });
    // Home Assistant hat Tastenkürzel auf Buchstaben, die sollen beim Tippen nicht auslösen.
    this.dlg.addEventListener("keydown", (e) => e.stopPropagation());
  }

  set hass(h) { this._hass = h; if (this.isConnected) this.abonnieren(); }
  get hass() { return this._hass; }
  set narrow(n) { if (this._narrow !== n) { this._narrow = n; this.zeichnen(); } }

  connectedCallback() {
    // Bei jedem Öffnen lesen: Die Karte gibt so ihren Job an die Seite weiter.
    try { this.jobId = localStorage.getItem(this.merker) || this.jobId; } catch { /* ohne Speicher: erster Job */ }
    this.zurueck = !!history.state?.stempeluhrZurueck; // nur wenn man von der Karte kommt
    if (this._hass) this.abonnieren();
    this.takt = setInterval(() => { if (!this.dlg.open) this.zeichnen(true); }, 15000);
    this.wach = () => { if (!document.hidden && !this.dlg.open) this.zeichnen(true); };
    document.addEventListener("visibilitychange", this.wach);
    this.andererJob = (e) => { if (e.detail.merker === this.merker && e.detail.id !== this.jobId) { this.jobId = e.detail.id; if (!this.dlg.open) this.zeichnen(); } };
    window.addEventListener(JOB_GEWECHSELT, this.andererJob);
    this.zeichnen();
  }

  disconnectedCallback() {
    clearInterval(this.takt);
    document.removeEventListener("visibilitychange", this.wach);
    window.removeEventListener(JOB_GEWECHSELT, this.andererJob);
    this.abo?.then((ab) => ab()).catch(() => {});
    this.abo = null;
  }

  abonnieren() {
    if (this.abo) return;
    this.abo = this._hass.connection.subscribeMessage((d) => {
      this.daten = d; this.ladefehler = null; this.zeichnen();
    }, { type: `${DOMAIN}/abonnieren` });
    this.abo.catch((e) => { this.ladefehler = e.message || "Keine Verbindung."; this.zeichnen(); });
  }

  aktion(aktion, daten) { return this._hass.callWS({ type: `${DOMAIN}/aktion`, aktion, daten }); }

  // Die Karten für einzelne Bereiche (karten.js) schränken Jobs ein und haben einen anderen Kopf.
  get merker() { return MERKER; }
  get jobs() { return this.daten.profile; }
  get tg() { return mitTrinkgeld(this.profil); }
  get profil() { return this.jobs.find((p) => p.id === this.jobId) || this.jobs[0]; }
  merken(id) {
    this.jobId = id;
    try { localStorage.setItem(this.merker, id); } catch { /* egal */ }
    window.dispatchEvent(new CustomEvent(JOB_GEWECHSELT, { detail: { merker: this.merker, id } }));
  }
  rechner(p = this.profil) { return new Rechner(this.daten, p); }

  // ---------- Seiten ----------

  kopfAnfang() {
    return (this._narrow ? `<button class="knopf rund" data-act="menue" aria-label="Seitenleiste öffnen">${icon("menue")}</button>` : "")
      + (this.zurueck ? `<button class="knopf zurueck" data-act="dashboard" aria-label="Zurück zum Dashboard">${icon("links")}<span>Zurück</span></button>` : "");
  }
  kopfReiter() {
    return `<nav class="tabs haupt" aria-label="Bereiche">${Object.entries(TABS).map(([k, n]) => `<button data-act="tab" data-arg="${k}"${k === this.tab ? ' aria-current="page"' : ""}>${n}</button>`).join("")}</nav>`;
  }
  ohneJobs() {
    return `<div class="start"><h1>Leg deinen ersten Job an.</h1>
        <p>Du brauchst nur einen Namen, deine Stunden und deine Urlaubstage. Alles lässt sich später ändern.</p>
        <button class="knopf haupt" data-act="job-neu">${icon("plus")}Job anlegen</button></div>`;
  }

  zeichnen(takt = false) {
    if (takt && !this.daten?.dienste.some((d) => d.ende == null) && this._tag === iso(new Date())) return;
    this._tag = iso(new Date());
    const menue = this.kopfAnfang();
    if (!this.daten) {
      this.seite.innerHTML = `<div class="kopf">${menue}</div><p class="leer">${this.ladefehler ? `Stempeluhr konnte nicht geladen werden: ${esc(this.ladefehler)}` : "Wird geladen…"}</p>`;
      return;
    }
    if (!this.jobs.length) {
      this.seite.innerHTML = `<div class="kopf">${menue}</div>${this.ohneJobs()}`;
      return;
    }
    const fokus = this.shadowRoot.activeElement?.dataset;
    const merk = fokus?.act && `[data-act="${fokus.act}"]${fokus.arg ? `[data-arg="${fokus.arg}"]` : ""}`;
    this.r = this.rechner();
    const laeuft = (p) => this.daten.dienste.some((d) => d.profil === p.id && d.ende == null);
    const punkt = (p) => `<i class="punkt ${laeuft(p) ? "ein" : ""}"></i>`, jobs = this.jobs, akt = this.profil;
    const gruppen = personen(jobs), mehrere = gruppen.length > 1;
    const andere = jobs.filter((p) => p !== akt && personKey(p.person) === personKey(akt.person) && laeuft(p)).map((p) => p.name);
    const unter = [(mehrere || !andere.length) && esc(akt.person), andere.length && `Auch eingestempelt: ${esc(andere.join(", "))}`].filter(Boolean).join(" · ");
    const eintrag = (p) => `<button class="job" data-act="job" data-arg="${p.id}" aria-pressed="${p === akt}">${punkt(p)}<span>${esc(p.name)}<small>${laeuft(p) ? "eingestempelt" : "ausgestempelt"}</small></span>${p === akt ? icon("ok") : ""}</button>`;
    this.seite.innerHTML = `
      <div class="kopf">${menue}
        ${this.kopfReiter()}
        ${jobs.length > 1 ? `<div class="jobwahl"><button class="job" data-act="wahl" aria-expanded="${!!this.wahl}" aria-label="${mehrere ? "Person und Job" : "Job"} wählen, jetzt ${esc(akt.name)}${mehrere ? `, ${esc(akt.person)}` : ""}">${punkt(akt)}<span>${esc(akt.name)}${unter ? `<small>${unter}</small>` : ""}</span>${icon("unten")}</button>
          ${this.wahl ? `<div class="jobliste">${gruppen.map((g) => `<div role="group" aria-label="${mehrere ? esc(g.name) : "Jobs"}">${mehrere ? `<h3>${esc(g.name)}</h3>` : ""}${g.jobs.map(eintrag).join("")}</div>`).join("")}</div>` : ""}</div>` : ""}
      </div>${{ uhr: () => this.seiteUhr(), uebersicht: () => this.seiteUebersicht(), urlaub: () => this.seiteUrlaub(), backend: () => this.seiteBackend() }[this.tab]()}`;

    if (merk) this.seite.querySelector(merk)?.focus({ preventScroll: true });
  }

  seiteUhr() {
    const r = this.r, h = r.tag(r.heute), offen = r.offen;
    const aktiv = offen ? r.tag(tagVon(offen.start)) : h;
    const frage = vergessen(r);
    const titel = offen ? "Im Dienst." : h.dienste.length ? "Feierabend." : h.art ? `${ARTEN[h.art]}.` : "Nicht im Dienst.";
    const satz = offen
      ? `Seit ${tagVon(offen.start) === r.heute ? "" : `${kurz(tagVon(offen.start))}, `}${uhrzeit(offen.start)} Uhr${aktiv.pause ? `, ${dauer(aktiv.pause)} Std. Pause abgezogen` : ""}`
      : h.dienste.length ? "Kommt noch ein Teildienst, stempelst du einfach wieder ein." : lang(r.heute);
    const w = r.woche(r.heute), m = r.monat(r.heute), jahr = Number(r.heute.slice(0, 4)), j = r.jahr(jahr), u = r.urlaubsjahr(jahr);
    const karte = (name, p) => `<div class="karte"><h3>${name}</h3><div class="gross">${saldo(p.saldo)} <small>Std.</small></div>
      <p class="neben">${dauer(p.ist)} von ${dauer(p.soll)} Std. bis jetzt</p>
      <div class="balken"><i style="width:${p.sollGanz ? Math.min(100, (p.ist / p.sollGanz) * 100) : 0}%"></i></div>
      <p class="neben">Soll insgesamt ${dauer(p.sollGanz)} Std.</p></div>`;
    return `
      <section class="hero"><div><h1>${titel}</h1><p>${satz}</p>
        <div class="uhr">${dauer(aktiv.arbeit)}<small>Std. ${offen && aktiv.tag !== r.heute ? `am ${kurz(aktiv.tag)}` : "heute"}</small></div></div>
        <button class="stempel${offen ? " ein" : ""}" data-act="stempeln"${offen ? ` style="--puls:-${Date.now() % 2400}ms"` : ""}>${icon(offen ? "raus" : "rein")}${offen ? "Ausstempeln" : "Einstempeln"}</button></section>
      ${frage ? `<div class="hinweis"><span>Hast du vergessen, dich auszustempeln? Du bist seit ${dauer((r.jetzt - offen.start) / 60)} Std. eingestempelt.</span><span class="paar"><button class="knopf" data-act="weiter" data-arg="${offen.id}">Ich arbeite noch</button><button class="knopf haupt" data-act="dienst" data-arg="${offen.id}">Ende eintragen</button></span></div>` : ""}
      ${aktiv.dienste.length ? `<div class="abschnitt"><h2>${aktiv.tag === r.heute ? "Heute" : lang(aktiv.tag)}</h2></div><div class="karte liste">${this.dienstZeilen(aktiv)}</div>` : ""}
      <div class="abschnitt"><h2>Überstunden</h2></div>
      <div class="gitter">${karte("Diese Woche", w)}${karte(monatLang(r.heute), m)}${karte(String(jahr), j)}
        <div class="karte"><h3>Stundenkonto gesamt</h3><div class="gross">${saldo(r.konto())} <small>Std.</small></div><p class="neben">Seit ${voll(r.start)}${this.profil.start_saldo ? `, inklusive Startsaldo ${saldoText(this.profil.start_saldo)}` : ""}</p></div></div>
      ${j.laeuft ? '<p class="neben">Der laufende Tag zählt hier erst, wenn du ausgestempelt hast.</p>' : ""}
      <div class="abschnitt"><h2>${this.tg ? "Arbeitstage, Urlaub und Trinkgeld" : "Arbeitstage und Urlaub"}</h2></div>
      <div class="gitter">
        <div class="karte"><h3>Arbeitstage ${jahr}</h3><div class="gross">${j.gestempelt} <small>${j.gestempelt === 1 ? "Tag" : "Tage"}</small></div><p class="neben">Tage, an denen du eingestempelt warst</p></div>
        <div class="karte"><h3>Resturlaub ${jahr}</h3><div class="gross">${zahl(u.rest)} <small>von ${zahl(u.gesamt)} ${u.gesamt === 1 ? "Tag" : "Tagen"}</small></div><p class="neben">Entspricht ${dauer(u.rest * u.minutenJeTag)} Std.</p></div>
        ${this.tg ? `<div class="karte"><h3>Trinkgeld ${monatLang(r.heute)}</h3><div class="gross">${geld(m.trinkgeld)}</div><p class="neben">Heute ${geld(h.trinkgeld)}, im Jahr ${geld(j.trinkgeld)}</p></div>` : ""}
      </div>`;
  }

  dienstZeilen(t) {
    const summe = this.r.regelung(t.tag).pausen_modus === "tag" && t.dienste.length > 1;
    return t.dienste.map((d) => `<button class="zeile" data-act="dienst" data-arg="${d.id}"><span class="mitte">${spanne(d)}
      <small>${summe && !d.eigen ? "Pause für den ganzen Tag gerechnet" : d.abzug ? `Pause ${dauer(Math.min(d.abzug, d.brutto))}${d.eigen ? " (selbst eingetragen)" : ""}` : "Keine Pause"}${d.trinkgeld ? `, Trinkgeld ${geld(d.trinkgeld)}` : ""}${d.notiz ? `<br>${esc(d.notiz)}` : ""}</small></span>
      <span class="re">${dauer(summe && !d.eigen ? d.brutto : Math.max(0, d.brutto - d.abzug))} Std.</span></button>`).join("")
      + (summe ? `<div class="zeile"><span class="mitte">Zusammen<small>Pause ${dauer(t.pause)}</small></span><span class="re">${dauer(t.arbeit)} Std.</span></div>` : "");
  }

  seiteUebersicht() {
    const r = this.r, b = this.bezug, s = this.sicht;
    const p = s === "woche" ? r.woche(b, true) : s === "monat" ? r.monat(b, true) : r.jahr(b.slice(0, 4), true);
    const kw = kalenderwoche(b);
    const titel = s === "woche" ? `KW ${kw.kw}, ${kurz(p.von)} bis ${kurz(p.bis)}` : s === "monat" ? monatName(b) : b.slice(0, 4);
    return `
      <div class="abschnitt" style="margin-top:0"><div class="tabs" role="group" aria-label="Zeitraum">${[["woche", "Woche"], ["monat", "Monat"], ["jahr", "Jahr"]].map(([k, n]) => `<button data-act="sicht" data-arg="${k}" aria-pressed="${k === s}">${n}</button>`).join("")}</div>
        <div class="wahl re"><button class="knopf rund" data-act="blaettern" data-arg="-1" aria-label="Zurück">${icon("links")}</button><b>${titel}</b><button class="knopf rund" data-act="blaettern" data-arg="1" aria-label="Weiter">${icon("rechts")}</button></div><span class="paar"><button class="knopf" data-act="excel">${icon("laden")}Excel</button><button class="knopf" data-act="pdf">${icon("laden")}PDF</button></span></div>
      ${this.kennzahlen(p)}
      <div class="karte" style="margin-top:12px">${this.diagramm(p)}</div>
      <div class="karte" style="margin-top:12px">${s === "jahr" ? this.tabelleJahr(p) : this.tabelleTage(p)}</div>`;
  }

  kennzahlen(p) {
    return `<div class="gitter">
      <div class="karte"><h3>${Math.round(p.saldo) < 0 ? "Minusstunden" : "Überstunden"}</h3><div class="gross">${saldo(p.saldo)} <small>Std.</small></div><p class="neben">Soll ${dauer(p.soll)} Std.${Math.round(p.sollGanz) !== Math.round(p.soll) ? ` bis jetzt${p.geplant ? " mit geplantem Urlaub" : ""}, ${dauer(p.sollGanz)} insgesamt` : ""}</p></div>
      ${this.sicht === "jahr" ? `<div class="karte"><h3>Arbeitstage</h3><div class="gross">${p.gestempelt} <small>${p.gestempelt === 1 ? "Tag" : "Tage"}</small></div><p class="neben">Tage, an denen du eingestempelt warst</p></div>` : ""}
      <div class="karte"><h3>Gearbeitet</h3><div class="gross">${dauer(p.arbeit)} <small>Std.</small></div><p class="neben">An ${p.arbeitstage} ${p.arbeitstage === 1 ? "Tag" : "Tagen"}, ${dauer(p.pause)} Std. Pause</p></div>
      <div class="karte"><h3>Urlaub, Krank</h3><div class="gross">${dauer(p.gutschrift)} <small>Std.</small></div><p class="neben">${tageText(p.urlaub)} Urlaub im Zeitraum</p></div>
      ${this.tg ? `<div class="karte"><h3>Trinkgeld</h3><div class="gross">${geld(p.trinkgeld)}</div>${p.arbeitstage && p.trinkgeld ? `<p class="neben">${geld(p.trinkgeld / p.arbeitstage)} pro Arbeitstag</p>` : ""}</div>` : ""}</div>
      ${p.laeuft ? '<p class="neben">Der laufende Dienst zählt erst, wenn du ausgestempelt hast.</p>' : ""}`;
  }

  diagramm(p) {
    const r = this.r, jahr = this.sicht === "jahr";
    const punkte = jahr
      ? Array.from({ length: 12 }, (_, i) => { const t = `${p.von.slice(0, 4)}-${String(i + 1).padStart(2, "0")}-01`; const m = r.monat(t, true); return { ...m, soll: m.sollGanz, t, name: monatName(t), x: monatKurz(t).slice(0, 3), act: "monat" }; })
      : [...tage(p.von, p.bis)].map((t, i) => { const d = r.tag(t); const z = d.zaehlt || d.geplant; return { arbeit: z ? d.arbeit : 0, gutschrift: z ? d.gutschrift : 0, soll: d.soll, t, name: lang(t), x: this.sicht === "woche" ? WT[i] : i === 0 || (i + 1) % 5 === 0 ? i + 1 : "", act: "tag" }; });
    const max = Math.max(60, ...punkte.map((x) => Math.max(x.arbeit + x.gutschrift, x.soll))) / 60;
    const schritt = [1, 2, 4, 5, 10, 20, 25, 50, 100, 200, 500].find((x) => max / x <= 4) || 1000;
    const oben = Math.ceil(max / schritt) * schritt;
    const h = (m) => (m / 60 / oben) * 100;
    const n = punkte.length;
    return `<div class="legende"><span><i style="background:var(--arbeit)"></i>Gearbeitet</span><span><i style="background:var(--gut)"></i>Urlaub, Krank</span><span><i class="strich"></i>Soll</span></div>
      <div class="plot">${Array.from({ length: oben / schritt + 1 }, (_, i) => `<div class="raster" style="bottom:${((i * schritt) / oben) * 100}%"><span>${i * schritt} h</span></div>`).join("")}
      <div class="saeulen">${punkte.map((x, i) => `<button class="saeule ${i < n / 4 ? "li" : i >= n * 0.75 ? "r" : ""}" data-act="${x.act}" data-arg="${x.t}" aria-label="${x.name}: gearbeitet ${dauer(x.arbeit)}, gutgeschrieben ${dauer(x.gutschrift)}, Soll ${dauer(x.soll)} Stunden">
        <span class="st">${x.gutschrift > 0 ? `<i style="height:${h(x.gutschrift)}%;background:var(--gut)"></i>` : ""}${x.arbeit > 0 ? `<i style="height:${h(x.arbeit)}%;background:var(--arbeit)"></i>` : ""}</span>
        ${x.soll ? `<span class="soll" style="bottom:${h(x.soll)}%"></span>` : ""}<span class="xl">${x.x}</span>
        <span class="tip"><b>${x.name}</b><br>Gearbeitet ${dauer(x.arbeit)}<br>${x.gutschrift ? `Gutgeschrieben ${dauer(x.gutschrift)}<br>` : ""}Soll ${dauer(x.soll)}</span></button>`).join("")}</div></div>`;
  }

  tabelleTage(p) {
    const r = this.r, tg = (x, el) => this.spalteTrinkgeld(x, el);
    let html = "";
    for (const t of tage(p.von, p.bis)) {
      const d = r.tag(t), leer = !d.dienste.length && !d.gutschrift && !d.urlaub && !(d.art === "feiertag" && t <= r.heute);
      const zeiten = d.dienste.map((x) => esc(spanne(x))).join("<br>");
      const art = d.art && (d.art !== "urlaub" || d.urlaub) ? (d.abwesenheit.auto ? d.abwesenheit.notiz : ARTEN[d.art]) + (d.abwesenheit.halb ? " (halber Tag)" : "") : "";
      const unten = [d.pause && `Pause ${dauer(d.pause)}`, d.trinkgeld && `Trinkgeld ${geld(d.trinkgeld)}`].filter(Boolean).join(", ");
      html += `<tr data-act="tag" data-arg="${t}" class="${t === r.heute ? "heute" : ""} ${leer ? "frei" : ""}"><td><button class="link" data-act="tag" data-arg="${t}">${wtKurz(t).replace(".", "")} ${kurz(t)}</button></td>
        <td class="l">${[zeiten, art].filter(Boolean).join("<br>")}${unten ? `<small class="schmal">${unten}</small>` : ""}</td>
        <td class="breit-nur">${d.pause ? dauer(d.pause) : ""}</td><td>${leer ? "" : dauer(d.ist)}</td><td class="breit-nur">${d.soll ? dauer(d.soll) : ""}</td>
        <td>${(d.zaehlt || d.geplant) && !(leer && !d.soll) ? saldo(d.saldo) : d.laeuft ? "läuft" : ""}</td>${tg(d.trinkgeld ? geld(d.trinkgeld) : "")}</tr>`;
      if (this.sicht === "monat" && (datum(t).getDay() === 0 || t === p.bis)) {
        const w = r.woche(t, true);
        html += `<tr class="kw" data-act="woche" data-arg="${t}"><td><button class="link" data-act="woche" data-arg="${t}">KW ${kalenderwoche(t).kw}</button></td><td class="l">ganze Woche</td><td class="breit-nur">${dauer(w.pause)}</td><td>${dauer(w.ist)}</td><td class="breit-nur">${dauer(w.soll)}</td><td>${saldo(w.saldo)}</td>${tg(geld(w.trinkgeld))}</tr>`;
      }
    }
    return `<table><thead><tr><th>Tag</th><th class="l">Zeiten</th><th class="breit-nur">Pause</th><th>Stunden</th><th class="breit-nur">Soll</th><th>+/−</th>${tg("Trinkgeld", "th")}</tr></thead><tbody>${html}</tbody>
      <tfoot><tr><td>${this.sicht === "monat" ? "Monat" : "Woche"}</td><td></td><td class="breit-nur">${dauer(p.pause)}</td><td>${dauer(p.ist)}</td><td class="breit-nur">${dauer(p.soll)}</td><td>${saldo(p.saldo)}</td>${tg(geld(p.trinkgeld))}</tr></tfoot></table>`;
  }

  spalteTrinkgeld(inhalt, el = "td") { return this.tg ? `<${el} class="breit-nur">${inhalt}</${el}>` : ""; }

  tabelleJahr(p) {
    const r = this.r, j = p.von.slice(0, 4), tg = (x, el) => this.spalteTrinkgeld(x, el);
    const zeile = (act, arg, name, sub, x) => {
      const leer = !x.ist && !x.soll && !x.trinkgeld;
      return `<tr data-act="${act}" data-arg="${arg}" class="${leer ? "frei" : ""} ${x.von <= r.heute && r.heute <= x.bis ? "heute" : ""}"><td><button class="link" data-act="${act}" data-arg="${arg}">${name}</button>${sub ? `<small>${sub}</small>` : ""}${x.trinkgeld ? `<small class="schmal">Trinkgeld ${geld(x.trinkgeld)}</small>` : ""}</td>
        <td>${leer ? "" : dauer(x.ist)}</td><td>${leer ? "" : dauer(x.soll)}</td><td>${leer ? "" : saldo(x.saldo)}</td><td class="breit-nur">${x.urlaub ? tageText(x.urlaub) : ""}</td>${tg(x.trinkgeld ? geld(x.trinkgeld) : "")}</tr>`;
    };
    const kopf = (n) => `<thead><tr><th>${n}</th><th>Stunden</th><th>Soll</th><th>+/−</th><th class="breit-nur">Urlaub</th>${tg("Trinkgeld", "th")}</tr></thead>`;
    const monate = Array.from({ length: 12 }, (_, i) => { const t = `${j}-${String(i + 1).padStart(2, "0")}-01`; return zeile("monat", t, monatLang(t), "", r.monat(t, true)); }).join("");
    let wochen = "";
    for (let t = montag(`${j}-01-04`); kalenderwoche(t).jahr === Number(j); t = plusTage(t, 7)) {
      const w = r.woche(t, true);
      if (w.ist || w.soll || w.trinkgeld) wochen += zeile("woche", t, `KW ${kalenderwoche(t).kw}`, `${kurz(w.von)} bis ${kurz(w.bis)}`, w);
    }
    return `<table>${kopf("Monat")}<tbody>${monate}</tbody><tfoot><tr><td>${j}</td><td>${dauer(p.ist)}</td><td>${dauer(p.soll)}</td><td>${saldo(p.saldo)}</td><td class="breit-nur">${tageText(p.urlaub)}</td>${tg(geld(p.trinkgeld))}</tr></tfoot></table>
      ${wochen ? `<div class="abschnitt"><h2>Wochen</h2></div><table>${kopf("Woche")}<tbody>${wochen}</tbody></table>` : ""}`;
  }

  seiteUrlaub() {
    const r = this.r, j = this.urlaubsJahr, u = r.urlaubsjahr(j), std = (t) => `${dauer(t * u.minutenJeTag)} Std.`;
    const liste = r.abwesenheiten.filter((a) => a.von.slice(0, 4) <= j && a.bis.slice(0, 4) >= j).slice().reverse();
    return `
      <div class="abschnitt" style="margin-top:0"><button class="knopf haupt" data-act="abw-neu">${icon("plus")}Urlaub eintragen</button>
        <div class="wahl re"><button class="knopf rund" data-act="ujahr" data-arg="-1" aria-label="Jahr zurück">${icon("links")}</button><b>${j}</b><button class="knopf rund" data-act="ujahr" data-arg="1" aria-label="Jahr weiter">${icon("rechts")}</button></div></div>
      <div class="gitter">
        <div class="karte"><h3>Noch frei</h3><div class="gross">${zahl(u.rest)} <small>${u.rest === 1 ? "Tag" : "Tage"}</small></div><p class="neben">${std(u.rest)}</p></div>
        <div class="karte"><h3>Anspruch</h3><div class="gross">${zahl(u.gesamt)} <small>${u.gesamt === 1 ? "Tag" : "Tage"}</small></div><p class="neben">${std(u.gesamt)}${u.uebertrag ? `, davon ${tageText(u.uebertrag)} aus dem Vorjahr` : ""}</p></div>
        <div class="karte"><h3>Genommen</h3><div class="gross">${zahl(u.genommen)} <small>${u.genommen === 1 ? "Tag" : "Tage"}</small></div><p class="neben">${std(u.genommen)}</p></div>
        <div class="karte"><h3>Geplant</h3><div class="gross">${zahl(u.geplant)} <small>${u.geplant === 1 ? "Tag" : "Tage"}</small></div><p class="neben">${std(u.geplant)}</p></div></div>
      <p class="neben">Ein Urlaubstag zählt ${dauer(u.minutenJeTag)} Std. Anspruch und Stunden änderst du im Backend.</p>
      <div class="abschnitt"><h2>Einträge ${j}</h2></div>
      <div class="karte liste">${liste.map((a) => {
        const zusatz = [a.halb && "halbe Tage", a.jeder_tag && a.art === "urlaub" && "jeder Kalendertag zählt", esc(a.notiz)].filter(Boolean).join(", ");
        return `<button class="zeile" data-act="abw" data-arg="${a.id}"><span class="mitte">${zeitraum(a)}<small>${ARTEN[a.art]}${zusatz ? `, ${zusatz}` : ""}</small></span><span class="re">${a.art === "urlaub" ? tageText(this.abwUmfang(a).urlaub) : a.art === "feiertag" ? "frei" : `${dauer(this.abwUmfang(a).gutschrift)} Std.`}</span></button>`;
      }).join("") || `<p class="leer">Für ${j} ist noch nichts eingetragen.</p>`}</div>
      <div class="abschnitt"><h2>Gesetzliche Feiertage ${j}</h2><button class="knopf re" data-act="job-edit" data-arg="${this.profil.id}">${this.profil.feiertage ? "Ändern" : "Bundesland wählen"}</button></div>
      ${this.profil.feiertage ? `<p class="neben" style="margin-bottom:12px">${LAENDER[this.profil.feiertage]}. Sie zählen von selbst, du musst nichts eintragen.</p>
      <div class="karte liste">${[...feiertage(this.profil.feiertage, j)].map(([t, name]) => { const d = r.tag(t); return `<button class="zeile" data-act="tag" data-arg="${t}"><span class="mitte">${name}<small>${lang(t)}</small></span><span class="re">${d.abwesenheit?.auto && !d.dienste.length ? (d.gutschrift ? `${dauer(d.gutschrift)} Std.` : "frei") : ""}</span></button>`; }).join("")}</div>`
        : '<p class="neben">Wähle einmal dein Bundesland, dann zählen die Feiertage jedes Jahr von selbst.</p>'}`;
  }

  /** Was ein (auch noch nicht gespeicherter) Eintrag bringt, inklusive Vorrang von Feiertag und Krankheit. */
  abwUmfang(a) {
    const andere = this.daten.abwesenheiten.filter((x) => x.id !== a.id);
    const r = new Rechner({ dienste: this.daten.dienste, abwesenheiten: [...andere, { ...a, profil: this.profil.id }] }, this.profil);
    let urlaub = 0, gutschrift = 0;
    for (const t of tage(a.von, a.bis)) { const d = r.tag(t); if (d.art === a.art) { urlaub += d.urlaub; gutschrift += d.gutschrift; } }
    return { urlaub, gutschrift };
  }

  seiteBackend() {
    const r = this.r, p = this.profil, b = this.bezug, von = monatsErster(b), bis = monatsLetzter(b);
    const dienste = [...tage(von, bis)].flatMap((t) => r.dienste.get(t) || []).reverse();
    const pausen = (x) => x.pausen.map((y) => `${y.minuten} Min. ${y.ab ? "ab" : "nach"} ${zahl(y.grenze / 60)} Std.`).join(", ") || "keine";
    const jahr = Number(r.heute.slice(0, 4));
    return `
      <div class="gitter breit">
        <section class="karte"><div class="abschnitt" style="margin:0 0 6px"><h2>Arbeitszeiten</h2><button class="knopf re" data-act="dienst-neu">${icon("plus")}Nachtragen</button></div>
          <div class="wahl"><button class="knopf rund" data-act="bmonat" data-arg="-1" aria-label="Monat zurück">${icon("links")}</button><b>${monatName(b)}</b><button class="knopf rund" data-act="bmonat" data-arg="1" aria-label="Monat weiter">${icon("rechts")}</button></div>
          <div class="liste" style="margin-top:8px">${dienste.map((d) => `<button class="zeile" data-act="dienst" data-arg="${d.id}"><span class="mitte">${wtKurz(d.start).replace(".", "")} ${kurz(d.start)}, ${spanne(d)}${(this.tg && d.trinkgeld) || d.notiz ? `<small>${[this.tg && d.trinkgeld && `Trinkgeld ${geld(d.trinkgeld)}`, esc(d.notiz)].filter(Boolean).join(", ")}</small>` : ""}</span><span class="re">Ändern</span></button>`).join("") || '<p class="leer">In diesem Monat gibt es noch keine Zeiten.</p>'}</div></section>
        <div style="display:grid;gap:12px;min-width:0">
          <section class="karte"><div class="abschnitt" style="margin:0 0 6px"><h2>Stunden und Pausen</h2><button class="knopf re" data-act="regel-neu">${icon("plus")}Neue Regelung</button></div>
            <div class="liste">${p.regelungen.map((x, i) => `<button class="zeile" data-act="regel" data-arg="${i}"><span class="mitte">${dauer(x.minuten)} Std. pro ${x.basis === "woche" ? "Woche" : "Monat"}<small>Ab ${voll(x.ab)}, ${x.je_woche ? `${tageText(x.je_woche)} pro Woche, wechselnd` : x.tage.map((t) => WT[t]).join(" ")}<br>Pausen: ${pausen(x)}, ${x.pausen_modus === "tag" ? "ganzer Tag zusammen" : "je Dienst"}<br>Urlaubstag: ${dauer(urlaubMinuten(x))} Std.</small></span><span class="re">Ändern</span></button>`).reverse().join("")}</div></section>
          <section class="karte"><h2>Urlaubsanspruch</h2><div class="liste">
            <button class="zeile" data-act="anspruch"><span class="mitte">${tageText(p.urlaub.tage)} pro Jahr<small>Gilt für alle Jahre ohne eigenen Eintrag</small></span><span class="re">Ändern</span></button>
            ${[...new Set([String(jahr), String(jahr + 1), ...Object.keys(p.urlaub.jahre)])].sort().reverse().map((k) => { const e = p.urlaub.jahre[k]; return `<button class="zeile" data-act="anspruch" data-arg="${k}"><span class="mitte">${k}<small>${tageText(e?.tage ?? p.urlaub.tage)}${e?.uebertrag ? `, dazu ${tageText(e.uebertrag)} aus dem Vorjahr` : ""}</small></span><span class="re">Ändern</span></button>`; }).join("")}</div></section>
          <section class="karte"><div class="abschnitt" style="margin:0 0 6px"><h2>Personen und Jobs</h2><button class="knopf re" data-act="job-neu">${icon("plus")}Neuer Job</button></div>
            <div class="liste">${personen(this.jobs).flatMap((g) => g.jobs).map((x) => `<button class="zeile" data-act="job-edit" data-arg="${x.id}"><span class="mitte">${esc(x.name)}<small>${[esc(x.person), x.geteilt ? "für alle Benutzer sichtbar" : "nur für dich sichtbar", !mitTrinkgeld(x) && "ohne Trinkgeld", x.feiertage && `Feiertage ${LAENDER[x.feiertage]}`, x.start_saldo && `Startsaldo ${saldoText(x.start_saldo)}`, x.ende && `endet am ${voll(x.ende)}`].filter(Boolean).join(", ")}</small></span><span class="re">Ändern</span></button>`).join("")}</div></section>
          <section class="karte"><h2>Export und Sicherung</h2>
            <p class="neben">Excel und PDF enthalten eine Übersicht und jeden Monat einzeln, für ${esc(p.name)}${p.person ? ` (${esc(p.person)})` : ""}. Einen einzelnen Monat, zum Beispiel für den Chef, speicherst du unter Übersicht.</p>
            <div class="fuss" style="justify-content:flex-start;margin-top:12px"><button class="knopf" data-act="excel" data-arg="alles">${icon("laden")}Alles als Excel</button><button class="knopf" data-act="pdf" data-arg="alles">${icon("laden")}Alles als PDF</button></div>
            <p class="neben" style="margin-top:18px">Die Sicherungsdatei enthält alle deine Jobs und lässt sich hier wieder einspielen. Zusätzlich stecken alle Zeiten in jeder Sicherung von Home Assistant.</p>
            <div class="fuss" style="justify-content:flex-start;margin-top:12px"><button class="knopf" data-act="sichern">${icon("laden")}Sicherung speichern</button><button class="knopf" data-act="zurueck">Wiederherstellen</button></div></section>
          ${this.daten.version ? `<p class="neben version" style="text-align:center">Dingo Stempeluhr, Version ${esc(this.daten.version)}</p>` : ""}
        </div></div>`;
  }

  // ---------- Klicks ----------

  async klick(e) {
    const el = e.composedPath().find((x) => x.dataset?.act);
    if (!el) return;
    const { act, arg } = el.dataset;
    const gehe = (o) => { Object.assign(this, o); this.zeichnen(); };
    const seitenanfang = () => this.seite.scrollIntoView({ block: "start" });
    switch (act) {
      case "menue": this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true })); break;
      case "dashboard": history.back(); break;
      case "tab": gehe({ tab: arg }); break;
      case "job": this.merken(arg); gehe({ wahl: false }); break;
      case "wahl": gehe({ wahl: !this.wahl }); break;
      case "weiter": arbeiteNoch(arg); this.zeichnen(); break;
      case "sicht": gehe({ sicht: arg }); break;
      case "blaettern": {
        const n = Number(arg), b = this.bezug;
        gehe({ bezug: this.sicht === "woche" ? plusTage(b, 7 * n) : plusMonate(b, this.sicht === "monat" ? n : 12 * n) }); break;
      }
      case "bmonat": gehe({ bezug: plusMonate(this.bezug, Number(arg)) }); break;
      case "ujahr": gehe({ urlaubsJahr: this.urlaubsJahr + Number(arg) }); break;
      case "monat": gehe({ tab: "uebersicht", sicht: "monat", bezug: arg }); seitenanfang(); break;
      case "woche": gehe({ tab: "uebersicht", sicht: "woche", bezug: arg }); seitenanfang(); break;
      case "stempeln": this.stempeln(el); break;
      case "tag": this.dialogTag(arg); break;
      case "excel": case "pdf": this.dialogExport(act, arg); break;
      case "export-los": this.exportieren(...this.exportWas, arg === "mit"); this.dlg.close(); break;
      case "sichern": speichern(sicherung(this.daten), `Stempeluhr-Sicherung ${iso(new Date())}.json`); break;
      case "zurueck": this.dialogZurueck(); break;
      case "dienst": this.dialogDienst(this.daten.dienste.find((d) => d.id === arg)); break;
      case "dienst-neu": this.dialogDienst(null, arg); break;
      case "abw": this.dialogAbwesenheit(this.daten.abwesenheiten.find((a) => a.id === arg)); break;
      case "abw-neu": this.dialogAbwesenheit(null, arg); break;
      case "regel": this.dialogRegelung(Number(arg)); break;
      case "regel-neu": this.dialogRegelung(-1); break;
      case "anspruch": this.dialogAnspruch(arg); break;
      case "job-neu": this.dialogJob(null); break;
      case "job-edit": this.dialogJob(this.daten.profile.find((p) => p.id === arg)); break;
      case "zu": this.dlg.close(); break;
      case "notiz": this.dialogNotiz(arg); break;
      case "p-plus": this.dlg.querySelector(".pregeln").insertAdjacentHTML("beforeend", this.pausenZeile({ grenze: null, ab: true, minuten: null })); break;
      case "p-weg": el.closest(".pregel").remove(); break;
    }
  }

  async stempeln(el) {
    const p = this.profil, raus = !!this.r.offen;
    el.disabled = true;
    try {
      const { id } = await this.aktion(raus ? "ausstempeln" : "einstempeln", { profil: p.id });
      if (raus) { if (mitTrinkgeld(p)) this.dialogTrinkgeld(id); else this.dialogNotiz(id); }
    } catch (f) {
      this.dialog({ titel: "Das hat nicht geklappt", html: `<p>${esc(f.message || "Keine Verbindung zu Home Assistant.")}</p>`, zu: "Schließen" });
    } finally { this.zeichnen(); }
  }

  /** art: "excel" oder "pdf". alles: der ganze Job statt des gezeigten Zeitraums. */
  dialogExport(art, alles) {
    if (!this.tg) { this.exportieren(art, alles, false); return; } // nichts auszuwählen
    this.exportWas = [art, alles];
    this.dialog({
      titel: art === "pdf" ? "PDF speichern" : "Excel-Datei speichern",
      html: `<p class="hilfe">Jeder Monat steht auf ${art === "pdf" ? "einer eigenen Seite" : "einem eigenen Blatt"}, vom 1. bis zum letzten Tag. Darunter siehst du die Summe und deine Plus- oder Minusstunden.</p>
        <div class="zwei"><button type="button" class="knopf haupt" data-act="export-los" data-arg="mit">Mit Trinkgeld</button><button type="button" class="knopf haupt" data-act="export-los" data-arg="ohne">Ohne Trinkgeld</button></div>`,
    });
  }

  exportieren(art, alles, trinkgeld) {
    const r = this.rechner(), b = this.bezug, kw = kalenderwoche(b);
    const [von, bis, titel] = alles ? [...allesVonBis(r), "Gesamt"]
      : this.sicht === "woche" ? [montag(b), plusTage(montag(b), 6), `${kw.jahr} KW ${kw.kw}`]
        : this.sicht === "monat" ? [monatsErster(b), monatsLetzter(b), monatName(b)] : [`${b.slice(0, 4)}-01-01`, `${b.slice(0, 4)}-12-31`, b.slice(0, 4)];
    const wer = personen(this.daten.profile).length > 1 && this.profil.person ? `${this.profil.person} ` : "";
    speichern((art === "pdf" ? pdf : excel)(r, von, bis, titel, { trinkgeld, woche: !alles && this.sicht === "woche" }), `Stempeluhr ${wer}${this.profil.name} ${titel}${trinkgeld || !this.tg ? "" : " ohne Trinkgeld"}.${art === "pdf" ? "pdf" : "xlsx"}`);
  }

  // ---------- Dialoge ----------

  /** speichern(form) schickt die Daten; wirft es einen Fehler, bleibt der Dialog mit Meldung offen. */
  dialog({ titel, html, ok, zu = "Abbrechen", zuAct = "zu", zuArg = "", speichern, loeschen, eingabe }) {
    const d = this.dlg;
    d.innerHTML = `<h2>${titel}</h2><form novalidate>${html}<p class="fehler" role="alert"></p>
      <div class="fuss">${loeschen ? '<button type="button" class="knopf weg" data-weg>Löschen</button>' : ""}<button type="button" class="knopf" data-act="${zuAct}" data-arg="${zuArg}">${zu}</button>${ok ? `<button class="knopf haupt">${ok}</button>` : ""}</div></form>`;
    const form = d.querySelector("form"), fehler = d.querySelector(".fehler");
    const lauf = async (f) => {
      const knoepfe = form.querySelectorAll(".fuss button");
      fehler.textContent = "";
      knoepfe.forEach((k) => { k.disabled = true; });
      try { await f(); if (form.isConnected) d.close(); } catch (x) { fehler.textContent = x.message || "Keine Verbindung zu Home Assistant."; fehler.scrollIntoView({ block: "nearest" }); } finally { knoepfe.forEach((k) => { k.disabled = false; }); }
    };
    form.addEventListener("submit", (e) => { e.preventDefault(); if (speichern) lauf(() => speichern(form.elements)); });
    if (eingabe) { form.addEventListener("input", (e) => eingabe(form.elements, e.target)); eingabe(form.elements, null); }
    const weg = d.querySelector("[data-weg]");
    weg?.addEventListener("click", () => {
      if (!weg.dataset.sicher) { weg.dataset.sicher = "1"; weg.textContent = loeschen.frage; return; }
      lauf(loeschen.tun);
    });
    if (!d.open) d.showModal(); else d.querySelector("[autofocus]")?.focus();
    d.scrollTop = 0;
  }

  dialogTrinkgeld(id) {
    const d = this.daten.dienste.find((x) => x.id === id);
    if (!d) return;
    const t = this.r.tag(tagVon(d.start));
    const bisher = t.trinkgeld - d.trinkgeld;
    this.dialog({
      titel: "Feierabend. Wie viel Trinkgeld?",
      html: `<p class="vorschau">${spanne(d)}, heute insgesamt ${dauer(t.arbeit)} Std.</p>
        <label>Trinkgeld in Euro<input name="tg" inputmode="decimal" autocomplete="off" placeholder="0,00" autofocus></label>
        ${bisher ? `<p class="hilfe">Aus früheren Diensten an diesem Tag: ${geld(bisher)}. Das hier kommt dazu.</p>` : ""}`,
      ok: "Speichern", zu: "Kein Trinkgeld", zuAct: "notiz", zuArg: id,
      speichern: async (f) => {
        await this.aktion("dienst_speichern", { ...d, trinkgeld: this.pruef(leseGeld(f.tg.value), "Trinkgeld bitte als Betrag eingeben, zum Beispiel 12,50.") });
        if (this.dlg.open) this.dialogNotiz(id);
      },
    });
  }

  /** Zweite Frage nach dem Ausstempeln. Die Notiz gehört zum Dienst. */
  dialogNotiz(id) {
    const d = this.daten.dienste.find((x) => x.id === id);
    if (!d) { this.dlg.close(); return; }
    this.dialog({
      titel: "Möchtest du etwas notieren?",
      html: `<p class="vorschau">${spanne(d)}${this.tg && d.trinkgeld ? `, Trinkgeld ${geld(d.trinkgeld)}` : ""}</p>
        <label>Notiz zum Dienst<input name="notiz" maxlength="300" autocomplete="off" value="${esc(d.notiz)}" autofocus></label>`,
      ok: "Speichern", zu: "Keine Notiz",
      speichern: (f) => this.aktion("dienst_speichern", { ...d, notiz: f.notiz.value }),
    });
  }

  dialogTag(t) {
    const d = this.r.tag(t), a = d.abwesenheit;
    this.dialog({
      titel: lang(t), zu: "Schließen",
      html: `<div class="liste">${this.dienstZeilen(d)}${a?.auto ? `<div class="zeile"><span class="mitte">${a.notiz}<small>Gesetzlicher Feiertag</small></span><span class="re">${d.gutschrift ? `${dauer(d.gutschrift)} Std.` : d.dienste.length ? "" : "frei"}</span></div>` : a ? `<button type="button" class="zeile" data-act="abw" data-arg="${a.id}"><span class="mitte">${ARTEN[a.art]}<small>${zeitraum(a)}</small></span><span class="re">${a.art !== "feiertag" || d.gutschrift ? `${dauer(d.gutschrift)} Std.` : d.dienste.length ? "" : "frei"}</span></button>` : ""}${!d.dienste.length && !a ? '<p class="leer">Nichts eingetragen.</p>' : ""}</div>
        ${d.soll || d.ist ? `<p class="vorschau">${dauer(d.ist)} Std. bei ${dauer(d.soll)} Std. Soll${d.zaehlt || d.geplant ? `, ${saldo(d.saldo)}` : ""}${d.trinkgeld ? `<br>Trinkgeld ${geld(d.trinkgeld)}` : ""}</p>` : ""}
        <div class="fuss" style="justify-content:flex-start">${t <= this.r.heute ? `<button type="button" class="knopf" data-act="dienst-neu" data-arg="${t}">${icon("plus")}Dienst</button>` : ""}<button type="button" class="knopf" data-act="abw-neu" data-arg="${t}">${icon("plus")}Urlaub oder Krank</button></div>`,
    });
    // Zeilen im Dialog dürfen das Formular nicht abschicken.
    this.dlg.querySelectorAll(".zeile").forEach((z) => { if (z.tagName === "BUTTON") z.type = "button"; });
  }

  pruef(wert, text) { if (wert === "" || Number.isNaN(wert)) throw new Error(text); return wert; }

  dialogDienst(d, tag) {
    const t = d ? tagVon(d.start) : tag || (monatsErster(this.bezug) === monatsErster(this.r.heute) ? this.r.heute : this.bezug);
    const bis = d?.ende != null ? tagVon(d.ende) : t;
    const profil = this.profil.id;
    const lese = (f) => {
      const punkt = (dt, z) => { const [h, m] = z.split(":").map(Number), x = datum(dt); x.setHours(h, m, 0, 0); return x.getTime() / 1000; };
      if (!f.von.value || !f.vonz.value) return null;
      const start = punkt(f.von.value, f.vonz.value);
      if (!f.bisz.value) return { start, ende: null };
      let ende = punkt(f.bis.value || f.von.value, f.bisz.value);
      // Ende früher als Beginn am selben Tag: Nachtdienst bis zum Folgetag.
      if (ende < start && (f.bis.value || f.von.value) === f.von.value) ende = punkt(plusTage(f.von.value, 1), f.bisz.value);
      return { start, ende };
    };
    let vorher = t;
    this.dialog({
      titel: d ? "Dienst ändern" : "Dienst nachtragen",
      html: `<div class="zwei"><label>Beginn am<input type="date" name="von" value="${t}"></label><label>um<input type="time" name="vonz" value="${d ? uhrzeit(d.start) : ""}"></label></div>
        <div class="zwei"><label>Ende am<input type="date" name="bis" value="${bis}"></label><label>um<input type="time" name="bisz" value="${d?.ende != null ? uhrzeit(d.ende) : ""}"></label></div>
        <div class="${this.tg ? "zwei" : ""}"><label>Pause (leer = nach Regel)<input name="pause" autocomplete="off" placeholder="0:30" value="${eingabeDauer(d?.pause)}"></label>
        ${this.tg ? `<label>Trinkgeld in Euro<input name="tg" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${d?.trinkgeld ? (d.trinkgeld / 100).toFixed(2).replace(".", ",") : ""}"></label>` : ""}</div>
        <label>Notiz<input name="notiz" maxlength="300" value="${esc(d?.notiz)}"></label><p class="vorschau"></p>`,
      ok: "Speichern",
      eingabe: (f, ziel) => {
        if (ziel?.name === "von") { if (f.bis.value === vorher) f.bis.value = f.von.value; vorher = f.von.value; }
        const z = lese(f), p = leseDauer(f.pause.value);
        let text = "Trag Beginn und Ende ein.";
        if (z && z.ende == null && d && d.ende == null) text = "Ohne Ende läuft der Dienst weiter.";
        else if (z?.ende > z?.start) {
          const probe = new Rechner({ dienste: [{ id: "x", profil, start: z.start, ende: z.ende, pause: Number.isNaN(p) ? null : p, trinkgeld: 0 }], abwesenheiten: [] }, this.profil).tag(f.von.value);
          text = `${dauer(probe.arbeit)} Std. nach ${dauer(probe.pause)} Std. Pause${tagVon(z.ende) !== f.von.value ? `, endet am ${kurz(z.ende)}` : ""}`;
        }
        this.dlg.querySelector(".vorschau").textContent = text;
      },
      speichern: (f) => {
        const z = lese(f);
        if (!z) throw new Error("Bitte Beginn eintragen.");
        if (z.ende == null && !(d && d.ende == null)) throw new Error("Bitte Ende eintragen.");
        return this.aktion("dienst_speichern", {
          ...(d ? { id: d.id } : { profil }), ...z,
          pause: this.pruef(leseDauer(f.pause.value), "Pause bitte als 0:30 oder 0,5 eingeben."),
          trinkgeld: f.tg ? this.pruef(leseGeld(f.tg.value), "Trinkgeld bitte als Betrag eingeben, zum Beispiel 12,50.") : d?.trinkgeld ?? 0, notiz: f.notiz.value,
        });
      },
      loeschen: d && { frage: "Wirklich löschen?", tun: () => this.aktion("dienst_loeschen", { id: d.id }) },
    });
  }

  dialogAbwesenheit(a, tag) {
    const t = tag || this.r.heute;
    const e = a || { art: "urlaub", von: t, bis: t, jeder_tag: false, halb: false, notiz: "" };
    const lese = (f) => ({ ...(a ? { id: a.id } : { profil: this.profil.id }), art: f.art.value, von: f.von.value, bis: f.bis.value, jeder_tag: f.jeder.checked, halb: f.halb.checked, notiz: f.notiz.value });
    this.dialog({
      titel: a ? "Eintrag ändern" : "Urlaub oder Ausfall eintragen",
      html: `<label>Art<select name="art">${Object.entries(ARTEN).map(([k, n]) => `<option value="${k}"${k === e.art ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        <div class="zwei"><label>Von<input type="date" name="von" value="${e.von}"></label><label>Bis<input type="date" name="bis" value="${e.bis}"></label></div>
        <label class="haken"><input type="checkbox" name="halb"${e.halb ? " checked" : ""}>Nur halbe Tage</label>
        <label class="haken" data-u><input type="checkbox" name="jeder"${e.jeder_tag ? " checked" : ""}>Jeden Kalendertag als Urlaubstag zählen</label>
        <label>Notiz<input name="notiz" maxlength="300" value="${esc(e.notiz)}"></label><p class="vorschau"></p>`,
      ok: "Speichern",
      eingabe: (f, ziel) => {
        if (ziel?.name === "von" && f.von.value && f.bis.value < f.von.value) f.bis.value = f.von.value;
        const x = lese(f), v = this.dlg.querySelector(".vorschau");
        this.dlg.querySelector("[data-u]").style.display = x.art === "urlaub" ? "" : "none";
        if (!x.von || !x.bis || x.bis < x.von || plusTage(x.von, 366) < x.bis) { v.textContent = "Wähl einen Zeitraum von höchstens einem Jahr."; return; }
        const u = this.abwUmfang({ id: "neu", ...x });
        v.textContent = x.art === "urlaub" ? `${tageText(u.urlaub)} Urlaub, das sind ${dauer(u.gutschrift)} Std.` : x.art === "feiertag" ? "Ohne Arbeit zählt der Feiertag 0 Stunden. Dein Wochensoll bleibt gleich." : `${dauer(u.gutschrift)} Std. werden gutgeschrieben.`;
        const jw = this.r.regelung(x.von).je_woche;
        if (jw && x.art !== "feiertag" && !(x.art === "urlaub" && x.jeder_tag)) v.textContent += ` Pro Woche zählen höchstens ${tageText(jw)}, gearbeitete eingerechnet.`;
      },
      speichern: (f) => this.aktion("abwesenheit_speichern", lese(f)),
      loeschen: a && { frage: "Wirklich löschen?", tun: () => this.aktion("abwesenheit_loeschen", { id: a.id }) },
    });
  }

  // Felder für Stunden, Arbeitstage und Urlaubstag (Job anlegen und Regelung ändern)
  stundenFelder(r) {
    return `<div class="zwei"><label>Stunden<input name="std" autocomplete="off" placeholder="40" value="${eingabeDauer(r.minuten)}"></label>
      <label>pro<select name="basis"><option value="woche">Woche</option><option value="monat"${r.basis === "monat" ? " selected" : ""}>Monat</option></select></label></div>
      <label>Freie Tage<select name="frei"><option value="">Immer dieselben</option><option value="1"${r.je_woche ? " selected" : ""}>Wechselnde freie Tage</option></select></label>
      <div class="feld" data-wechselnd><label>Arbeitstage pro Woche<select name="jw">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option${n === tageJeWoche(r) ? " selected" : ""}>${n}</option>`).join("")}</select></label>
      <span class="hilfe">Jeder Wochentag kann Arbeitstag sein, auch Samstag und Sonntag. Ein Minus gibt es erst, wenn die Woche nicht mehr zu schaffen ist. Am besten gilt das ab einem Montag.</span></div>
      <div class="feld" data-fest>Übliche Arbeitstage<div class="wtage">${WT.map((n, i) => `<label><input type="checkbox" name="wt" value="${i}" aria-label="${n}"${r.tage.includes(i) ? " checked" : ""}><span>${n}</span></label>`).join("")}</div>
      <span class="hilfe">Auf diese Tage verteilt sich das Soll, und nur sie zählen als Urlaubstage.</span></div>
      <label>Stunden pro Urlaubstag (leer = automatisch)<input name="ustd" autocomplete="off" value="${eingabeDauer(r.urlaub_minuten)}"></label>`;
  }

  leseStunden(f) {
    return {
      basis: f.basis.value,
      minuten: this.pruef(leseDauer(f.std.value) ?? NaN, "Bitte Stunden eingeben, zum Beispiel 38,5 oder 38:30."),
      tage: [...f.wt].filter((x) => x.checked).map((x) => Number(x.value)),
      je_woche: f.frei.value ? Number(f.jw.value) : null,
      urlaub_minuten: this.pruef(leseDauer(f.ustd.value), "Stunden pro Urlaubstag bitte als 8 oder 7:45 eingeben."),
    };
  }

  autoUrlaub(f) {
    let r;
    this.dlg.querySelector("[data-wechselnd]").style.display = f.frei.value ? "" : "none";
    this.dlg.querySelector("[data-fest]").style.display = f.frei.value ? "none" : "";
    try { r = this.leseStunden(f); } catch { r = null; }
    const klar = r && tageJeWoche(r) > 0;
    f.ustd.placeholder = klar ? dauer(urlaubMinuten({ ...r, urlaub_minuten: null })) : "";
    return klar ? urlaubMinuten(r) : null;
  }

  pausenZeile(p) {
    return `<div class="pregel"><select data-p="ab" aria-label="Grenze gilt"><option value="1">ab</option><option value=""${p.ab ? "" : " selected"}>nach</option></select>
      <input data-p="grenze" aria-label="Arbeitsstunden" autocomplete="off" placeholder="6:00" value="${eingabeDauer(p.grenze)}">
      <input data-p="minuten" aria-label="Pause in Minuten" inputmode="numeric" autocomplete="off" placeholder="30" value="${p.minuten ?? ""}">
      <button type="button" class="knopf rund" data-act="p-weg" aria-label="Pausenregel entfernen">${icon("weg")}</button></div>`;
  }

  profilOhne() { const { eigen, ...p } = this.profil; return structuredClone(p); }

  dialogRegelung(i) {
    const p = this.profil, neu = i < 0, r = p.regelungen[neu ? p.regelungen.length - 1 : i];
    const andere = p.regelungen.filter((_, k) => k !== i);
    this.dialog({
      titel: neu ? "Neue Regelung" : "Stunden und Pausen ändern",
      html: `<label>Gültig ab<input type="date" name="ab" value="${neu ? this.r.heute : r.ab}"></label>
        <p class="hilfe">${neu ? "Alles vor diesem Tag bleibt, wie es ist." : "Die Änderung rechnet alle Tage neu, für die diese Regelung gilt. Hat sich dein Vertrag geändert, leg lieber eine neue Regelung an."}</p>
        ${this.stundenFelder(r)}
        <div class="feld">Pausen, die automatisch abgezogen werden<div class="pregel pkopf"><span></span><span>Std. Arbeit</span><span>Min. Pause</span><span></span></div>
          <div class="pregeln" style="display:grid;gap:8px">${r.pausen.map((x) => this.pausenZeile(x)).join("")}</div>
          <button type="button" class="knopf" style="justify-self:start;margin-top:4px" data-act="p-plus">${icon("plus")}Pausenregel</button></div>
        <label>Pause beim Teildienst<select name="modus"><option value="dienst">Jeder Dienst zählt für sich</option><option value="tag"${r.pausen_modus === "tag" ? " selected" : ""}>Ganzer Tag zusammen</option></select></label>`,
      ok: "Speichern", eingabe: (f) => this.autoUrlaub(f),
      speichern: (f) => {
        const pausen = [...this.dlg.querySelectorAll(".pregeln .pregel")].map((z) => {
          const v = (n) => z.querySelector(`[data-p=${n}]`).value;
          return { ab: v("ab") === "1", grenze: this.pruef(leseDauer(v("grenze")) ?? NaN, "Bitte bei jeder Pausenregel die Stunden eintragen."), minuten: this.pruef(leseZahl(v("minuten")), "Bitte bei jeder Pausenregel die Minuten eintragen.") };
        });
        return this.aktion("profil_speichern", { ...this.profilOhne(), regelungen: [...andere, { ...this.leseStunden(f), ab: f.ab.value, pausen, pausen_modus: f.modus.value }] });
      },
      loeschen: !neu && andere.length > 0 && { frage: "Regelung wirklich löschen?", tun: () => this.aktion("profil_speichern", { ...this.profilOhne(), regelungen: andere }) },
    });
  }

  dialogAnspruch(jahr) {
    const u = this.profil.urlaub, e = jahr && u.jahre[jahr];
    const std = urlaubMinuten(this.r.regelung(this.r.heute));
    this.dialog({
      titel: jahr ? `Urlaubsanspruch ${jahr}` : "Urlaubstage pro Jahr",
      html: `<label>Urlaubstage${jahr ? ` in ${jahr}` : " pro Jahr"}<input name="tage" inputmode="decimal" autocomplete="off" value="${zahl(e?.tage ?? u.tage)}"></label>
        ${jahr ? `<label>Resturlaub aus dem Vorjahr<input name="rest" autocomplete="off" value="${zahl(e?.uebertrag ?? 0)}"></label>` : ""}<p class="vorschau"></p>`,
      ok: "Speichern",
      eingabe: (f) => { const n = leseZahl(f.tage.value) + (jahr ? leseZahl(f.rest.value) : 0); this.dlg.querySelector(".vorschau").textContent = Number.isNaN(n) ? "Trag die Tage als Zahl ein." : `${tageText(n)} sind ${dauer(n * std)} Std. bei ${dauer(std)} Std. pro Tag.`; },
      speichern: (f) => {
        const p = this.profilOhne(), t = this.pruef(leseZahl(f.tage.value), "Bitte Urlaubstage als Zahl eingeben.");
        if (jahr) p.urlaub.jahre[jahr] = { tage: t, uebertrag: this.pruef(leseZahl(f.rest.value), "Bitte Resturlaub als Zahl eingeben.") };
        else p.urlaub.tage = t;
        return this.aktion("profil_speichern", p);
      },
      loeschen: e && { frage: "Zurück zum Standard?", tun: () => { const p = this.profilOhne(); delete p.urlaub.jahre[jahr]; return this.aktion("profil_speichern", p); } },
    });
  }

  dialogZurueck() {
    let datei = null;
    this.dialog({
      titel: "Sicherung wiederherstellen",
      html: `<label>Sicherungsdatei<input type="file" name="datei" accept=".json,application/json"></label><div class="vorschau">Wähl eine Datei, die du hier gespeichert hast.</div>`,
      ok: "Wiederherstellen",
      eingabe: async (f, ziel) => {
        if (ziel?.name !== "datei") return;
        const v = this.dlg.querySelector(".vorschau");
        datei = null;
        try {
          const d = JSON.parse(await f.datei.files[0].text());
          if (d.art !== DOMAIN || !Array.isArray(d.profile) || !Array.isArray(d.dienste)) throw new Error();
          datei = d;
          v.innerHTML = `Stand vom ${d.erstellt ? esc(new Date(d.erstellt).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })) : "unbekannt"}<br>${d.profile.map((p) => {
            const da = this.daten.profile.find((x) => x.id === p.id && x.eigen);
            return `<b>${esc(p.name)}</b>: ${d.dienste.filter((x) => x.profil === p.id).length} Dienste, ${da ? `<span class="minus">ersetzt den jetzigen Stand mit ${this.daten.dienste.filter((x) => x.profil === p.id).length} Diensten</span>` : "wird neu angelegt"}`;
          }).join("<br>")}`;
        } catch { v.textContent = "Das ist keine Sicherung der Stempeluhr."; }
      },
      speichern: () => { if (!datei) throw new Error("Bitte zuerst eine Sicherungsdatei wählen."); return this.aktion("wiederherstellen", datei); },
    });
  }

  dialogJob(p) {
    const saldoFeld = `<label>Startsaldo in Stunden<input name="saldo" autocomplete="off" placeholder="0:00" value="${p?.start_saldo ? eingabeDauer(p.start_saldo) : ""}"></label>`;
    const eigen = !p || p.eigen;
    this.dialog({
      titel: p ? "Job ändern" : "Neuer Job",
      html: `<div class="zwei"><label>Name des Jobs<input name="name" maxlength="40" autocomplete="off" placeholder="Restaurant" value="${esc(p?.name)}"></label>
        <label>Person<input name="person" list="personen" maxlength="40" autocomplete="off" value="${esc(p ? p.person : this.profil?.person || this.festePerson || this._hass.user?.name)}"></label></div>
        <datalist id="personen">${personen(this.daten.profile).map((g) => `<option value="${esc(g.name)}">`).join("")}</datalist>
        ${p ? "" : '<p class="hilfe">Für eine weitere Person trägst du hier einfach ihren Namen ein.</p>'}
        ${p ? `<div class="zwei">${saldoFeld}<label>Job endet am<input type="date" name="ende" value="${p.ende || ""}"></label></div>`
          : `${this.stundenFelder({ minuten: null, basis: "woche", tage: [0, 1, 2, 3, 4], urlaub_minuten: null })}
            <label>Urlaubstage pro Jahr<input name="utage" inputmode="decimal" autocomplete="off" placeholder="28"></label><p class="vorschau"></p>
            <div class="zwei"><label>Stunden zählen ab<input type="date" name="ab" value="${iso(new Date())}"></label>${saldoFeld}</div>`}
        <p class="hilfe">Startsaldo: Über- oder Minusstunden, die du schon mitbringst, zum Beispiel 12:30 oder -4.</p>
        <label class="haken"><input type="checkbox" name="trinkgeld"${!p || mitTrinkgeld(p) ? " checked" : ""}>Trinkgeld erfassen</label>
        <p class="hilfe">Ohne Haken wird in diesem Job nirgends nach Trinkgeld gefragt und keins angezeigt.${p ? " Schon eingetragene Beträge bleiben gespeichert." : ""}</p>
        <label>Gesetzliche Feiertage<select name="land"><option value="">Nicht automatisch</option>${Object.entries(LAENDER).map(([k, n]) => `<option value="${k}"${k === (p || this.profil)?.feiertage ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        <p class="hilfe">Sie werden für jedes Jahr berechnet. Ein Feiertag ohne Arbeit zählt 0 Stunden. Dein Wochensoll bleibt gleich: Arbeitest du in der Woche weniger, gibt es Minus, arbeitest du mehr, gibt es Plus.</p>
        <label class="haken"><input type="checkbox" name="plus"${p?.feiertag_plus === false ? "" : " checked"}>Arbeit am Feiertag zählt zusätzlich als Plus</label>
        <p class="hilfe">Nur wichtig, wenn du am Feiertag arbeitest: Mit Haken sind diese Stunden immer Plus. Ohne Haken zählt er wie ein normaler Arbeitstag.</p>
        ${p ? '<p class="vorschau"></p>' : ""}
        ${eigen ? `<label class="haken"><input type="checkbox" name="geteilt"${p?.geteilt ? " checked" : ""}>Für alle Benutzer in Home Assistant sichtbar und änderbar</label>` : ""}`,
      ok: p ? "Speichern" : "Job anlegen",
      eingabe: p ? (f) => {
        // Rückwirkend: zeigen, was sich am Stundenkonto ändert, bevor gespeichert wird.
        const vor = new Rechner(this.daten, p).konto(), nach = new Rechner(this.daten, { ...p, feiertage: f.land.value || null, feiertag_plus: f.plus.checked }).konto();
        this.dlg.querySelector(".vorschau").innerHTML = Math.round(vor) === Math.round(nach) ? "" : `Durch die Feiertage seit Jobbeginn ändert sich das Stundenkonto von ${saldo(vor)} auf ${saldo(nach)} Std.`;
      } : (f) => {
        const std = this.autoUrlaub(f), n = leseZahl(f.utage.value);
        this.dlg.querySelector(".vorschau").textContent = std == null ? "Trag deine Stunden ein, dann siehst du, was ein Urlaubstag zählt." : `Ein Urlaubstag zählt ${dauer(std)} Std.${Number.isNaN(n) ? "" : ` ${tageText(n)} sind ${dauer(n * std)} Std.`}`;
      },
      speichern: async (f) => {
        const basis = { name: f.name.value, person: f.person.value, start_saldo: this.pruef(leseDauer(f.saldo.value), "Startsaldo bitte als 12:30 oder -4 eingeben.") ?? 0, trinkgeld: f.trinkgeld.checked, feiertage: f.land.value || null, feiertag_plus: f.plus.checked, geteilt: eigen ? f.geteilt.checked : p.geteilt };
        if (p) { const { eigen: _, ...alt } = structuredClone(p); await this.aktion("profil_speichern", { ...alt, ...basis, ende: f.ende.value || null }); return; }
        const { id } = await this.aktion("profil_speichern", {
          ...basis, ende: null,
          regelungen: [{ ...this.leseStunden(f), ab: f.ab.value, pausen: PAUSEN, pausen_modus: "dienst" }],
          urlaub: { tage: this.pruef(leseZahl(f.utage.value), "Bitte Urlaubstage pro Jahr eingeben."), jahre: {} },
        });
        this.merken(id);
        this.zeichnen();
      },
      loeschen: p?.eigen && { frage: "Job mit allen Zeiten löschen?", tun: () => this.aktion("profil_loeschen", { id: p.id }) },
    });
  }
}

if (!customElements.get("dingo-stempeluhr-panel")) customElements.define("dingo-stempeluhr-panel", StempeluhrPanel);
