// Die Bereiche der Seite Stempeluhr als eigene Dashboard-Karten. Rechnen, Dialoge und Speichern kommen unverändert aus panel.js.
import { MERKER, StempeluhrPanel } from "./panel.js";
import { personKey } from "./calc.js";

const LOGO = new URL("../icon.png", import.meta.url).pathname; // /dingo_stempeluhr/icon.png
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const CSS = `
:host { min-height:0; background:none; --karte:#222327; --karte2:#2b2d32; }
.huelle { max-width:none; padding:0 16px 16px; border:1px solid var(--rand); border-radius:22px; background:linear-gradient(180deg,#1c1d21,#16171a); scroll-margin-top:70px; }
.kopf { margin:0 -16px 16px; padding:14px 18px; min-height:60px; border-radius:21px 21px 0 0; border-bottom:1px solid rgba(255,255,255,.06); background:linear-gradient(135deg,#1d2636,#141a26 55%,#0f131b); }
.marke { display:flex; align-items:center; gap:10px; min-width:0; font-size:12px; font-weight:600; letter-spacing:.16em; text-transform:uppercase; color:var(--gold); overflow-wrap:anywhere; }
.marke img { width:42px; height:42px; margin:-6px 0; flex:none; object-fit:contain; filter:drop-shadow(0 1px 3px rgba(0,0,0,.5)); }
.start { margin:14px auto; } .start h1 { font-size:26px; }
.leer { padding-bottom:12px; }
@container (max-width:700px) {
  .huelle { padding:0 12px 12px; }
  .kopf { margin:0 -12px 12px; padding:14px 16px; }
  .jobwahl { flex:1 1 100%; }
}
`;

class BereichKarte extends StempeluhrPanel {
  constructor() {
    super();
    this._config = {};
    this.tab = this.constructor.tab;
    this.shadowRoot.querySelector("style").insertAdjacentHTML("afterend", `<style>${CSS}</style>`);
  }

  static getStubConfig() { return {}; }
  /** Dieselben Einstellungen wie die Stempelkarte, nur ohne deren Knopf „Öffnen“. */
  static async getConfigForm() {
    const form = await customElements.get("dingo-stempeluhr-card").getConfigForm();
    return { ...form, schema: form.schema.filter((s) => s.name !== "show_open") };
  }
  setConfig(config) { this._config = { ...config }; if (this.isConnected) this.zeichnen(); }
  getCardSize() { return 12; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }

  get festePerson() { return this._config.person?.trim(); }
  get merker() { const wer = personKey(this._config.person); return wer ? `${MERKER}_${wer}` : MERKER; } // wie bei der Stempelkarte
  get jobs() {
    const wer = personKey(this._config.person), fest = personKey(this._config.job);
    return this.daten.profile.filter((p) => (!wer || personKey(p.person) === wer) && (!fest || personKey(p.name) === fest));
  }

  kopfAnfang() {
    const titel = this._config.name || [this.constructor.titel, this.festePerson, this._config.job?.trim()].filter(Boolean).join(" ");
    return `<div class="marke">${this._config.show_logo === false ? "" : `<img src="${LOGO}" alt="">`}<span>${esc(titel)}</span></div>`;
  }
  kopfReiter() { return ""; }
  ohneJobs() {
    const { person, job } = this._config;
    if (!person && !job) return super.ohneJobs();
    return `<p class="leer">${job ? `Den Job „${esc(job)}“` : "Einen Job"}${person ? ` für ${esc(person)}` : ""} gibt es hier nicht. Gehört er zu einem anderen Benutzer, muss er für alle freigegeben sein.</p>`;
  }
}

window.customCards = window.customCards || [];
for (const [tab, titel, description] of [
  ["uebersicht", "Übersicht", "Woche, Monat und Jahr mit Diagramm, allen Tagen und Excel-Export."],
  ["urlaub", "Urlaub", "Resturlaub, Anspruch und alle Einträge. Urlaub, Krankheit und Feiertage eintragen."],
  ["backend", "Backend", "Zeiten nachtragen und ändern, Pausen, Urlaubsanspruch, Personen und Jobs, Sicherung."],
]) {
  const type = `dingo-stempeluhr-${tab}-card`;
  if (customElements.get(type)) continue;
  customElements.define(type, class extends BereichKarte { static tab = tab; static titel = titel; });
  window.customCards.push({ type, name: `Dingo Stempeluhr: ${titel}`, description, preview: true, documentationURL: "https://github.com/Dingosworld/dingo-stempeluhr" });
}
