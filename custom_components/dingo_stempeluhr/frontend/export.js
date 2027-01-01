// Excel-Datei (.xlsx) und Sicherungsdatei erzeugen, ohne fremde Bibliotheken.
import { datum, iso, monatsErster, monatsLetzter, plusMonate, tage, wochentag } from "./calc.js";
import { istFeiertag } from "./feiertage.js";

// ---------- ZIP (unkomprimiert), mehr braucht eine .xlsx nicht ----------
const TAB = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = (b) => { let c = ~0; for (const x of b) c = TAB[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

function zip(dateien) {
  const teile = [], verzeichnis = [], enc = new TextEncoder();
  let pos = 0, vlen = 0;
  for (const [name, text] of dateien) {
    const n = enc.encode(name), d = enc.encode(text), crc = crc32(d);
    const kopf = (zentral) => {
      const v = new DataView(new ArrayBuffer(zentral ? 46 : 30));
      let o = 0;
      const u16 = (x) => { v.setUint16(o, x, true); o += 2; }, u32 = (x) => { v.setUint32(o, x, true); o += 4; };
      u32(zentral ? 0x02014b50 : 0x04034b50); if (zentral) u16(20);
      u16(20); u16(0x0800); u16(0); u16(0); u16(0x21); // UTF-8-Namen, unkomprimiert, Datum 01.01.1980
      u32(crc); u32(d.length); u32(d.length); u16(n.length); u16(0);
      if (zentral) { u16(0); u16(0); u16(0); u32(0); u32(pos); }
      return new Uint8Array(v.buffer);
    };
    const z = kopf(true), l = kopf(false);
    verzeichnis.push(z, n); vlen += z.length + n.length;
    teile.push(l, n, d); pos += l.length + n.length + d.length;
  }
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, dateien.length, true); e.setUint16(10, dateien.length, true);
  e.setUint32(12, vlen, true); e.setUint32(16, pos, true);
  return new Blob([...teile, ...verzeichnis, e.buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

// ---------- Tabellenblätter ----------
// Zelle: Text, null oder [Wert, Format]. Formate siehe FORMATE, "*" am Ende = fett. Eine Zeile mit `grund` ist durchgehend farbig.
const FORMATE = ["text", "datum", "std", "saldo", "geld", "tage"];
const NUMFMT = { datum: 14, std: 2, saldo: 164, geld: 165, tage: 166 };
const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const spalte = (i) => String.fromCharCode(65 + i);
const seriell = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) / 86400000 + 25569; };
const KOPF = FORMATE.length * 2, GRUND = { wochenende: "FFDEEBF7", feiertag: "FFFFF2C7" };

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="[Color10]+0.00;[Red]-0.00;0.00"/><numFmt numFmtId="165" formatCode="#,##0.00\\ &quot;€&quot;"/><numFmt numFmtId="166" formatCode="0.0"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="${3 + Object.keys(GRUND).length}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3DFB4"/><bgColor indexed="64"/></patternFill></fill>${Object.values(GRUND).map((f) => `<fill><patternFill patternType="solid"><fgColor rgb="${f}"/><bgColor indexed="64"/></patternFill></fill>`).join("")}</fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${KOPF + 1 + Object.keys(GRUND).length * FORMATE.length}">${[0, 1].map((f) => FORMATE.map((n) => `<xf numFmtId="${NUMFMT[n] || 0}" fontId="${f}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>`).join("")).join("")}<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>${Object.keys(GRUND).map((_, i) => FORMATE.map((n) => `<xf numFmtId="${NUMFMT[n] || 0}" fontId="0" fillId="${3 + i}" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1"/>`).join("")).join("")}</cellXfs>
<cellStyles count="1"><cellStyle name="Standard" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** Ein Blatt: Zeilen aus Zellen, `kopf` ist die Nummer der farbigen Kopfzeile. Druckt auf eine Seite. */
function blatt({ breiten, zeilen, kopf, quer }) {
  const zelle = (z, r, c, grund) => {
    const farbe = grund ? KOPF + 1 + Object.keys(GRUND).indexOf(grund) * FORMATE.length : 0;
    if (z == null) return farbe ? `<c r="${spalte(c)}${r}" s="${farbe}"/>` : "";
    const [wert, art, formel] = Array.isArray(z) ? z : [z, "text"], fett = art.endsWith("*");
    const s = r === kopf ? KOPF : farbe + FORMATE.indexOf(fett ? art.slice(0, -1) : art) + (fett ? FORMATE.length : 0), ref = `${spalte(c)}${r}`;
    if (typeof wert === "string") return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(wert)}</t></is></c>`;
    return `<c r="${ref}" s="${s}">${formel ? `<f>${formel}</f>` : ""}<v>${wert}</v></c>`;
  };
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="${kopf}" topLeftCell="A${kopf + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${breiten.map((b, i) => `<col min="${i + 1}" max="${i + 1}" width="${b}" customWidth="1"/>`).join("")}</cols><sheetData>${zeilen.map((z, i) => `<row r="${i + 1}">${z.map((x, c) => zelle(x, i + 1, c, z.grund)).join("")}</row>`).join("")}</sheetData><printOptions gridLines="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${quer ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="1"/></worksheet>`;
}

/** Summenzeile unter den Zeilen von..bis. `arten` nennt je Spalte das Format, leere Spalten bleiben leer. */
const summenzeile = (name, zeilen, von, bis, arten) => arten.map((art, c) => {
  if (!c) return [name, "text*"];
  if (!art) return null;
  const wert = zeilen.slice(von - 1, bis).reduce((s, z) => s + (typeof z[c]?.[0] === "number" ? z[c][0] : 0), 0);
  return [wert, `${art}*`, `SUM(${spalte(c)}${von}:${spalte(c)}${bis})`];
});

function mappe(blaetter) {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', OX = "http://schemas.openxmlformats.org";
  return zip([
    ["[Content_Types].xml", `${X}<Types xmlns="${OX}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${blaetter.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `${X}<Relationships xmlns="${OX}/package/2006/relationships"><Relationship Id="rId1" Type="${OX}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${X}<workbook xmlns="${OX}/spreadsheetml/2006/main" xmlns:r="${OX}/officeDocument/2006/relationships"><sheets>${blaetter.map((b, i) => `<sheet name="${xml(b.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${X}<Relationships xmlns="${OX}/package/2006/relationships">${blaetter.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${OX}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${blaetter.length + 1}" Type="${OX}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", STYLES],
    ...blaetter.map((b, i) => [`xl/worksheets/sheet${i + 1}.xml`, blatt(b)]),
  ]);
}

// ---------- Inhalt ----------
export const ARTEN = { urlaub: "Urlaub", krank: "Krank", feiertag: "Feiertag" };
const std = (m, art = "std") => [m / 60, art];
export const uhr = (sek) => new Date(sek * 1000).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
export const text = (s, opt) => datum(s).toLocaleDateString("de-DE", opt);
export const tagText = (s) => text(s, { day: "2-digit", month: "2-digit", year: "numeric" });

/** Ganzer Zeitraum seit dem ersten Eintrag, bis heute oder zum letzten geplanten Urlaub. */
export function allesVonBis(r) {
  let von = r.start, bis = r.heute;
  for (const t of r.dienste.keys()) { if (t < von) von = t; if (t > bis) bis = t; }
  for (const a of r.abwesenheiten) { if (a.von < von) von = a.von; if (a.bis > bis) bis = a.bis; }
  if (von > bis) von = bis;
  return [von, bis];
}

/** Farbe eines Tages in Excel und PDF: Feiertag vor Wochenende, sonst keine. Gilt auch vor dem Jobbeginn. d ist Rechner.tag(t). */
export const tagesfarbe = (r, t, d) => (d.art === "feiertag" || istFeiertag(r.profil.feiertage, t) ? "feiertag" : wochentag(t) > 4 ? "wochenende" : null);

/** Erste Tage aller Monate im Zeitraum. Monate ganz ohne Daten (vor dem Jobbeginn, in der Zukunft) fehlen, außer es bliebe keiner übrig. */
export function monateMitDaten(r, von, bis) {
  const [ab, ende] = allesVonBis(r), monate = [];
  for (let t = monatsErster(von); t <= bis; t = plusMonate(t, 1)) monate.push(t);
  const belegt = monate.filter((t) => monatsLetzter(t) >= ab && t <= ende);
  return belegt.length ? belegt : monate.slice(0, 1);
}

const HINWEIS = ["Stunden sind Dezimalzahlen: 7,50 bedeutet 7 Stunden 30 Minuten."];

/** Ein Monat (oder eine Woche) auf einem Blatt: jeder Tag eine Zeile, darunter Summe und Übersicht. */
function tageblatt(r, von, bis, name, trinkgeld) {
  const p = r.periode(von, bis, true), tg = (z) => (trinkgeld ? [z] : []), wer = [r.profil.name, r.profil.person].filter(Boolean).join(", ");
  const arten = ["text", , , , "std", "std", "std", "saldo", ...tg("geld"), ,];
  const zeilen = [[[name, "text*"], null, [wer, "text*"]], ["Datum", "Tag", "Zeiten", "Abwesend", "Pause", "Stunden", "Soll", "Plus/Minus", ...tg("Trinkgeld"), "Notiz"]];
  for (const t of tage(von, bis)) {
    const d = r.tag(t), art = d.art && (d.art !== "urlaub" || d.urlaub) ? ARTEN[d.art] + (d.abwesenheit.halb ? " (halb)" : "") : null;
    const z = (d.zaehlt || d.geplant) && (d.ist || d.soll || d.art === "feiertag" || d.dienste.length); // freie und künftige Tage bleiben leer, außer geplanter Urlaub, ein Feiertag zeigt 0
    zeilen.push(Object.assign([[seriell(t), "datum"], text(t, { weekday: "short" }).replace(".", ""), d.dienste.map((x) => `${uhr(x.start)}-${x.ende == null ? "läuft" : uhr(x.ende)}`).join(", ") || null, art,
      z && d.pause ? std(d.pause) : null, z ? std(d.ist) : null, z ? std(d.soll) : null, z ? std(d.saldo, "saldo") : null,
      ...tg(d.trinkgeld ? [d.trinkgeld / 100, "geld"] : null), [...d.dienste.map((x) => x.notiz), d.abwesenheit?.notiz].filter(Boolean).join("; ") || null], { grund: tagesfarbe(r, t, d) }));
  }
  const letzte = zeilen.length, summe = letzte + 1;
  zeilen.push(summenzeile("Summe", zeilen, 3, letzte, arten), []);
  const unten = (n, wert) => zeilen.push([[n, "text*"], null, null, wert]);
  unten("Gearbeitet", std(p.arbeit));
  unten("Urlaub, Krank", std(p.gutschrift));
  unten("Soll", [p.soll / 60, "std", `G${summe}`]);
  unten("Plus/Minus-Stunden", [p.saldo / 60, "saldo*", `H${summe}`]);
  if (von <= r.heute) unten(bis < r.heute ? `Stundenkonto am ${tagText(bis)}` : "Stundenkonto heute", std(r.konto(bis < r.heute ? bis : r.heute), "saldo*"));
  unten("Urlaubstage", [p.urlaub, "tage"]);
  if (trinkgeld) unten("Trinkgeld", [p.trinkgeld / 100, "geld*", `I${summe}`]);
  zeilen.push([], HINWEIS);
  return { name, kopf: 2, breiten: [12, 6, 26, 13, 9, 10, 9, 12, ...tg(12), 32], zeilen };
}

/**
 * Excel-Mappe. Monate stehen immer ganz darin, vom 1. bis zum letzten Tag, jeder auf einem eigenen Blatt.
 * Bei mehreren Monaten liegt vorn ein Blatt "Übersicht". Ohne `trinkgeld` kommt Trinkgeld nirgends vor.
 */
export function excel(r, von, bis, titel, { trinkgeld = true, woche = false } = {}) {
  if (woche) return mappe([tageblatt(r, von, bis, titel, trinkgeld)]);
  const monate = monateMitDaten(r, von, bis), tg = (z) => (trinkgeld ? [z] : []);
  const blaetter = monate.map((t) => tageblatt(r, t, monatsLetzter(t), text(t, { month: "long", year: "numeric" }), trinkgeld));
  if (blaetter.length === 1) return mappe(blaetter);

  const jahr = Number(r.heute.slice(0, 4)), wer = [r.profil.name, r.profil.person].filter(Boolean).join(", ");
  const zeilen = [[[titel, "text*"], [wer, "text*"]], ["Monat", "Gearbeitet", "Urlaub, Krank", "Stunden", "Soll", "Plus/Minus", "Urlaubstage", ...tg("Trinkgeld")]];
  for (const [i, t] of monate.entries()) {
    const p = r.monat(t, true);
    zeilen.push([blaetter[i].name, std(p.arbeit), std(p.gutschrift), std(p.ist), std(p.soll), std(p.saldo, "saldo"), [p.urlaub, "tage"], ...tg([p.trinkgeld / 100, "geld"])]);
  }
  zeilen.push(summenzeile("Gesamt", zeilen, 3, zeilen.length, ["text", "std", "std", "std", "std", "saldo", "tage", ...tg("geld")]), [],
    [["Stundenkonto heute", "text*"], std(r.konto(), "saldo*")], [[`Resturlaub ${jahr} (Tage)`, "text*"], [r.urlaubsjahr(jahr).rest, "tage*"]], [], HINWEIS);
  return mappe([{ name: "Übersicht", kopf: 2, quer: true, breiten: [24, 13, 24, 11, 11, 13, 13, ...tg(13)], zeilen }, ...blaetter]);
}

/** Sicherungsdatei mit allen eigenen Jobs. Freigegebene Jobs anderer Personen gehören nicht dazu. */
export function sicherung(daten) {
  const profile = daten.profile.filter((p) => p.eigen).map(({ eigen, ...p }) => p), ids = new Set(profile.map((p) => p.id));
  const nur = (l) => l.filter((x) => ids.has(x.profil));
  return new Blob([JSON.stringify({ art: "dingo_stempeluhr", format: 1, erstellt: new Date().toISOString(), profile, dienste: nur(daten.dienste), abwesenheiten: nur(daten.abwesenheiten) }, null, 1)], { type: "application/json" });
}

export function speichern(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name.replace(/[\\/:*?"<>|]+/g, "-");
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export const heute = () => iso(new Date());
