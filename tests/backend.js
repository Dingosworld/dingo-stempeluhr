// Führt das echte buch.py im Browser aus (Pyodide) und spielt Home Assistant nach.
const PFAD = "../custom_components/dingo_stempeluhr/";
export async function backend() {
  await new Promise((ok, nein) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js"; s.onload = ok; s.onerror = nein; document.head.append(s); });
  const py = await loadPyodide();
  py.FS.mkdir("/teil");
  for (const f of ["buch", "const", "config_flow", "websocket", "__init__"]) py.FS.writeFile(`/teil/${f}.py`, await (await fetch(`${PFAD}${f}.py`)).text());
  py.runPython(`
import sys, json
sys.path.insert(0, "/teil")
from buch import Buch, StempelFehler
from const import VERSION
buch = Buch()
def aktion(benutzer, name, daten, jetzt):
    try:
        return json.dumps({"ok": buch.ausfuehren(benutzer, name, json.loads(daten), jetzt)})
    except StempelFehler as f:
        return json.dumps({"fehler": str(f)})
def sicht(benutzer): return json.dumps(buch.sicht(benutzer))
`);
  const hoerer = new Set();
  const aktion = (name, daten, benutzer = "ich", jetzt = Date.now() / 1000) => {
    const e = JSON.parse(py.globals.get("aktion")(benutzer, name, JSON.stringify(daten), jetzt));
    if (e.fehler) throw new Error(e.fehler);
    hoerer.forEach((h) => h());
    return e.ok;
  };
  const sicht = (b = "ich") => JSON.parse(py.globals.get("sicht")(b));
  const version = py.globals.get("VERSION");
  const hass = {
    user: { id: "ich", name: "Alex" },
    callWS: async (m) => aktion(m.aktion, m.daten),
    connection: { subscribeMessage: async (cb) => { const h = () => cb({ ...sicht(), version }); hoerer.add(h); h(); return () => hoerer.delete(h); } },
  };
  return { py, aktion, sicht, hass, version };
}
