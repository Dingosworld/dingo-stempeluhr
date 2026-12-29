// Dashboard-Karte im Stil von Dingo Home Guard: custom:dingo-stempeluhr-card
import "./karten.js"; // Übersicht, Urlaub und Backend als eigene Karten
import { Rechner, mitTrinkgeld, arbeiteNoch, datum, dauer, geld, iso, leseGeld, personen, personKey, plusTage, saldoText, tagVon, vergessen, zahl } from "./calc.js";

const DOMAIN = "dingo_stempeluhr";
const MERKER = `${DOMAIN}_job`; // derselbe gewählte Job wie auf der Seite Stempeluhr
const JOB_GEWECHSELT = `${DOMAIN}-job`;
const LOGO = new URL("../icon.png", import.meta.url).pathname; // /dingo_stempeluhr/icon.png
const SEITE = "/stempeluhr";
// Die Farbe sagt nur eins: eingestempelt (Mint) oder ausgestempelt (Hellblau).
const FARBEN = { ein: "#7FD1AE", aus: "#7FB8E6", gold: "#E8B04B" };
const ARTEN = { urlaub: ["Urlaub", "mdi:palm-tree"], krank: ["Krank", "mdi:medical-bag"], feiertag: ["Feiertag", "mdi:party-popper"] };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const uhr = (sek) => new Date(sek * 1000).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
const klasse = (m) => (Math.round(m) > 0 ? "ok" : Math.round(m) < 0 ? "mi" : "");

let bekannt = null; // zuletzt geladene Jobs, für die Karteneinstellungen
/** Jobs für die Einstellungen: von einer offenen Karte oder frisch geladen, notfalls leer (dann tippt man den Namen). */
function vorhandeneJobs() {
  const verbindung = document.querySelector("home-assistant")?.hass?.connection;
  if (bekannt || !verbindung) return Promise.resolve(bekannt || []);
  return new Promise((fertig) => {
    let ab;
    const ende = (liste) => { fertig(liste); ab?.then((f) => f()).catch(() => {}); };
    setTimeout(() => ende([]), 2000);
    ab = verbindung.subscribeMessage((d) => setTimeout(() => ende(d.profile)), { type: `${DOMAIN}/abonnieren` });
    ab.catch(() => fertig([]));
  });
}

class DingoStempeluhrCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._trinkgeld = null; // { id, wert }: erste Frage nach dem Ausstempeln
    this._notiz = null; // { id, wert }: zweite Frage, nach dem Trinkgeld
    this._fehler = "";
    this._offen = false;
    this._wahl = false; // Job-Auswahl aufgeklappt
    this._ende = null; // eingetippte Uhrzeit bei "Ausstempeln vergessen?"
    this._sperre = false;
    this.shadowRoot.addEventListener("click", (e) => this._klick(e));
    this.shadowRoot.addEventListener("input", (e) => {
      if (e.target.id === "tg" && this._trinkgeld) this._trinkgeld.wert = e.target.value;
      if (e.target.id === "notiz" && this._notiz) this._notiz.wert = e.target.value;
      if (e.target.id === "ende") this._ende = e.target.value;
    });
    this.shadowRoot.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this._wahl) { this._wahl = false; this._zeichnen(); this.shadowRoot.querySelector("[data-a=wahl]")?.focus(); return; }
      if (e.target.tagName !== "INPUT") return;
      e.stopPropagation(); // Tastenkürzel von Home Assistant
      if (e.key === "Enter") { if (e.target.id === "tg") this._trinkgeldSpeichern(); else if (e.target.id === "notiz") this._notizSpeichern(); else this._endeSpeichern(); }
    });
    // Tippen neben die Auswahl schließt sie wieder.
    this._daneben = (e) => { if (this._wahl && !e.composedPath().some((x) => x.classList?.contains("jobwahl"))) { this._wahl = false; this._zeichnen(); } };
  }

  static getStubConfig() { return {}; }

  /** Einstellungen der Karte. Personen und Jobs stehen zur Auswahl, sobald eine Karte Daten geladen hat. */
  static async getConfigForm() {
    const profile = await vorhandeneJobs(), namen = (liste) => [...new Map(liste.filter(Boolean).map((n) => [personKey(n), n.trim()])).values()];
    const auswahl = (options) => ({ select: { mode: "dropdown", custom_value: true, options: options.map((n) => ({ value: n, label: n })) } });
    return {
      schema: [
        { name: "person", selector: auswahl(namen(profile.map((p) => p.person))) },
        { name: "job", selector: auswahl(namen(profile.map((p) => p.name))) },
        { name: "name", selector: { text: {} } },
        { name: "show_logo", default: true, selector: { boolean: {} } },
        { name: "show_open", default: true, selector: { boolean: {} } },
      ],
      computeLabel: (s) => ({ person: "Person", job: "Job", name: "Titel", show_logo: "Logo anzeigen", show_open: "Knopf „Öffnen“ anzeigen" })[s.name],
      computeHelper: (s) => ({ person: "Leer lassen, um die Person auf der Karte zu wählen.", job: "Leer lassen, um den Job auf der Karte zu wählen.", show_open: "Ausschalten, wenn Übersicht, Urlaub und Backend als eigene Karten auf dem Dashboard liegen." })[s.name],
    };
  }

  setConfig(config) { this._config = { ...config }; this._zeichnen(); }
  getCardSize() { return 6; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }

  set hass(h) { this._hass = h; if (this.isConnected) this._abonnieren(); }

  connectedCallback() {
    if (this._hass) this._abonnieren();
    this._takt = setInterval(() => {
      if (this._ladefehler) { this._abo = null; this._abonnieren(); return; }
      if (this.shadowRoot.activeElement?.tagName === "INPUT") return; // beim Tippen nicht neu zeichnen
      if (this._daten?.dienste.some((d) => d.ende == null) || this._tag !== iso(new Date())) this._zeichnen();
    }, 15000);
    this._wach = () => { if (!document.hidden) this._zeichnen(); };
    document.addEventListener("visibilitychange", this._wach);
    document.addEventListener("click", this._daneben);
    // Eine andere Karte hat den Job gewechselt.
    this._andererJob = (e) => { if (e.detail.merker === this._merker) this._jobWechseln(e.detail.id); };
    window.addEventListener(JOB_GEWECHSELT, this._andererJob);
    this._zeichnen();
  }

  disconnectedCallback() {
    clearInterval(this._takt);
    document.removeEventListener("visibilitychange", this._wach);
    document.removeEventListener("click", this._daneben);
    window.removeEventListener(JOB_GEWECHSELT, this._andererJob);
    this._abo?.then((ab) => ab()).catch(() => {});
    this._abo = null;
  }

  _abonnieren() {
    if (this._abo || !this._hass) return;
    this._abo = this._hass.connection.subscribeMessage((d) => {
      this._daten = d; bekannt = d.profile; this._ladefehler = false; this._zeichnen();
    }, { type: `${DOMAIN}/abonnieren` });
    this._abo.then(() => { this._ladefehler = false; }, () => { this._ladefehler = true; this._zeichnen(); });
  }

  get _jobs() {
    const wer = personKey(this._config.person), fest = personKey(this._config.job);
    return (this._daten?.profile || []).filter((p) => (!wer || personKey(p.person) === wer) && (!fest || personKey(p.name) === fest));
  }

  /** Eine Karte mit fester Person merkt sich ihren Job getrennt, damit sie andere Karten nicht umschaltet. */
  get _merker() { const wer = personKey(this._config.person); return wer ? `${MERKER}_${wer}` : MERKER; }

  get _job() {
    let id = this._jobId;
    try { id = localStorage.getItem(this._merker) || id; } catch { /* ohne Speicher */ }
    return this._jobs.find((p) => p.id === id) || this._jobs[0];
  }

  _aktion(aktion, daten) { return this._hass.callWS({ type: `${DOMAIN}/aktion`, aktion, daten }); }

  _jobWechseln(id) {
    this._jobId = id; this._trinkgeld = null; this._notiz = null; this._fehler = ""; this._wahl = false; this._ende = null;
    this._zeichnen();
  }

  // ------------------------------------------------------------------ Klicks
  _klick(e) {
    const el = e.target.closest?.("[data-a]");
    if (!el) return;
    e.stopPropagation();
    const { a, id } = el.dataset;
    if (a === "stempeln") this._stempeln();
    else if (a === "wahl") { this._wahl = !this._wahl; this._zeichnen(); }
    else if (a === "ende") this._endeSpeichern();
    else if (a === "weiter") { arbeiteNoch(id); this._ende = null; this._fehler = ""; this._zeichnen(); }
    else if (a === "job") {
      try { localStorage.setItem(this._merker, id); } catch { /* egal */ }
      this._jobWechseln(id);
      window.dispatchEvent(new CustomEvent(JOB_GEWECHSELT, { detail: { merker: this._merker, id } }));
    } else if (a === "liste") { this._offen = !this._offen; this._zeichnen(); }
    else if (a === "tg-ja") this._trinkgeldSpeichern();
    else if (a === "tg-nein") this._notizFragen();
    else if (a === "notiz-ja") this._notizSpeichern();
    else if (a === "notiz-nein") { this._notiz = null; this._fehler = ""; this._zeichnen(); }
    else if (a === "seite") {
      try { if (id) localStorage.setItem(MERKER, id); } catch { /* Seite öffnet dann den ersten Job */ }
      history.pushState({ stempeluhrZurueck: true }, "", SEITE); // die Seite zeigt damit ihren Zurück-Knopf
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
    }
  }

  async _stempeln() {
    if (this._sperre) return;
    const job = this._gezeigt; // immer der Job, der gerade zu sehen ist
    const raus = this._daten.dienste.some((d) => d.profil === job.id && d.ende == null);
    this._sperre = true;
    this._fehler = "";
    try {
      const { id } = await this._aktion(raus ? "ausstempeln" : "einstempeln", { profil: job.id });
      this._fragen(raus ? id : null);
    } catch (f) { this._fehler = f.message || "Keine Verbindung zu Home Assistant."; }
    this._zeichnen();
    this._frageFokus();
    // Ein versehentlicher Doppeltipp soll nicht gleich wieder umstempeln.
    setTimeout(() => { this._sperre = false; }, 1200);
  }

  /** Nach dem Ausstempeln erst Trinkgeld, dann Notiz. Ohne Trinkgeld im Job gleich die Notiz. */
  _fragen(id) {
    const tg = mitTrinkgeld(this._gezeigt);
    this._trinkgeld = id && tg ? { id, wert: "" } : null;
    this._notiz = id && !tg ? { id, wert: "" } : null;
  }
  _frageFokus() { if (this._trinkgeld || this._notiz) this.shadowRoot.getElementById(this._trinkgeld ? "tg" : "notiz")?.focus({ preventScroll: true }); }

  /** Vergessenes Ausstempeln mit der eingetippten Uhrzeit nachholen. */
  async _endeSpeichern() {
    const d = this._daten.dienste.find((x) => x.profil === this._gezeigt.id && x.ende == null);
    const [h, m] = (this._ende || "").split(":").map(Number);
    if (!d) return;
    if (!this._ende || Number.isNaN(m)) this._fehler = "Bitte die Uhrzeit eintragen, zu der du aufgehört hast.";
    else {
      const um = (tag) => { const x = datum(tag); x.setHours(h, m, 0, 0); return x.getTime() / 1000; };
      let ende = um(tagVon(d.start));
      if (ende <= d.start) ende = um(plusTage(tagVon(d.start), 1)); // nach Mitternacht
      try {
        const { id } = await this._aktion("dienst_speichern", { ...d, ende });
        this._ende = null; this._fehler = ""; this._fragen(id);
      } catch (f) { this._fehler = f.message || "Keine Verbindung zu Home Assistant."; }
    }
    this._zeichnen();
    this._frageFokus();
  }

  async _trinkgeldSpeichern() {
    const t = this._trinkgeld, d = this._daten.dienste.find((x) => x.id === t?.id);
    const cent = leseGeld(t?.wert);
    if (Number.isNaN(cent)) this._fehler = "Bitte einen Betrag eingeben, zum Beispiel 12,50.";
    else {
      try {
        if (d && cent) await this._aktion("dienst_speichern", { ...d, trinkgeld: cent });
        if (this._trinkgeld === t) this._notizFragen(); // nicht, wenn inzwischen der Job gewechselt wurde
        return;
      } catch (f) { this._fehler = f.message || "Keine Verbindung zu Home Assistant."; }
    }
    this._zeichnen();
  }

  _notizFragen() {
    this._notiz = { id: this._trinkgeld.id, wert: "" };
    this._trinkgeld = null; this._fehler = "";
    this._zeichnen();
    this.shadowRoot.getElementById("notiz")?.focus({ preventScroll: true });
  }

  async _notizSpeichern() {
    const n = this._notiz, d = this._daten.dienste.find((x) => x.id === n?.id);
    try {
      if (d && n.wert.trim()) await this._aktion("dienst_speichern", { ...d, notiz: n.wert });
      if (this._notiz === n) this._notiz = null;
      this._fehler = "";
    } catch (f) { this._fehler = f.message || "Keine Verbindung zu Home Assistant."; }
    this._zeichnen();
  }

  // ------------------------------------------------------------------ Anzeige
  _rahmen(farbe, pill, inhalt) {
    const titel = this._config.name || ["Stempeluhr", this._config.person?.trim()].filter(Boolean).join(" ");
    const logo = this._config.show_logo === false ? "" : `<img class="logo" src="${LOGO}" alt="">`;
    const aktiv = this.shadowRoot.activeElement;
    const merk = aktiv?.id ? `#${aktiv.id}` : aktiv?.dataset.a ? `[data-a="${aktiv.dataset.a}"]${aktiv.dataset.id ? `[data-id="${aktiv.dataset.id}"]` : ""}` : "";
    const stelle = merk === "#tg" || merk === "#notiz" ? aktiv.selectionStart : null;
    this.shadowRoot.innerHTML = `<style>${CSS}</style>
      <ha-card style="--accent:${farbe};--gold:${FARBEN.gold}">
        <div class="hero"><div class="brand">${logo}<div class="htitle">${esc(titel)}</div></div>${pill ? `<div class="pill">${esc(pill)}</div>` : ""}</div>
        ${inhalt}</ha-card>`;
    const neu = merk && this.shadowRoot.querySelector(merk);
    if (neu) { neu.focus({ preventScroll: true }); if (stelle != null) neu.setSelectionRange(stelle, stelle); }
  }

  _zeichnen() {
    this._tag = iso(new Date());
    const job = this._daten && this._job;
    this._gezeigt = job;
    const seite = this._config.show_open === false ? "" : `<button class="pill-btn" data-a="seite" data-id="${job?.id || ""}"><ha-icon icon="mdi:open-in-new"></ha-icon>Öffnen</button>`;
    if (!this._daten) {
      this._rahmen(FARBEN.aus, "", `<div class="body top"><div class="ostate">${this._ladefehler ? "Stempeluhr nicht erreichbar. Ist die Integration eingerichtet?" : "Wird geladen…"}</div></div>`);
      return;
    }
    if (!job) {
      const { person, job: name } = this._config;
      const fehlt = person || name ? `${name ? `Den Job „${esc(name)}“` : "Einen Job"}${person ? ` für ${esc(person)}` : ""} gibt es hier nicht. Gehört er zu einem anderen Benutzer, muss er für alle freigegeben sein.` : "Leg zuerst deinen ersten Job an.";
      this._rahmen(FARBEN.aus, "", `<div class="body top"><div class="foot"><span class="ostate">${fehlt}</span>${seite}</div></div>`);
      return;
    }
    const r = new Rechner(this._daten, job), offen = r.offen, heute = r.tag(r.heute);
    const tag = offen ? r.tag(tagVon(offen.start)) : heute;
    const frage = vergessen(r);
    const art = !offen && !heute.dienste.length && heute.art ? ARTEN[heute.art] : null;
    const farbe = offen ? FARBEN.ein : FARBEN.aus;
    const titel = offen ? "Im Dienst" : heute.dienste.length ? "Feierabend" : art ? art[0] : "Nicht im Dienst";
    const seit = offen && `${tag.tag === r.heute ? "" : `${datum(tag.tag).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })} `}${uhr(offen.start)}`;
    const zeile = offen ? `Seit ${seit}${tag.pause ? ` · ${dauer(tag.pause)} Pause` : ""}`
      : heute.dienste.length ? `Heute ${dauer(heute.arbeit)} Std.` : art ? (heute.abwesenheit.auto ? heute.abwesenheit.notiz : "Schönen Tag") : "Heute noch nichts gestempelt";
    const jahr = Number(r.heute.slice(0, 4)), w = r.woche(r.heute), m = r.monat(r.heute), j = r.jahr(jahr), rest = r.urlaubsjahr(jahr).rest;
    const jobs = this._jobs, laeuft = (p) => this._daten.dienste.some((d) => d.profil === p.id && d.ende == null);
    const gruppen = personen(jobs), mehrere = gruppen.length > 1;
    const andere = jobs.filter((p) => p !== job && personKey(p.person) === personKey(job.person) && laeuft(p)).map((p) => p.name);
    const unter = [mehrere && esc(gruppen.find((g) => g.jobs.includes(job)).name), andere.length && `Auch eingestempelt: ${esc(andere.join(", "))}`].filter(Boolean).join(" · ");
    const eintrag = (p) => `<button data-a="job" data-id="${p.id}" aria-pressed="${p === job}"><i style="background:${laeuft(p) ? FARBEN.ein : FARBEN.aus}"></i><span>${esc(p.name)}<small>${laeuft(p) ? "eingestempelt" : "ausgestempelt"}</small></span>${p === job ? '<ha-icon icon="mdi:check"></ha-icon>' : ""}</button>`;
    const wahl = jobs.length > 1 ? `<div class="jobwahl"><button class="jobknopf" data-a="wahl" aria-expanded="${this._wahl}" aria-label="${mehrere ? "Person und Job" : "Job"} wählen, jetzt ${esc(job.name)}${mehrere ? `, ${esc(job.person)}` : ""}">
        <i style="background:${farbe}"></i><span>${esc(job.name)}${unter ? `<small>${unter}</small>` : ""}</span><ha-icon icon="mdi:chevron-${this._wahl ? "up" : "down"}"></ha-icon></button>
      ${this._wahl ? `<div class="jobliste">${gruppen.map((g) => `<div role="group" aria-label="${mehrere ? esc(g.name) : "Jobs"}">${mehrere ? `<h3>${esc(g.name)}</h3>` : ""}${g.jobs.map(eintrag).join("")}</div>`).join("")}</div>` : ""}</div>` : "";
    const nachfrage = frage ? `<div class="confirm"><div class="ctitle"><ha-icon icon="mdi:clock-alert-outline"></ha-icon><label for="ende">Hast du vergessen, dich auszustempeln?</label></div>
      <div class="cnote">Du bist seit ${dauer((r.jetzt - offen.start) / 60)} Std. eingestempelt. Wann hast du aufgehört?</div>
      <input id="ende" type="time" value="${esc(this._ende || "")}">
      <div class="cbtns"><button class="action" data-a="weiter" data-id="${frage.id}">Ich arbeite noch</button><button class="action yes" data-a="ende">Ausstempeln</button></div></div>` : "";

    const trinkgeld = this._trinkgeld ? `<div class="confirm"><div class="ctitle"><ha-icon icon="mdi:cash-multiple"></ha-icon><label for="tg">Wie viel Trinkgeld?</label></div>
      <input id="tg" inputmode="decimal" autocomplete="off" placeholder="0,00 €" value="${esc(this._trinkgeld.wert)}">
      <div class="cbtns"><button class="action ghost" data-a="tg-nein">Keins</button><button class="action yes" data-a="tg-ja">Speichern</button></div></div>` : "";
    const notiz = this._notiz ? `<div class="confirm"><div class="ctitle"><ha-icon icon="mdi:note-edit-outline"></ha-icon><label for="notiz">Möchtest du etwas notieren?</label></div>
      <input id="notiz" maxlength="300" autocomplete="off" placeholder="Notiz zum Dienst" value="${esc(this._notiz.wert)}">
      <div class="cbtns"><button class="action ghost" data-a="notiz-nein">Keine Notiz</button><button class="action yes" data-a="notiz-ja">Speichern</button></div></div>` : "";
    const liste = tag.dienste.map((d) => `<div class="row"><span>${uhr(d.start)} bis ${d.ende == null ? "jetzt" : uhr(d.ende)}${d.trinkgeld ? `<small>Trinkgeld ${geld(d.trinkgeld)}</small>` : ""}${d.notiz ? `<small>${esc(d.notiz)}</small>` : ""}</span><span class="st">${dauer(d.brutto)} Std.</span></div>`).join("")
      + (tag.pause ? `<div class="row"><span>Pause</span><span class="st">−${dauer(tag.pause)} Std.</span></div>` : "")
      + `<div class="row sum"><span>Arbeitszeit</span><span class="st">${dauer(tag.arbeit)} Std.</span></div>`;

    this._rahmen(farbe, offen ? "eingestempelt" : art ? art[0] : "ausgestempelt", `
      <div class="mid">
        <button class="big${offen ? " ein" : ""}"${offen ? ` style="--puls:-${Date.now() % 2400}ms"` : ""} data-a="stempeln" aria-label="${offen ? "Ausstempeln" : "Einstempeln"}">${offen ? `<span class="num">${dauer(tag.arbeit)}</span>` : `<ha-icon icon="${art ? art[1] : "mdi:clock-check-outline"}"></ha-icon>`}</button>
        <div class="mode">${titel}</div><div class="line">${zeile}</div>
        <div class="hint">Tippen: ${offen ? "ausstempeln" : heute.dienste.length ? "wieder einstempeln" : "einstempeln"}</div>
      </div>
      <div class="body">
        ${nachfrage}${trinkgeld}${notiz}${this._fehler ? `<div class="msg err" role="alert">${esc(this._fehler)}</div>` : ""}
        ${wahl}
        <div class="werte">${[["Woche", w], ["Monat", m], ["Jahr", j]].map(([n, p]) => `<div><span>${n}</span><b>${dauer(p.ist)}</b><em class="${klasse(p.saldo)}">${saldoText(p.saldo)}</em></div>`).join("")}</div>
        <div class="wnote">Oben Stunden, darunter Über- oder Minusstunden</div>
        <div class="foot"><span class="ostate">Arbeitstage ${jahr}: ${j.gestempelt}<br>Resturlaub ${zahl(rest)} ${rest === 1 ? "Tag" : "Tage"}${m.trinkgeld ? `<br>Trinkgeld im Monat ${geld(m.trinkgeld)}` : ""}</span>${seite}</div>
        ${tag.dienste.length ? `<div class="all"><button class="toggle" data-a="liste" aria-expanded="${this._offen}"><ha-icon icon="mdi:chevron-${this._offen ? "up" : "down"}"></ha-icon>${tag.tag === r.heute ? "Dienste heute" : "Laufender Dienst"} (${tag.dienste.length})</button>${this._offen ? `<div class="list">${liste}</div>` : ""}</div>` : ""}
      </div>`);
  }
}

// Maße und Farben wie dingo-home-guard-card
const CSS = `
  :host { display:block; color-scheme:dark; }
  ha-card { display:block; background:linear-gradient(180deg,#1C1D21 0%,#16171A 100%); border:2px solid var(--accent); border-radius:22px;
    box-shadow:0 0 18px -6px var(--accent); overflow:hidden; color:#EDEDED; transition:border-color .3s,box-shadow .3s; }
  button { font:inherit; cursor:pointer; touch-action:manipulation; }
  :focus-visible { outline:2px solid var(--gold); outline-offset:2px; }
  .hero { background:linear-gradient(135deg,#1D2636 0%,#141A26 55%,#0F131B 100%); border-bottom:1px solid rgba(255,255,255,.06);
    padding:14px 18px; display:flex; align-items:center; justify-content:space-between; gap:12px; }
  .brand { display:flex; align-items:center; gap:10px; min-width:0; }
  .logo { width:42px; height:42px; margin:-6px 0; flex:none; object-fit:contain; filter:drop-shadow(0 1px 3px rgba(0,0,0,.5)); }
  .htitle { font-size:12px; letter-spacing:.16em; text-transform:uppercase; color:var(--gold); font-weight:600; overflow:hidden; text-overflow:ellipsis; }
  .pill { font-size:11.5px; padding:4px 11px; border-radius:999px; color:var(--accent); white-space:nowrap;
    background:color-mix(in srgb,var(--accent) 16%,transparent); border:1px solid color-mix(in srgb,var(--accent) 45%,transparent); }
  .mid { display:flex; flex-direction:column; align-items:center; padding:18px 18px 4px; text-align:center; }
  .big { width:108px; height:108px; border-radius:50%; padding:0; display:flex; align-items:center; justify-content:center; color:var(--accent);
    background:radial-gradient(circle,color-mix(in srgb,var(--accent) 22%,#16171A) 0%,#16171A 70%); border:3px solid var(--accent);
    box-shadow:0 0 0 6px color-mix(in srgb,var(--accent) 10%,transparent),0 0 24px -6px var(--accent); transition:transform .15s; }
  /* Eingestempelt pulsiert der Knopf. --puls hält den Takt, wenn die Karte neu gezeichnet wird. */
  .big.ein { position:relative; animation:puls 2.4s ease-in-out var(--puls,0s) infinite; }
  .big.ein::after { content:""; position:absolute; inset:-3px; border-radius:50%; border:3px solid var(--accent); pointer-events:none; animation:welle 2.4s ease-out var(--puls,0s) infinite; }
  @keyframes puls { 50% { scale:1.035; } }
  @keyframes welle { from { transform:scale(1); opacity:.6; } 80%,to { transform:scale(1.25); opacity:0; } }
  .big:active { transform:scale(.96); }
  .big ha-icon { --mdc-icon-size:48px; }
  .big .num { font-size:36px; font-weight:300; line-height:1; font-variant-numeric:tabular-nums; }
  .mode { font-size:24px; font-weight:600; margin-top:12px; line-height:1.15; }
  .line { font-size:11.5px; letter-spacing:.12em; text-transform:uppercase; color:var(--gold); margin-top:5px; }
  .hint { font-size:11.5px; color:#8C8F96; margin-top:8px; }
  .body { padding:8px 16px 14px; display:flex; flex-direction:column; gap:12px; }
  .body.top { padding-top:16px; }
  .jobwahl { position:relative; }
  .jobknopf,.jobliste button { display:flex; align-items:center; gap:12px; width:100%; min-height:48px; padding:8px 14px; border:1px solid rgba(255,255,255,.08);
    border-radius:16px; background:#232428; color:#EDEDED; font-size:14px; font-weight:500; text-align:left; }
  .jobwahl i { width:10px; height:10px; border-radius:50%; flex:none; } .jobwahl span { flex:1; min-width:0; overflow-wrap:anywhere; }
  .jobwahl small { display:block; font-size:11.5px; font-weight:400; color:#9A9DA4; } .jobwahl ha-icon { --mdc-icon-size:20px; color:#9A9DA4; }
  .jobliste { margin-top:6px; padding:4px; border-radius:16px; background:#232428; border:1px solid rgba(255,255,255,.08); max-height:320px; overflow-y:auto; scrollbar-width:thin; }
  .jobliste h3 { margin:0; padding:10px 14px 4px; font-size:12px; font-weight:600; color:var(--gold); }
  .jobliste button { background:transparent; border-color:transparent; border-radius:12px; } .jobliste button[aria-pressed=true] { background:rgba(255,255,255,.07); }
  .jobliste button:hover { background:rgba(255,255,255,.05); }
  .werte { display:flex; }
  .werte div { flex:1; text-align:center; padding:4px 2px; border-left:1px solid rgba(255,255,255,.07); min-width:0; } .werte div:first-child { border-left:0; }
  .werte b { display:block; font-size:20px; font-weight:400; } .werte span { font-size:11.5px; color:#9A9DA4; }
  .werte b,.werte em { font-variant-numeric:tabular-nums; } .werte em { font-style:normal; font-size:14px; }
  .wnote { text-align:center; font-size:11.5px; color:#8C8F96; margin-top:-6px; } .cnote { font-size:12.5px; line-height:1.45; color:#C9CBD0; }
  .ok { color:#7FD1AE; } .mi { color:#F0906F; }
  .foot { display:flex; align-items:center; justify-content:space-between; gap:10px; min-height:32px; }
  .ostate { font-size:12.5px; line-height:1.5; color:#9A9DA4; }
  .pill-btn { display:inline-flex; align-items:center; gap:6px; padding:8px 12px; border-radius:12px; background:transparent; flex:none;
    border:1px solid color-mix(in srgb,var(--gold) 55%,transparent); color:var(--gold); font-size:12.5px; }
  .pill-btn ha-icon { --mdc-icon-size:16px; }
  .confirm { display:flex; flex-direction:column; gap:10px; padding:14px; border-radius:16px;
    background:color-mix(in srgb,var(--gold) 10%,transparent); border:1px solid color-mix(in srgb,var(--gold) 55%,transparent); }
  .ctitle { display:flex; align-items:center; gap:8px; font-size:14px; font-weight:600; color:var(--gold); } .ctitle ha-icon { --mdc-icon-size:20px; }
  .confirm input { box-sizing:border-box; width:100%; min-width:0; padding:12px 14px; border-radius:14px; border:1px solid rgba(255,255,255,.15); background:rgba(0,0,0,.25); color:#F5F5F5; font:inherit; font-size:16px; }
  .cbtns { display:flex; gap:8px; }
  .action { flex:1; padding:12px 8px; border-radius:14px; border:1px solid rgba(255,255,255,.12); background:transparent; color:#F5F5F5; font-size:14px; font-weight:500; }
  .action.yes { background:var(--gold); border-color:var(--gold); color:#16171A; }
  .msg.err { font-size:13px; line-height:1.4; padding:10px 14px; border-radius:14px; color:#FFB4B4; background:rgba(229,72,77,.12); border:1px solid rgba(229,72,77,.4); }
  .toggle { display:flex; align-items:center; gap:6px; background:none; border:none; color:#8C8F96; padding:4px 0; font-size:12.5px; } .toggle ha-icon { --mdc-icon-size:18px; }
  .list { margin-top:4px; }
  .row { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:9px 0; border-bottom:1px solid rgba(255,255,255,.05); font-size:13.5px; color:#C9CBD0; }
  .row:last-child { border-bottom:none; } .row small { display:block; font-size:11px; color:#8C8F96; margin-top:2px; }
  .row.sum { color:#EDEDED; font-weight:600; } .st { white-space:nowrap; font-variant-numeric:tabular-nums; }
  @media (max-width:420px) { .big { width:96px; height:96px; } .big ha-icon { --mdc-icon-size:42px; } .big .num { font-size:32px; } .mode { font-size:22px; } }
  @media (prefers-reduced-motion:reduce) { *,*::after { transition:none !important; animation:none !important; } .big.ein::after { display:none; } }
`;

if (!customElements.get("dingo-stempeluhr-card")) {
  customElements.define("dingo-stempeluhr-card", DingoStempeluhrCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "dingo-stempeluhr-card",
    name: "Dingo Stempeluhr",
    description: "Ein- und ausstempeln, Person und Job wählen, Trinkgeld, Überstunden und Resturlaub.",
    preview: true,
    documentationURL: "https://github.com/Dingosworld/dingo-stempeluhr",
  });
}
